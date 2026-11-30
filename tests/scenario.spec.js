import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const feasible = "<em>Depot A</em> & sealed";
const heavy = "<em>" + "x".repeat(65) + "</em>";
const scenario = {
  version: 1,
  fleet: [{ id: "van-01", capacity: 22, shiftEnd: 715 }, { id: "van-02", capacity: 19, shiftEnd: 530 }],
  orders: [
    { id: "BOX-1", name: feasible, parcels: 14, minutes: 35, windowStart: 480, windowEnd: 530 },
    { id: "BOX-2", name: heavy, parcels: 90, minutes: 30, windowStart: 540, windowEnd: 620 },
    { id: "BOX-3", name: "Short window", parcels: 10, minutes: 30, windowStart: 600, windowEnd: 610 },
  ],
};

const jsonFile = (data, name = "scenario.json") => ({ name, mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)) });
const fileInput = page => page.getByLabel("Open scenario file", { exact: true });
const capacity = page => page.getByRole("group", { name: "Van 01", exact: true }).getByLabel("Capacity (parcels)");

async function downloadScenario(page) {
  const started = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download scenario", exact: true }).click();
  const download = await started;
  expect(download.suggestedFilename()).toBe("dispatch-scenario.json");
  return { name: download.suggestedFilename(), mimeType: "application/json", buffer: await readFile(await download.path()) };
}

test("imported scenarios stay local, preserve applied output and round-trip exactly", async ({ page, browser }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => new Promise((_, reject) => {
      window.rejectOldCopy = reject;
    }) } });
  });
  await page.goto("/?ref=local#sample");
  await expect(page.getByText("6 of 8 scheduled", { exact: true })).toBeVisible();
  const original = page.url();
  const postNavigation = [];
  page.on("request", request => {
    if (request.url().startsWith("http") && (request.method() !== "GET" || /BOX-|Depot%20A|plan=/.test(request.url()))) postNavigation.push(request.method());
  });

  const copy = page.getByRole("button", { name: "Copy plan link", exact: true });
  await copy.click();
  await fileInput(page).setInputFiles(jsonFile(scenario));
  await expect(page.getByText("Scenario opened.", { exact: true })).toBeVisible();
  await expect(page.getByText("1 of 3 scheduled", { exact: true })).toBeVisible();
  await expect(copy).toBeHidden();
  await page.evaluate(async () => {
    window.rejectOldCopy(new Error("Delayed clipboard denial"));
    await new Promise(requestAnimationFrame);
  });
  await expect(page.getByRole("textbox", { name: "Plan link", exact: true })).toBeHidden();
  await expect(page).toHaveURL(original);
  await expect(page.locator("#schedule").getByRole("heading", { name: feasible, exact: true })).toBeVisible();
  await expect(page.locator("#unassigned-list").getByRole("heading", { name: heavy, exact: true })).toBeVisible();
  await expect(page.locator("#schedule em, #unassigned-list em")).toHaveCount(0);
  await expect(page.getByText("08:00–08:35", { exact: true })).toBeVisible();
  await expect(page.getByText("This order has 90 parcels. The largest van holds 22.", { exact: true })).toBeVisible();
  await expect(page.getByText("The trip takes 30 minutes. Its delivery window is 10 minutes.", { exact: true })).toBeVisible();
  const viewport = page.viewportSize();
  expect(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([viewport.width, viewport.width]);
  const schedule = await page.locator("#schedule").innerText();
  const reasons = await page.locator("#unassigned-list").innerText();

  const invalid = { ...scenario, orders: [...scenario.orders.slice(0, 2), { ...scenario.orders[2], minutes: "fast" }] };
  await fileInput(page).setInputFiles(jsonFile(invalid));
  await expect(page.getByText("Check the fields and unique ID of order 3.", { exact: true })).toBeVisible();
  await expect(page.locator("#draft")).toHaveText("");
  await capacity(page).fill("24");
  await fileInput(page).setInputFiles(jsonFile(invalid));
  await expect(capacity(page)).toHaveValue("24");
  await expect(page.getByText("Build the schedule to apply your changes.")).toBeVisible();
  await expect(page.locator("#schedule")).toHaveText(schedule, { useInnerText: true });
  await expect(page.locator("#unassigned-list")).toHaveText(reasons, { useInnerText: true });
  const exported = await downloadScenario(page);
  expect(JSON.parse(exported.buffer)).toEqual(scenario);
  expect(postNavigation).toEqual([]);

  const context = await browser.newContext({ viewport, isMobile: viewport.width === 320, hasTouch: viewport.width === 320 });
  try {
    const opened = await context.newPage();
    await opened.goto(new URL("/?ref=local&plan=1.22.715.19.530#sample", original).href);
    await fileInput(opened).setInputFiles(exported);
    await expect(opened.locator("#schedule")).toHaveText(schedule, { useInnerText: true });
    await expect(opened.locator("#unassigned-list")).toHaveText(reasons, { useInnerText: true });
    await expect(opened).toHaveURL(original);
    await expect(opened.getByRole("button", { name: "Copy plan link", exact: true })).toBeHidden();
    await opened.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(opened.getByText("6 of 8 scheduled", { exact: true })).toBeVisible();
    await expect(opened.getByRole("button", { name: "Copy plan link", exact: true })).toBeVisible();
  } finally { await context.close(); }
});

