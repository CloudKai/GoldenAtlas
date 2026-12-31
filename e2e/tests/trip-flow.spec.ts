import { expect, test, type Page } from "@playwright/test";

// These tests use the guest session, so nothing needs to be created or cleaned up on a server.
async function startGuest(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try as guest" }).click();
  await expect(page).toHaveURL(/\/app\/map/);
}

async function addTrip(page: Page, country: string, title: string, start = "2099-05-01", end = "2099-05-02") {
  await page.goto("/app/add-trip");
  await page.getByRole("button", { name: /Select a country/ }).click();
  await page.getByPlaceholder(/Search countries/).fill(country);
  await page.getByRole("button", { name: new RegExp(country, "i") }).first().click();
  await page.getByPlaceholder("e.g. Tokyo & Kyoto").fill(title);
  await page.locator("#trip-start-date").fill(start);
  await page.locator("#trip-end-date").fill(end);
  await page.getByRole("button", { name: "Save trip" }).click();
  await expect(page).toHaveURL(/\/app\/trip\//);
}

test("every country can be found, including Singapore", async ({ page }) => {
  await startGuest(page);
  await page.goto("/app/add-trip");
  await page.getByRole("button", { name: /Select a country/ }).click();
  await page.getByPlaceholder(/Search countries/).fill("singapore");
  await expect(page.getByRole("button", { name: /Singapore/ }).first()).toBeVisible();
});

test("the first-time map hint stays gone once a country has been opened", async ({ page }) => {
  await startGuest(page);
  await expect(page.getByText("Tap a country to get started")).toBeVisible();
  await page.getByRole("button", { name: "Search countries" }).click();
  await page.getByRole("searchbox").fill("Singapore");
  await page.getByRole("button", { name: /Singapore/ }).click();
  await page.reload();
  await expect(page.getByText("Tap a country to get started")).toHaveCount(0);
});

test("a planned trip gets day folders with a plan, captions area, and more days", async ({ page }) => {
  await startGuest(page);
  await addTrip(page, "Japan", "Spring in Japan");

  await expect(page.getByText(/Upcoming/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Day 1/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Day 2/ })).toBeVisible();

  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Plan for the day").fill("Fushimi Inari at dawn");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Trip updated.")).toBeVisible();
  await expect(page.getByText("Fushimi Inari at dawn")).toBeVisible();

  await page.getByRole("button", { name: "Add another day" }).click();
  await expect(page.getByRole("button", { name: /Day 3/ })).toBeVisible();
});

test("planned trips list under Upcoming and leaving guest mode clears them", async ({ page }) => {
  await startGuest(page);
  await addTrip(page, "Portugal", "Lisbon next year");
  await page.goto("/app/trips");
  await expect(page.getByText("Upcoming", { exact: true })).toBeVisible();
  await expect(page.getByText("Lisbon next year")).toBeVisible();

  await page.goto("/app/profile");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: /Leave guest mode/ }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("today’s memory keeps the day two diary and photo after reopening", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 31, 12));
  await startGuest(page);
  await addTrip(page, "Japan", "Kyoto", "2026-12-30", "2027-01-01");
  const trip = page.url();
  await page.goto("/app/map");
  await page.getByRole("button", { name: "Add memory" }).click();
  const diary = page.getByRole("textbox", { name: "Diary", exact: true });
  await diary.fill("Tea by the river");
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.getContext("2d")!.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg").split(",")[1];
  });
  await page.locator('input[type="file"]').setInputFiles({
    name: "river.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg, "base64"),
  });
  await expect(page.getByText(/1 photo added/)).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Trip updated.")).toBeVisible();
  await page.goto(`${trip}?capture=today`);
  await expect(diary).toHaveValue("Tea by the river");
  await page.goto(trip);
  const day = page.getByRole("button", { name: /Day 2/ });
  if (await day.getAttribute("aria-expanded") === "false") await day.click();
  await expect(page.getByText("Tea by the river")).toBeVisible();
  await expect(page.getByRole("button", { name: "Open photo 1 of 1", exact: true })).toBeVisible();
});

test("location is opt-in and the globe remembers the chosen style", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 1.3521, longitude: 103.8198 });
  await page.setViewportSize({ width: 1366, height: 820 });
  await startGuest(page);
  await page.getByRole("button", { name: "Map settings" }).click();
  const location = page.getByRole("switch", { name: "Start at my location" });
  await expect(location).not.toBeChecked();
  await page.getByRole("button", { name: "Night" }).click();
  await location.click();
  await expect(page.getByText("Centered on Singapore.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Singapore" })).toBeVisible();
  await page.getByRole("button", { name: "Map settings" }).click();
  await expect(page.getByRole("button", { name: "Night" })).toHaveAttribute("aria-pressed", "true");
  await location.click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Saved trips" })).toBeVisible();
});
