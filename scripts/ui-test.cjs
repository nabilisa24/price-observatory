// Interaction checks for the main analytical controls. Requires `npm run dev` + the API.
const { chromium } = require("playwright");

const BASE = "http://localhost:3000";
let failures = 0;

function check(condition, label) {
  if (condition) {
    console.log("  ok  ", label);
  } else {
    failures += 1;
    console.error("  FAIL", label);
  }
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });

  // ---- Overview: product selection updates the movement chart ----
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  const movement = page.locator("section", { hasText: "Price movement" }).first();
  const select = movement.getByLabel("Product");
  const before = await movement.locator("p[aria-live=polite]").first().innerText();
  await select.selectOption({ index: 5 });
  await page.waitForTimeout(1200);
  const after = await movement.locator("p[aria-live=polite]").first().innerText();
  check(before !== after, "price movement updates after selecting a product");

  await movement.getByRole("button", { name: "Weekly" }).click();
  await page.waitForTimeout(1200);
  const weekly = await movement.locator("p[aria-live=polite]").first().innerText();
  check(/weekly/i.test(weekly), "weekly aggregation is applied");
  check(await movement.locator("[data-chart], canvas").count() > 0, "movement chart renders");

  // ---- Geography: product selection updates the state ranking ----
  const geo = page.locator("section", { hasText: "Where prices differ" }).first();
  await geo.getByLabel("Product").selectOption({ index: 8 });
  await page.waitForTimeout(1500);
  check((await geo.locator("li").count()) >= 10, "state ranking renders after product change");

  // ---- Explorer: search and active filter ----
  await page.goto(BASE + "/explorer", { waitUntil: "networkidle" });
  await page.getByLabel("Search products").fill("rice");
  await page.getByRole("button", { name: "Apply" }).click();
  await page.waitForLoadState("networkidle");
  check(page.url().includes("q=rice"), "explorer search is reflected in the URL");
  check(await page.getByText(/Search: “rice”/).isVisible(), "active filter is visible");
  const rows = await page.locator("tbody tr").count();
  check(rows > 0, "explorer returns matching products");

  // ---- Basket: add a product and compare ----
  await page.goto(BASE + "/basket", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^\+ / }).first().click();
  await page.getByRole("button", { name: /Compare basket across locations/ }).click();
  await page.getByText(/Basket totals/).waitFor({ timeout: 15000 });
  check(await page.getByText(/Basket totals/).isVisible(), "basket comparison renders totals");
  check(await page.getByText(/Basket contents/).isVisible(), "basket line detail renders");

  // ---- Anomalies: method switch ----
  await page.goto(BASE + "/anomalies", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Z-score" }).click();
  await page.getByText(/z-score at or beyond/i).waitFor({ timeout: 15000 });
  check(await page.getByText(/z-score at or beyond/i).isVisible(), "anomaly method switches to z-score");
  await page.getByRole("button", { name: "Isolation Forest" }).click();
  await page.getByText(/Isolation Forest \(scikit-learn/i).waitFor({ timeout: 30000 });
  check(await page.getByText(/Isolation Forest \(scikit-learn/i).isVisible(), "isolation forest method runs server-side");

  // ---- Forecast: horizon switch and model table ----
  await page.goto(BASE + "/forecast", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "12 mo" }).click();
  await page.getByText(/Estimates in figures/).waitFor({ timeout: 30000 });
  check(await page.getByText(/Horizon/).first().isVisible(), "forecast provenance panel present");
  check(await page.getByText(/Estimates in figures/).isVisible(), "forecast figures render");
  check(await page.getByText("ARIMA (1,1,0)").isVisible(), "ARIMA appears in the backtest table");
  check(await page.getByText("Limited history").first().isVisible(), "ML candidates are gated on short history");

  // ---- Mobile navigation ----
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mobile.goto(BASE + "/", { waitUntil: "networkidle" });
  await mobile.getByRole("button", { name: /Menu/ }).click();
  check(await mobile.locator("#mobile-navigation").isVisible(), "mobile navigation drawer opens");
  await mobile.locator("#mobile-navigation").getByRole("link", { name: "Price Explorer" }).click();
  await mobile.waitForURL(/\/explorer/, { timeout: 15000 });
  check(mobile.url().includes("/explorer"), "mobile navigation changes route");

  await browser.close();
  console.log(failures === 0 ? "ALL UI CHECKS PASSED" : `${failures} UI CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
})();