test("a valid file asks before replacing unapplied fleet changes", async ({ page }) => {
  await page.goto("/");
  const dialogs = [];
  let accept = false;
  page.on("dialog", async dialog => {
    dialogs.push(dialog.type());
    await (accept ? dialog.accept() : dialog.dismiss());
  });
  await capacity(page).fill("37");
  await capacity(page).fill("36");
  await expect(page.locator("#draft")).toHaveText("");
  await fileInput(page).setInputFiles(jsonFile(scenario));
  await expect(page.getByText("1 of 3 scheduled", { exact: true })).toBeVisible();
  expect(dialogs).toEqual([]);
  const schedule = await page.locator("#schedule").innerText();
  const reasons = await page.locator("#unassigned-list").innerText();
  const exported = await downloadScenario(page);
  const shift = page.getByRole("group", { name: "Van 01", exact: true }).getByLabel("Shift ends");
  await capacity(page).fill("27");
  await shift.fill("11:45");
  await fileInput(page).setInputFiles(jsonFile({ ...scenario, orders: [...scenario.orders, null] }));
  await expect(page.getByText("Check the fields and unique ID of order 4.", { exact: true })).toBeVisible();
  expect(dialogs).toEqual([]);

  const replacement = {
    ...scenario,
    fleet: [{ ...scenario.fleet[0], capacity: 10 }, scenario.fleet[1]],
    orders: [{ ...scenario.orders[0], parcels: 10 }],
  };
  await fileInput(page).setInputFiles(jsonFile(replacement));
  await expect(page.getByText("Kept the current scenario.", { exact: true })).toBeVisible();
  expect(dialogs).toEqual(["confirm"]);
  await expect(capacity(page)).toHaveValue("27");
  await expect(shift).toHaveValue("11:45");
  await expect(page.locator("#schedule")).toHaveText(schedule, { useInnerText: true });
  await expect(page.locator("#unassigned-list")).toHaveText(reasons, { useInnerText: true });
  expect((await downloadScenario(page)).buffer.equals(exported.buffer)).toBe(true);

  accept = true;
  await fileInput(page).setInputFiles(jsonFile(replacement));
  await expect(page.getByText("1 of 1 scheduled", { exact: true })).toBeVisible();
  expect(dialogs).toEqual(["confirm", "confirm"]);
  await expect(capacity(page)).toHaveValue("10");
  expect(JSON.parse((await downloadScenario(page)).buffer)).toEqual(replacement);
});

test("a delayed file cannot override a newer file, fleet edit or reset", async ({ page }) => {
  await page.addInitScript(() => {
    const load = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      if (this.name !== "slow.json") return load.call(this);
      await new Promise(resolve => { window.releaseScenario = resolve; });
      const bytes = await load.call(this);
      window.finishedScenario = true;
      return bytes;
    };
  });
  for (const newer of ["file", "edit", "reset"]) {
    await page.goto("/");
    await expect(page.getByText("6 of 8 scheduled", { exact: true })).toBeVisible();
    await fileInput(page).setInputFiles(jsonFile(scenario, "slow.json"));
    await expect.poll(() => page.evaluate(() => typeof window.releaseScenario)).toBe("function");
    if (newer === "file") {
      await fileInput(page).setInputFiles(jsonFile({ ...scenario, orders: [scenario.orders[0]] }));
      await expect(page.getByText("1 of 1 scheduled", { exact: true })).toBeVisible();
    }
    if (newer === "edit") await capacity(page).fill("23");
    if (newer === "reset") await page.getByRole("button", { name: "Reset", exact: true }).click();
    await page.evaluate(() => window.releaseScenario());
    await page.waitForFunction(() => window.finishedScenario);
    await expect(page.getByText(newer === "file" ? "1 of 1 scheduled" : "6 of 8 scheduled", { exact: true })).toBeVisible();
    if (newer === "edit") await expect(capacity(page)).toHaveValue("23");
  }
});
