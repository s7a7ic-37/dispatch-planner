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
