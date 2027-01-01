"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export const OFF = "off";
type Kind = "microphone" | "camera";
type Choice = { id: string; label: string };

export type Device = {
  /** asking: the browser's question is open. ready: permission given. */
  state: "checking" | "unasked" | "asking" | "ready" | "blocked";
  choices: Choice[];
  selected: string;
  track?: MediaStreamTrack;
  problem?: string;
};

const constraint = { microphone: "audio", camera: "video" } as const;
const listed = { microphone: "audioinput", camera: "videoinput" } as const;

function remembered(kind: Kind) {
  try {
    return localStorage.getItem(kind) ?? undefined;
  } catch {
    return undefined;
  }
}

function remember(kind: Kind, id: string) {
  try {
    localStorage.setItem(kind, id);
  } catch {
    // Only a convenience.
  }
}

function explain(kind: Kind, error: unknown): Partial<Device> {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return { state: "blocked", selected: OFF };
  if (name === "NotFoundError") {
    return { state: "unasked", selected: OFF, problem: `No ${kind} was found. Connect one, then try again.` };
  }
  return {
    selected: OFF,
    problem: `This ${kind} couldn’t be opened. Another app may be using it.`,
  };
}

const NICKNAMES = ["default", "communications"];

async function choices(kind: Kind): Promise<Choice[]> {
  const named = await connected(kind);
  // Chrome lists the default device twice.
  const real = named.filter(({ deviceId }) => !NICKNAMES.includes(deviceId));
  return (real.length ? real : named).map(({ deviceId, label }) => ({ id: deviceId, label }));
}

async function connected(kind: Kind) {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((device) => device.kind === listed[kind] && device.deviceId && device.label);
}

/** The real device behind Chrome's "default" one, so its own name is shown. */
async function realId(kind: Kind, id: string) {
  if (!NICKNAMES.includes(id)) return id;
  const named = await connected(kind);
  const group = named.find(({ deviceId }) => deviceId === id)?.groupId;
  const others = named.filter(({ deviceId }) => !NICKNAMES.includes(deviceId));
  return (others.find(({ groupId }) => groupId === group) ?? others[0])?.deviceId ?? id;
}

/** One microphone or camera: permission, the list, the choice, and the open track. */
export function useDevice(kind: Kind) {
  const [device, setDevice] = useState<Device>({ state: "checking", choices: [], selected: OFF });
  const track = useRef<MediaStreamTrack>(undefined);
  const attempt = useRef(0);

  const patch = useCallback((next: Partial<Device>) => setDevice((now) => ({ ...now, ...next })), []);

  const close = useCallback(() => {
    attempt.current++;
    track.current?.stop();
    track.current = undefined;
  }, []);

  const open = useCallback(
    async (id?: string) => {
      close();
      const mine = attempt.current;
      const ask = (exact?: string) =>
        navigator.mediaDevices.getUserMedia({
          [constraint[kind]]: {
            ...(exact && { deviceId: { exact } }),
            ...(kind === "camera" && { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { max: 30 } }),
          },
        });
      try {
        const stream = await ask(id).catch((error) => {
          // The remembered device isn't connected today.
          if (id && error instanceof DOMException && error.name === "OverconstrainedError") return ask();
          throw error;
        });
        const [opened] = stream.getTracks();
        if (mine !== attempt.current) return opened.stop();
        track.current = opened;
        opened.addEventListener("ended", () => {
          if (track.current !== opened) return;
          close();
          patch({ selected: OFF, track: undefined, problem: `The ${kind} was disconnected.` });
        });
        const selected = await realId(kind, opened.getSettings().deviceId ?? "");
        const list = await choices(kind);
        if (mine !== attempt.current) return;
        patch({ state: "ready", choices: list, selected, track: opened, problem: undefined });
        return selected;
      } catch (error) {
        if (mine === attempt.current) patch({ track: undefined, ...explain(kind, error) });
      }
    },
    [close, kind, patch],
  );

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    let current = true;
    let permission: PermissionStatus | undefined;

    const read = async () => {
      permission = await navigator.permissions.query({ name: kind as PermissionName });
      if (!current) return;
      permission.onchange = () => void apply();
      await apply();
    };
    const list = async () => {
      const found = await choices(kind);
      if (!current) return;
      // Firefox hides the names until one is on, even when it's allowed. A list with only "Off" is a dead end.
      patch({ choices: found, state: found.length || track.current ? "ready" : "unasked" });
    };
    const apply = async () => {
      if (permission?.state === "denied") {
        close();
        return patch({ state: "blocked", selected: OFF, track: undefined });
      }
      // Firefox allows once without calling it granted.
      if (track.current) return;
      if (permission?.state !== "granted") return patch({ state: "unasked" });
      const last = remembered(kind);
      // A camera never starts by itself. It's turned on for each recording.
      if (last === OFF || kind === "camera") {
        await list();
      } else {
        await open(last);
      }
    };
    const relist = async () => {
      if (permission?.state === "granted") await list();
    };

    read().catch(() => current && patch({ state: "unasked" }));
    navigator.mediaDevices.addEventListener("devicechange", relist);
    return () => {
      current = false;
      if (permission) permission.onchange = null;
      navigator.mediaDevices.removeEventListener("devicechange", relist);
      close();
    };
  }, [close, kind, open, patch]);

  const choose = useCallback(
    async (id: string) => {
      if (id === OFF) {
        close();
        // Which camera it was is still worth knowing next time.
        if (kind === "microphone") remember(kind, OFF);
        patch({ selected: OFF, track: undefined, problem: undefined });
        return;
      }
      const opened = await open(id);
      if (opened) remember(kind, opened);
    },
    [close, kind, open, patch],
  );

  const turnOn = useCallback(async () => {
    patch({ state: "asking", problem: undefined });
    const last = remembered(kind);
    const opened = await open(last === OFF ? undefined : last);
    if (opened) remember(kind, opened);
  }, [kind, open, patch]);

  return { ...device, choose, turnOn };
}
