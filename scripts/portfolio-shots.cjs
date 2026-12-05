// Portfolio screenshots against the production build (no Next.js dev overlay).
// Run: npm run build && npm start, then node scripts/portfolio-shots.cjs
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const BASE = process.env.SHOT_BASE || "http://localhost:3000";
const OUT = path.join(__dirname, "..", "docs");

async function settle(page, ms = 900) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(ms);
}

async function shootAt(page, target, file, offset = -40) {
  const top = await target
    .first()
    .evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await page.evaluate((y) => window.scrollTo(0, Math.max(0, y)), Math.round(top + offset));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, file) });
  console.log("captured", file);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });

  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await settle(page, 1400);
  await page.screenshot({ path: path.join(OUT, "overview.png") });
  console.log("captured overview.png");

  await shootAt(page, page.getByRole("heading", { name: "The lead" }), "overview-lead.png", -70);
  await shootAt(page, page.getByRole("heading", { name: "Price movement" }), "overview-movement.png", -30);
  await shootAt(page, page.getByRole("heading", { name: "Where prices differ" }), "overview-geography.png", -30);

  await page.goto(BASE + "/explorer", { waitUntil: "networkidle" });
  await settle(page);
  await shootAt(page, page.locator("form"), "explorer.png", -40);

  await page.goto(BASE + "/locations", { waitUntil: "networkidle" });
  await settle(page, 1400);
  await shootAt(page, page.locator("[data-chart=state-map]"), "locations.png", -220);

  // The forecast story needs the full model table in frame.
  const tall = await browser.newPage({
    viewport: { width: 1440, height: 1380 },
    deviceScaleFactor: 1,
  });
  await tall.goto(BASE + "/forecast", { waitUntil: "networkidle" });
  await settle(tall, 1400);
  await shootAt(tall, tall.locator("figure").first(), "forecast.png", -205);
  await tall.close();

  await page.goto(BASE + "/anomalies", { waitUntil: "networkidle" });
  await settle(page, 1400);
  await shootAt(page, page.getByLabel("Detection method"), "anomalies.png", -93);

  // Fill a real basket so the screenshot shows a result, not the empty state.
  await page.goto(BASE + "/basket", { waitUntil: "networkidle" });
  await settle(page);
  for (const term of ["ayam", "telur", "minyak"]) {
    await page.getByLabel("Search products to add").fill(term);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    const add = page.getByRole("button", { name: "Add", exact: true }).first();
    await add.waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
    await add.click();
    await page.waitForTimeout(300);
  }
  await page.getByRole("button", { name: /Compare basket across locations/ }).click();
  await page.getByText(/Basket totals/).waitFor({ timeout: 20000 });
  await settle(page, 600);
  await shootAt(page, page.getByText("1 · Build the basket"), "basket.png", -60);

  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  await mobile.goto(BASE + "/", { waitUntil: "networkidle" });
  await settle(mobile, 1200);
  await mobile.screenshot({ path: path.join(OUT, "mobile.png") });
  console.log("captured mobile.png");

  await browser.close();
})();
