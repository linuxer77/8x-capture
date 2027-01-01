import { expect, type Page, test } from "@playwright/test";
import { somethingToRecord } from "./tools/chrome";
import { signUp } from "./tools/share";

test.use({
  storageState: { cookies: [], origins: [] },
  launchOptions: { args: ["--auto-select-tab-capture-source-by-title=Something to record"] },
});
const choose = (page: Page) => page.getByRole("button", { name: "Choose what to record" });

async function record(page: Page, mark?: string) {
  const source = await page.context().newPage();
  await somethingToRecord(source);
  const floating = page.context().waitForEvent("page");
  await choose(page).click();
  const controls = await floating;
  await expect(page.getByRole("timer")).toHaveText("00:02", { timeout: 10_000 });
  if (mark) {
    await controls.getByRole("button", { name: /^Bug/ }).click();
    await controls.getByRole("textbox").fill(mark);
    await controls.keyboard.press("Enter");
  }
  await controls.getByRole("button", { name: "Stop" }).click();
  await source.close();
}

test("a bug is recorded, assigned, talked about, and completed with proof", async ({ page, browser, baseURL }, info) => {
  test.skip(info.project.name === "phone", "Phones can't record.");
  test.setTimeout(100_000);
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  const shot = async (name: string, on = page) => {
    await on.waitForTimeout(400);
    await info.attach(name, { body: await on.screenshot(), contentType: "image/png" });
    await on.setViewportSize({ width: 390, height: 844 });
    await on.waitForTimeout(300);
    await info.attach(`${name}-phone`, { body: await on.screenshot({ fullPage: true }), contentType: "image/png" });
    expect(await on.evaluate(() => document.documentElement.scrollWidth), `${name} fits a phone`).toBeLessThanOrEqual(390);
    await on.setViewportSize({ width: 1440, height: 900 });
  };

  await signUp(page, "/projects", "Harsh");
  await expect(page.getByText("Create your first project")).toBeVisible();
  await shot("empty");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Organization").fill("8x");
  await page.getByLabel("Project name").fill("8x Product A");
  await shot("new");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText("No issues yet")).toBeVisible();
  await shot("no-issues");

  // Priya joins with the invite link, and is in the project at once.
  await page.getByRole("link", { name: "8x", exact: true }).last().click();
  await expect(page.getByRole("button", { name: "Copy invite link" })).toBeVisible();
  const invite = await page.evaluate(async () => {
    const [team] = await (await fetch("/api/v1/workspaces")).json();
    return (await (await fetch(`/api/v1/workspaces/${team.id}`)).json()).invite as string;
  });
  const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  const priya = await context.newPage();
  await signUp(priya, `/join/${invite}`, "Priya");
  await priya.getByRole("button", { name: "Join organization" }).click();
  await expect(priya).toHaveURL(/organizations/);

  await page.goto("/projects");
  await page.getByRole("main").getByRole("link", { name: /Product A/ }).click();
  await page.getByRole("link", { name: "New issue" }).click();
  await page.getByRole("combobox", { name: "Area" }).click();
  await page.getByRole("option", { name: "Backend" }).click();
  await page.getByRole("combobox", { name: "Assign to" }).click();
  await page.getByRole("option", { name: "Priya" }).click();
  await shot("report");
  await record(page, "Discount doesn’t update the total");

  // It opens by itself, named after the note.
  await expect(page).toHaveURL(/\/projects\/8x-product-a-\w+\/1$/, { timeout: 40_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Discount doesn’t update the total");
  await shot("issue");

  // The list's small picture once stopped the player from showing its own, and the video opened black.
  const refused: string[] = [];
  priya.on("requestfailed", (request) => request.resourceType() === "image" && refused.push(request.failure()?.errorText ?? ""));
  await priya.goto("/projects");
  await shot("assigned", priya);
  await priya.getByRole("region", { name: "Assigned to you" }).getByRole("link").click();
  await expect(priya.locator("video").first()).toBeVisible();
  await priya.getByLabel("Comment", { exact: true }).fill("I can see it. Looking now.");
  await priya.keyboard.press("Enter");
  await expect(priya.getByText("I can see it. Looking now.")).toBeVisible();
  expect(refused).toEqual([]);
  await priya.getByRole("button", { name: "Complete", exact: true }).click();
  await priya.getByRole("menuitem", { name: "Record the fix" }).click();
  await expect(priya.getByText("Show that it’s fixed")).toBeVisible();
  await shot("fix", priya);
  await record(priya);
  await expect(priya).toHaveURL(/\/1$/, { timeout: 40_000 });
  await expect(priya.getByText("completed it")).toBeVisible();
  await priya.getByRole("button", { name: "Watch the fix" }).click();
  await expect(priya.getByRole("button", { name: "The fix", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(priya.locator("video").first()).toBeVisible();
  await shot("done", priya);

  await page.goBack();
  await page.goto("/projects");
  await page.getByRole("main").getByRole("link", { name: /Product A/ }).click();
  await page.getByRole("button", { name: /^Completed/ }).click();
  await expect(page.getByRole("link", { name: /Discount/ })).toBeVisible();
  await shot("list");
  await page.getByRole("link", { name: "New issue" }).click();
  await page.getByRole("button", { name: "Use a video you have" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Recording|Discount/ }).click();
  await expect(page).toHaveURL(/\/2$/);
  await expect(page.locator("video").first()).toBeVisible();
  await page.getByRole("navigation", { name: "Project", exact: true }).getByRole("link", { name: /Videos/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Videos in 8x Product A");
  await shot("project-videos");
  await page.getByRole("link", { name: "Settings" }).click();
  await shot("settings");
  await page.getByRole("combobox", { name: "Who can open it" }).click();
  await page.getByRole("option", { name: "Only people you choose" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await priya.reload();
  await expect(priya.getByText("completed it")).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("an issue can be written, changed, completed and opened again", async ({ page }, info) => {
  await signUp(page, "/projects", "Harsh");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Organization").fill("8x");
  await page.getByLabel("Project name").fill("Shop");
  await page.getByRole("button", { name: "Remove Backend" }).click();
  await page.getByRole("button", { name: "Add" }).click();
  await page.getByLabel("Area 2").fill("Payments");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("link", { name: "New issue" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Refunds are slow");
  await page.getByLabel("Details").fill("It takes a minute.");
  await page.getByRole("combobox", { name: "Area" }).click();
  await page.getByRole("option", { name: "Payments" }).click();
  await page.getByRole("button", { name: /^Create (issue|without a video)$/ }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Refunds are slow #1");
  await expect(page.getByRole("combobox", { name: "Area" })).toHaveText("Payments");
  await page.getByRole("button", { name: "More for this issue" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await page.getByRole("dialog").getByLabel("Title").fill("Refunds take a minute");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Refunds take a minute #1");
  await info.attach("written", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  await page.getByRole("button", { name: "Complete", exact: true }).click();
  await page.getByRole("menuitem", { name: "Without a video" }).click();
  await page.getByRole("button", { name: "Open again" }).click();
  await expect(page.getByText("opened it again")).toBeVisible();
  await page.getByRole("link", { name: "Shop" }).last().click();
  await expect(page.getByRole("button", { name: /^Open/ })).toHaveText("Open 1");
});
