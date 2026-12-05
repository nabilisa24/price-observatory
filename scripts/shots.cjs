// Local visual QA helper: screenshots key routes at desktop and mobile widths.
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const OUT = path.join(__dirname, "..", "screens");
const ROUTES = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["/", "/explorer", "/explorer/1", "/locations", "/forecast", "/anomalies", "/basket", "/methodology"];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const errors = [];
  for (const [label, viewport] of [
    ["desktop", { width: 1440, height: 950 }],
    ["mobile", { width: 390, height: 844 }],
  ]) {
    const page = await browser.newPage({ viewport: viewport, deviceScaleFactor: 1 });
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`${label} ${page.url()} :: ${m.text()}`);
    });
    page.on("pageerror", (e) => errors.push(`${label} ${page.url()} :: ${e.message}`));
    for (const route of ROUTES) {
      await page.goto("http://localhost:3000" + route, { waitUntil: "networkidle" });
      await page.waitForTimeout(800);
      const base = `${label}-${route === "/" ? "overview" : route.replace(/\//g, "-").replace(/^-/, "")}`;

      if (route === "/") {
        const offsets = label === "desktop" ? [0, 940, 1880, 2820, 3760] : [0, 830, 1660, 2490];
        for (let i = 0; i < offsets.length; i++) {
          await page.evaluate((y) => window.scrollTo(0, y), offsets[i]);
          await page.waitForTimeout(450);
          await page.screenshot({ path: path.join(OUT, `${base}-${i + 1}.png`) });
          console.log("captured", `${base}-${i + 1}.png`);
        }
      } else {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: path.join(OUT, `${base}-top.png`) });
        await page.screenshot({ path: path.join(OUT, `${base}-full.png`), fullPage: true });
        console.log("captured", `${base}-top.png`, `${base}-full.png`);
      }
    }
    await page.close();
  }
  await browser.close();
  console.log("console errors:", errors.length ? errors.join("\n") : "none");
})();
