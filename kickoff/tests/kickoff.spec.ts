import { expect, test } from "@playwright/test";

test("fixtures support date, league, market, probability and search filters", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "The game, decoded." })).toBeVisible();
  await expect(page.getByText("Demo data", { exact: true })).toBeVisible();
  const cards = page.locator(".match-card");
  await expect(cards).toHaveCount(8);
  await page.getByLabel("League", { exact: true }).selectOption("es.1");
  await expect(cards).toHaveCount(2);
  await page.getByLabel("Betting market", { exact: true }).selectOption("Match result");
  await expect(cards.first()).toContainText(/to win|Draw/);
  await page.getByLabel("Minimum probability").selectOption("99");
  await expect(page.getByRole("heading", { name: "No matching fixtures" })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("button", { name: "Next date" }).click();
  await expect(cards).toHaveCount(4);
  await page.getByLabel("Search teams or leagues").fill("Monaco");
  await expect(page.getByRole("heading", { name: "No matching fixtures" })).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await page.getByRole("button", { name: "Previous date" }).click();
  await expect(cards).toHaveCount(8);
  await page.getByLabel("Choose a date").fill("2030-02-01");
  await expect(page.getByRole("heading", { name: "No fixtures available" })).toBeVisible();
  const noPageOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  expect(noPageOverflow).toBe(true);
});

test("predictions expand, details explain outcomes, and favourites survive reload", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const card = page.getByRole("article").filter({ hasText: "Chelsea" }).first();
  const expand = card.getByRole("button", { name: "View all predictions" });
  await expand.click();
  await expect(card.locator(".prediction-row").first()).toBeVisible();
  const scores = await card.locator('[role="meter"]').evaluateAll(items => items.map(item => Number(item.getAttribute("aria-valuenow"))));
  expect(scores[0]).toBeGreaterThan(0);
  await card.locator(".prediction-row summary").first().click();
  await expect(card.locator(".prediction-row[open] p")).toBeVisible();
  await card.getByRole("button", { name: /Add to favourites/ }).click();
  await card.getByRole("link", { name: "Match details", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Arsenal vs Chelsea" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Team form" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Head to head" })).toBeVisible();
  await expect(page.getByText("No verified team news", { exact: false })).toBeVisible();
  await page.getByLabel("Betting market").selectOption("Both teams to score");
  await expect(page.locator(".prediction-row")).toHaveCount(2);
  await page.getByRole("link", { name: "Favourites", exact: true }).click();
  await expect(page.locator(".match-card")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".match-card")).toHaveCount(1);
  await page.getByRole("button", { name: /Remove from favourites/ }).click();
  await expect(page.getByRole("heading", { name: "No favourites yet" })).toBeVisible();
});

test("top predictions rank fixtures and history shows results and calibration", async ({ page }) => {
  await page.goto("/top-predictions", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Top Predictions" })).toBeVisible();
  const meters = page.getByRole("meter");
  await expect(meters).toHaveCount(21);
  const scores = await meters.evaluateAll(items => items.map(item => Number(item.getAttribute("aria-valuenow"))));
  expect(scores).toEqual([...scores].sort((a, b) => b - a));
  await page.getByLabel("Betting market").selectOption("First-half result");
  await expect(meters).toHaveCount(21);
  await page.getByRole("link", { name: "History", exact: true }).click();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: "Prediction History" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Probability calibration" })).toBeVisible();
  await expect(page.locator(".history-panel tbody tr")).toHaveCount(15);
  await page.getByRole("button", { name: "Show more matches" }).click();
  await expect(page.locator(".history-panel tbody tr")).toHaveCount(30);
});

test("unknown fixtures return the match not found page", async ({ page }) => {
  const response = await page.goto("/matches/does-not-exist");
  await expect(page.getByRole("heading", { name: "Match not found" })).toBeVisible();
  expect(response?.status()).toBe(404);
});
