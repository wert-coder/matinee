import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const base = process.env.MATINEE_URL ?? "http://127.0.0.1:8787";
const out = process.env.MATINEE_SHOTS ?? "docs";
await mkdir(out, { recursive: true });

const catalogue = await fetch(`${base}/data/catalogue.json`).then((response) => {
  if (!response.ok) throw new Error(`Catalogue request failed: ${response.status}`);
  return response.json();
});

function film(title) {
  const match = catalogue.films.find((entry) => entry.title.toLowerCase() === title.toLowerCase());
  if (!match) throw new Error(`Missing seed film: ${title}`);
  return match;
}

const loved = [
  "Parasite",
  "Everything Everywhere All at Once",
  "Mad Max: Fury Road",
  "Arrival",
  "The Grand Budapest Hotel",
  "Dune: Part Two",
  "Knives Out",
  "Oppenheimer",
].map(film);
const passed = ["The Substance", "F1"].map(film);
const saved = ["Sinners", "Perfect Days", "Conclave", "Anatomy of a Fall"].map(film);

const payload = {
  region: "US",
  ratings: Object.fromEntries([
    ...loved.map((entry) => [entry.id, 1]),
    ...passed.map((entry) => [entry.id, -1]),
  ]),
  watchlist: saved.map((entry) => entry.id),
  films: Object.fromEntries([...loved, ...passed, ...saved].map((entry) => [entry.id, entry])),
};

const seed = ({ payload }) => {
  localStorage.setItem("matinee.v2", JSON.stringify(payload));
};

const browser = await chromium.launch();

async function settle(page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  await page
    .waitForFunction(
      () => {
        const visible = [...document.images].filter((image) => {
          const rect = image.getBoundingClientRect();
          return rect.width > 0 && rect.bottom > -160 && rect.top < window.innerHeight + 160;
        });
        return visible.length > 0 && visible.every((image) => image.complete && image.naturalWidth > 0);
      },
      undefined,
      { timeout: 12_000 },
    )
    .catch(() => {});
  await page.waitForTimeout(450);
}

async function shot(page, name, options = {}) {
  await page.screenshot({ path: `${out}/${name}.png`, ...options });
  console.log(`wrote ${out}/${name}.png`);
}

const desktop = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  reducedMotion: "reduce",
  colorScheme: "dark",
});
await desktop.addInitScript(seed, { payload });
const page = await desktop.newPage();

await page.goto(base, { waitUntil: "domcontentloaded" });
await settle(page);
await shot(page, "01-discover");

const heroLink = await page.locator(".hero__actions a.btn--primary[href^='/film/']").getAttribute("href");
if (!heroLink) throw new Error("No hero film link on Discover");
console.log("hero:", await page.locator(".hero__title").textContent(), heroLink);

await page.goto(`${base}/browse`, { waitUntil: "domcontentloaded" });
await settle(page);
await shot(page, "02-browse");

await page.goto(`${base}${heroLink}`, { waitUntil: "domcontentloaded" });
await settle(page);
await shot(page, "03-film");

await page.goto(`${base}/taste`, { waitUntil: "domcontentloaded" });
await settle(page);
await shot(page, "04-taste");

await page.goto(`${base}/how-it-works`, { waitUntil: "domcontentloaded" });
await settle(page);
await shot(page, "05-how-it-works");

await page.goto(`${base}/watchlist`, { waitUntil: "domcontentloaded" });
await settle(page);
await shot(page, "06-watchlist");

await page.goto(base, { waitUntil: "domcontentloaded" });
await settle(page);
await page.locator(".search-trigger").click();
await page.locator(".palette__search input").fill("dune");
await page.waitForSelector(".palette__result");
await page.waitForTimeout(900);
await shot(page, "07-search");

const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  reducedMotion: "reduce",
  isMobile: true,
  hasTouch: true,
  colorScheme: "dark",
});
await mobile.addInitScript(seed, { payload });
const phone = await mobile.newPage();

await phone.goto(base, { waitUntil: "domcontentloaded" });
await settle(phone);
await shot(phone, "08-mobile-discover");

await phone.goto(`${base}${heroLink}`, { waitUntil: "domcontentloaded" });
await settle(phone);
await shot(phone, "09-mobile-film");

await browser.close();
