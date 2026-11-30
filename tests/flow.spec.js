import { expect, test } from "@playwright/test";

test("fleet limits change the schedule and explain what was left out", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dispatch Planner" })).toBeVisible();
  const width = page.viewportSize().width;
  expect(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([width, width]);

  const results = page.getByRole("region", { name: "Vehicle schedule" });
  const unscheduled = page.getByRole("region", { name: "Unscheduled orders" });
  const build = page.getByRole("button", { name: "Build schedule" });
  const reset = page.getByRole("button", { name: "Reset" });
  const firstVan = page.getByRole("group", { name: "Van 01" });
  const secondVan = page.getByRole("group", { name: "Van 02" });
  const capacity = firstVan.getByLabel("Capacity (parcels)");
  const shiftEnd = secondVan.getByLabel("Shift ends");
  const pharmacy = "Marsh Street Pharmacy";

  await expect(results.getByRole("status")).toHaveText("6 of 8 scheduled");
  await expect(results.getByRole("heading", { name: pharmacy })).toBeVisible();
  await expect(unscheduled.getByText("The trip takes 30 minutes. Its delivery window is 20 minutes.")).toBeVisible();
  await capacity.fill("22");
  await expect(page.getByText("Build the schedule to apply your changes.")).toBeVisible();
  await expect(results.getByRole("heading", { name: pharmacy })).toBeVisible();
  await build.click();
  await expect(results.getByRole("status")).toHaveText("4 of 8 scheduled");
  await expect(results.getByRole("heading", { name: pharmacy })).toHaveCount(0);
  const displaced = unscheduled.getByRole("listitem").filter({ hasText: pharmacy });
  await expect(displaced.getByText("This order has 28 parcels. The largest van holds 22.")).toBeVisible();

  await reset.click();
  await expect(capacity).toHaveValue("36");
  await expect(results.getByRole("status")).toHaveText("6 of 8 scheduled");
  await shiftEnd.fill("08:50");
  await build.click();
  await expect(results.getByText("08:30–08:50 · 20 parcels max")).toBeVisible();
  await expect(results.getByText("No trips scheduled for this van.")).toBeVisible();
  await expect(results.getByRole("status")).toHaveText("5 of 8 scheduled");
  await expect(unscheduled.getByText(/(leave another order out|finish the trip within both)/).first()).toBeVisible();

  await capacity.fill("0");
  expect(await capacity.evaluate(input => input.validity.rangeUnderflow)).toBe(true);
  await build.click();
  await expect(results.getByRole("status")).toHaveText("5 of 8 scheduled");
  await reset.click();
  await expect(shiftEnd).toHaveValue("11:45");
  await expect(results.getByRole("status")).toHaveText("6 of 8 scheduled");
});

test("sharing opens the exact applied schedule in a fresh browser context", async ({ page, browser }) => {
  await page.addInitScript(() => {
    const replaceState = history.replaceState.bind(history);
    window.replacements = 0;
    history.replaceState = (...args) => { window.replacements++; return replaceState(...args); };
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async url => {
      if (window.denyPlanCopy) throw new Error("Clipboard denied in test");
      window.copiedPlan = url;
    } } });
  });
  await page.goto("/?ref=portfolio#sample");
  const first = page.getByRole("group", { name: "Van 01" });
  const second = page.getByRole("group", { name: "Van 02" });
  const capacity = first.getByLabel("Capacity (parcels)");
  expect(await page.evaluate(() => window.replacements)).toBe(0);
  await capacity.fill("22");
  await first.getByLabel("Shift ends").fill("11:55");
  await second.getByLabel("Capacity (parcels)").fill("19");
  await second.getByLabel("Shift ends").fill("08:50");
  const build = page.getByRole("button", { name: "Build schedule" });
  await build.click();
  await expect(page.getByText("4 of 8 scheduled", { exact: true })).toBeVisible();
  const applied = page.url();
  expect(new URL(applied).searchParams.get("plan")).toBe("1.22.715.19.530");
  expect(new URL(applied).searchParams.get("ref")).toBe("portfolio");
  expect(new URL(applied).hash).toBe("#sample");
  const shareable = new URL("/?plan=1.22.715.19.530", applied).href;
  await build.click();
  expect(await page.evaluate(() => window.replacements)).toBe(1);
  const schedule = await page.locator("#schedule").innerText();
  const reasons = await page.locator("#unassigned-list").innerText();

  await capacity.fill("36");
  const copy = page.getByRole("button", { name: "Copy plan link", exact: true });
  expect((await copy.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await copy.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Plan link copied.", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.copiedPlan)).toBe(shareable);
  await expect(page.getByText("Build the schedule to apply your changes.")).toBeVisible();
  await expect(page).toHaveURL(applied);
  await expect(page.locator("#schedule")).toHaveText(schedule, { useInnerText: true });

  await page.evaluate(() => { window.denyPlanCopy = true; });
  await copy.click();
  const fallback = page.getByRole("textbox", { name: "Plan link", exact: true });
  await expect(fallback).toBeFocused();
  await expect(fallback).toHaveValue(shareable);
  expect(await fallback.evaluate(input => [input.selectionStart, input.selectionEnd])).toEqual([0, shareable.length]);
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page).toHaveURL(new URL("/?ref=portfolio#sample", applied).href);

  const viewport = page.viewportSize();
  const context = await browser.newContext({ viewport, isMobile: viewport.width === 320, hasTouch: viewport.width === 320 });
  try {
    const opened = await context.newPage();
    await opened.goto(shareable);
    await opened.reload();
    const reopenedFirst = opened.getByRole("group", { name: "Van 01" });
    const reopenedSecond = opened.getByRole("group", { name: "Van 02" });
    await expect(reopenedFirst.getByLabel("Capacity (parcels)")).toHaveValue("22");
    await expect(reopenedFirst.getByLabel("Shift ends")).toHaveValue("11:55");
    await expect(reopenedSecond.getByLabel("Capacity (parcels)")).toHaveValue("19");
    await expect(reopenedSecond.getByLabel("Shift ends")).toHaveValue("08:50");
    await expect(opened.locator("#schedule")).toHaveText(schedule, { useInnerText: true });
    await expect(opened.locator("#unassigned-list")).toHaveText(reasons, { useInnerText: true });
    expect(await opened.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([viewport.width, viewport.width]);
    await opened.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(opened.getByText("6 of 8 scheduled", { exact: true })).toBeVisible();
    expect(new URL(opened.url()).search).toBe("");

    await opened.goto(new URL("/?ref=portfolio&plan=1.22.715.19&plan=1.22.715.19.530#sample", applied).href);
    await expect(opened.getByText("This plan link is invalid. Showing the default fleet limits.")).toBeVisible();
    await expect(opened.getByText("6 of 8 scheduled", { exact: true })).toBeVisible();
    await expect(reopenedFirst.getByLabel("Capacity (parcels)")).toHaveValue("36");
    await expect(reopenedSecond.getByLabel("Shift ends")).toHaveValue("11:45");
    await expect(opened).toHaveURL(new URL("/?ref=portfolio#sample", applied).href);
  } finally { await context.close(); }
});
