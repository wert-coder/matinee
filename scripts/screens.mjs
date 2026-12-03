import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const base = process.env.MATINEE_URL ?? "http://localhost:5173";
const out = process.env.MATINEE_SHOTS ?? "docs";
await mkdir(out, { recursive: true });

const browser = await chromium.launch();

async function settle(page) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(500);
}

async function shot(page, name, fullPage = true) {
  await page.screenshot({ path: `${out}/${name}.png`, fullPage });
  console.log(`wrote ${out}/${name}.png`);
}

const desktop = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  reducedMotion: "reduce",
});
const page = await desktop.newPage();
await page.goto(base);
await settle(page);
await shot(page, "01-onboarding");

const popular = await page.evaluate(async () => {
  const response = await fetch("/api/movies?limit=12&sort=popular");
  return response.json();
});
const picks = popular.items;
const ratings = Object.fromEntries(
  picks.slice(0, 8).map((movie, index) => [movie.id, index % 4 === 0 ? 4.5 : index % 3 === 0 ? 4 : 5]),
);
const watchlist = picks.slice(8, 11).map((movie) => movie.id);

await desktop.addInitScript(
  ({ ratings, watchlist }) => {
    localStorage.setItem("matinee.v1", JSON.stringify({ ratings, watchlist }));
  },
  { ratings, watchlist },
);

await page.goto(base);
await settle(page);
await shot(page, "02-discover");

const heroTitle = await page.locator(".hero__title").textContent();
console.log("hero:", heroTitle);
const heroLink = await page.locator(".hero__poster-link").getAttribute("href");
await page.goto(`${base}${heroLink}`);
await settle(page);
await shot(page, "03-film");

await page.goto(`${base}/films`);
await settle(page);
await shot(page, "04-catalogue");

await page.goto(`${base}/taste`);
await settle(page);
await shot(page, "05-taste");

await page.goto(`${base}/method`);
await settle(page);
await shot(page, "06-method");

await page.goto(`${base}/watchlist`);
await settle(page);
await shot(page, "07-watchlist");

await page.goto(base);
await settle(page);
await page.keyboard.press("/");
await page.waitForTimeout(400);
await page.keyboard.type("the");
await page.waitForTimeout(700);
await shot(page, "08-search", false);

const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  reducedMotion: "reduce",
  isMobile: true,
  hasTouch: true,
});
await mobile.addInitScript(
  ({ ratings, watchlist }) => {
    localStorage.setItem("matinee.v1", JSON.stringify({ ratings, watchlist }));
  },
  { ratings, watchlist },
);
const phone = await mobile.newPage();
await phone.goto(base);
await settle(phone);
await shot(phone, "09-mobile-discover", false);
await phone.goto(`${base}${heroLink}`);
await settle(phone);
await shot(phone, "10-mobile-film", false);

await browser.close();
