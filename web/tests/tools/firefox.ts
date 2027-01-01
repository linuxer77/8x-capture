import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

// Playwright's Firefox is its own build. This drives the one people really use,
// through WebDriver BiDi.
const settings = {
  "media.navigator.permission.disabled": true,
  "media.navigator.streams.fake": true,
  "browser.shell.checkDefaultBrowser": false,
  "browser.aboutwelcome.enabled": false,
  "datareporting.policy.dataSubmissionEnabled": false,
};

/** Firefox can't choose a screen without a person, so tests share a drawn clock instead. */
const drawnScreen = `() => {
  navigator.mediaDevices.getDisplayMedia = async () => {
    window.clickStillCounts = navigator.userActivation.isActive;
    const canvas = Object.assign(document.createElement("canvas"), { width: 1280, height: 720 });
    const paper = canvas.getContext("2d");
    setInterval(() => {
      paper.fillStyle = "#fff"; paper.fillRect(0, 0, 1280, 720);
      paper.fillStyle = "#000"; paper.font = "120px sans-serif"; paper.fillText((performance.now() / 1000).toFixed(2), 80, 200);
    }, 33);
    return canvas.captureStream(30);
  };
}`;

type Message = { id?: number; type: string; result?: unknown; error?: string; message?: string };

export async function startFirefox(profile: string, more: Record<string, unknown> = {}) {
  const lines = Object.entries({ ...settings, ...more }).map(([name, value]) => `user_pref("${name}", ${value});`);
  await writeFile(join(profile, "user.js"), lines.join("\n"));
  // Its own process group, so it can be killed the way a crash would.
  const process = spawn(
    "firefox",
    ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", "0"],
    { detached: true, stdio: ["ignore", "ignore", "pipe"] },
  );
  const address = await new Promise<string>((resolve, reject) => {
    let output = "";
    process.stderr.on("data", (data) => {
      output += data;
      const found = output.match(/BiDi listening on (ws:\S+)/);
      if (found) resolve(found[1]);
    });
    process.once("exit", () => reject(new Error(`Firefox closed early: ${output}`)));
  });
  const socket = new WebSocket(`${address}/session`);
  await new Promise((resolve) => (socket.onopen = resolve));
  const waiting = new Map<number, (message: Message) => void>();
  socket.onmessage = ({ data }) => {
    const message: Message = JSON.parse(data);
    if (message.id) waiting.get(message.id)?.(message);
  };
  let last = 0;
  const send = <T>(method: string, params: object = {}) =>
    new Promise<T>((resolve, reject) => {
      const id = ++last;
      waiting.set(id, ({ type, result, error, message }) =>
        type === "error" ? reject(new Error(`${method}: ${error} ${message}`)) : resolve(result as T),
      );
      socket.send(JSON.stringify({ id, method, params }));
    });
  await send("session.new", { capabilities: {} });
  await send("script.addPreloadScript", { functionDeclaration: drawnScreen });
  // These tests edit first, then share.
  const editFirst = `() => { try { localStorage.setItem("share-when-done", "no"); } catch {} }`;
  await send("script.addPreloadScript", { functionDeclaration: editFirst });

  async function open(url: string) {
    const { context } = await send<{ context: string }>("browsingContext.create", { type: "tab" });
    await send("browsingContext.setViewport", { context, viewport: { width: 1280, height: 800 } });
    await send("browsingContext.navigate", { context, url, wait: "complete" });

    async function run<T>(expression: string): Promise<T> {
      const answer = await send<{
        type: string;
        result: { value: string };
        exceptionDetails?: { text: string };
      }>("script.evaluate", {
        expression: `(async () => JSON.stringify((await (${expression})) ?? null))()`,
        target: { context },
        awaitPromise: true,
      });
      if (answer.exceptionDetails) throw new Error(answer.exceptionDetails.text);
      return JSON.parse(answer.result.value);
    }
    async function click(name: string) {
      const find = `[...document.querySelectorAll("button, a, [role=button], [role=switch]")].find((item) => item.checkVisibility() && (item.ariaLabel ?? (item.labels?.[0]?.querySelector("span") ?? item.labels?.[0] ?? item).textContent).trim() === ${JSON.stringify(name)})`;
      for (let tries = 0; tries < 40 && !(await run(`!!${find}`)); tries++) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      const [x, y] = await run<number[]>(
        `(() => { const item = ${find}; item.scrollIntoView({ block: "center" }); const box = item.getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2].map(Math.round); })()`,
      );
      await send("input.performActions", {
        context,
        actions: [
          {
            type: "pointer",
            id: "mouse",
            actions: [{ type: "pointerMove", x, y }, { type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }],
          },
        ],
      });
    }
    const picture = async () =>
      Buffer.from(
        (await send<{ data: string }>("browsingContext.captureScreenshot", { context })).data,
        "base64",
      );
    return { run, click, picture };
  }

  const kill = async () => {
    const gone = new Promise((resolve) => process.once("exit", resolve));
    globalThis.process.kill(-process.pid!, "SIGKILL");
    await gone;
  };
  return { open, kill };
}
