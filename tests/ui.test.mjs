import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { after, before } from "node:test";
import { chromium } from "playwright";
import { startServer } from "./helpers/server.mjs";

const axeSource = await readFile(
  new URL("../node_modules/axe-core/axe.min.js", import.meta.url),
  "utf8",
);

let server;
let browser;

before(async () => {
  server = await startServer();
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await server?.stop();
});

test("guest discovery, search, and account session flow", async () => {
  const stamp = Date.now();
  const email = `ui-${stamp}@example.com`;
  const password = "matinee-ui-password";
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: "dark",
    // Keep this run's auth rate-limit bucket separate from other local suites.
    extraHTTPHeaders: { "cf-connecting-ip": `192.0.2.${(stamp % 200) + 1}` },
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  try {
    await page.goto(server.base, { waitUntil: "domcontentloaded" });
    await page.locator("#welcome-title").waitFor({ timeout: 15_000 });
    assert.match(await page.locator("#welcome-title").textContent(), /Find something/i);
    assert.equal(
      await page.getByRole("button", { name: /Guest Save your taste/i }).count(),
      1,
      "the account trigger names both its visible lines",
    );

    await page.locator('.topnav__link[href="/browse"]').click();
    await page.getByRole("heading", { name: "Find your next favorite." }).waitFor({
      timeout: 15_000,
    });
    await page.locator(".film-grid .film-card").first().waitFor({ timeout: 15_000 });

    const search = page.getByRole("button", { name: /^Search/ });
    await search.click();
    const input = page.getByRole("combobox", { name: "Search for a film" });
    await input.waitFor({ timeout: 10_000 });
    await input.fill("Parasite");
    const result = page.locator(".palette__result", { hasText: "Parasite" }).first();
    await result.waitFor({ timeout: 15_000 });
    await input.press("Enter");
    await page.waitForURL(/\/film\/\d+$/, { timeout: 15_000 });
    await page.locator("#film-title").waitFor({ timeout: 15_000 });
    assert.match(await page.locator("#film-title").textContent(), /Parasite/);

    await page.locator(".account-trigger").click();
    const dialog = page.getByRole("dialog", { name: "Save your taste" });
    await dialog.waitFor({ timeout: 10_000 });
    const emailInput = dialog.getByLabel("Email");
    await page.waitForTimeout(120);
    assert.equal(
      await emailInput.evaluate((element) => element === document.activeElement),
      true,
      "the account dialog focuses its first field",
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached", timeout: 5_000 });
    assert.equal(
      await page.locator(".account-trigger").evaluate((element) => element === document.activeElement),
      true,
      "the account dialog returns focus to its trigger",
    );

    await page.locator(".account-trigger").click();
    const signupDialog = page.getByRole("dialog", { name: "Save your taste" });
    await signupDialog.getByLabel("Email").fill(email);
    await signupDialog.getByLabel("Password").fill(password);
    const [signupResponse] = await Promise.all([
      page.waitForResponse(
        (response) => response.url().includes("/api/auth/signup"),
        { timeout: 30_000 },
      ),
      signupDialog.getByRole("button", { name: "Create account" }).click(),
    ]);
    assert.equal(
      signupResponse.status(),
      200,
      `signup failed (${signupResponse.status()}): ${await signupResponse.text()}`,
    );
    await signupDialog.waitFor({ state: "detached", timeout: 20_000 });
    const signedInName = new RegExp(`${email.split("@")[0]} Synced`);
    await page.getByRole("button", { name: signedInName }).waitFor({ timeout: 15_000 });

    await page.locator(".account-trigger").click();
    const accountDialog = page.getByRole("dialog", { name: "Your account" });
    await accountDialog.getByText("Your taste is synced.").waitFor({ timeout: 15_000 });
    assert.equal(await accountDialog.locator(".account__email").textContent(), email);
    assert.equal(
      await accountDialog.getByRole("button", { name: "Download my data" }).count(),
      1,
    );
    await accountDialog.getByRole("button", { name: "Close" }).click();

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: signedInName }).waitFor({ timeout: 15_000 });

    await page.locator(".account-trigger").click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page
      .getByRole("button", { name: /Guest Save your taste/i })
      .waitFor({ timeout: 15_000 });

    assert.deepEqual(pageErrors, [], "the page has no uncaught errors");
    assert.deepEqual(
      consoleErrors.filter((message) => /Content Security Policy/i.test(message)),
      [],
      "the app runs without CSP violations",
    );
  } finally {
    await context.close();
  }
});

test("surprise picks can be re-rolled from the film page", async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  try {
    await page.goto(`${server.base}/browse`, { waitUntil: "domcontentloaded" });
    await page.locator(".film-grid .film-card").first().waitFor({ timeout: 15_000 });

    await page.getByRole("button", { name: "Surprise me", exact: true }).click();
    await page.waitForURL(/\/film\/\d+$/, { timeout: 15_000 });
    await page.locator("#film-title").waitFor({ timeout: 15_000 });
    const first = page.url();

    const again = page.getByRole("button", { name: "Surprise me again", exact: true });
    await again.waitFor({ timeout: 10_000 });
    await again.click();
    await page.waitForURL(
      (url) => /\/film\/\d+$/.test(url.pathname) && url.href !== first,
      { timeout: 15_000 },
    );
    await page.locator("#film-title").waitFor({ timeout: 15_000 });
    const second = page.url();
    assert.notEqual(second, first);

    await page.getByRole("button", { name: "Surprise me again", exact: true }).click();
    await page.waitForURL(
      (url) => /\/film\/\d+$/.test(url.pathname) && url.href !== second,
      { timeout: 15_000 },
    );

    assert.deepEqual(pageErrors, [], "re-rolling surprise has no uncaught errors");
  } finally {
    await context.close();
  }
});

test("back to browse keeps the filters that led to the film", async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  try {
    await page.goto(`${server.base}/browse?genre=Horror&sort=rating`, {
      waitUntil: "domcontentloaded",
    });
    const firstCard = page.locator(".film-grid .film-card").first();
    await firstCard.waitFor({ timeout: 15_000 });
    const firstTitle = await page.locator(".film-card__title").first().textContent();

    await firstCard.locator(".film-card__link").click();
    await page.waitForURL(/\/film\/\d+$/, { timeout: 15_000 });
    await page.locator("#film-title").waitFor({ timeout: 15_000 });

    await page.getByRole("link", { name: "Back to browse" }).click();
    await page.waitForURL(/\/browse\?/, { timeout: 15_000 });
    const url = new URL(page.url());
    assert.equal(url.pathname, "/browse");
    assert.equal(url.searchParams.get("genre"), "Horror");
    assert.equal(url.searchParams.get("sort"), "rating");

    await page.locator(".film-grid .film-card").first().waitFor({ timeout: 15_000 });
    assert.equal(
      await page.locator(".film-card__title").first().textContent(),
      firstTitle,
      "the same filtered ordering is restored",
    );
    assert.deepEqual(pageErrors, [], "returning to browse has no uncaught errors");
  } finally {
    await context.close();
  }
});

test("changing region drops a service the new region doesn't offer", async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  try {
    // Hulu is offered in the US catalogue, but not in the UK one.
    await page.goto(`${server.base}/browse?provider=15`, { waitUntil: "domcontentloaded" });
    await page.locator(".film-grid .film-card").first().waitFor({ timeout: 15_000 });
    assert.match(
      await page.locator(".browse-meta p").textContent(),
      /on Hulu in United States/,
    );

    await page.locator(".film-card__link").first().click();
    await page.waitForURL(/\/film\/\d+$/, { timeout: 15_000 });
    await page.locator("#film-title").waitFor({ timeout: 15_000 });
    await page.getByLabel("Streaming region").selectOption("GB");

    await page.getByRole("link", { name: "Back to browse" }).click();
    await page.waitForURL(
      (url) => url.pathname === "/browse" && !url.searchParams.has("provider"),
      { timeout: 15_000 },
    );

    const service = page.getByLabel("Streaming service");
    assert.equal(await service.inputValue(), "");
    assert.equal(await service.locator("option:checked").textContent(), "Any service");
    await page.locator(".film-grid .film-card").first().waitFor({ timeout: 15_000 });

    const meta = await page.locator(".browse-meta p").textContent();
    assert.doesNotMatch(meta, /on your service/, "the stale service is not reported");
    assert.match(meta, /films? found/, "the region's full catalogue is shown");
    assert.deepEqual(pageErrors, [], "changing region has no uncaught errors");
  } finally {
    await context.close();
  }
});

test("browse search matches titles without accents", async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  try {
    await page.goto(`${server.base}/browse?q=amelie`, { waitUntil: "domcontentloaded" });
    await page
      .locator(".film-card__title", { hasText: "Amélie" })
      .first()
      .waitFor({ timeout: 15_000 });
    assert.ok(
      (await page.locator(".film-card__title", { hasText: "Amélie" }).count()) >= 1,
      "unaccented browse search finds the accented title",
    );
    assert.deepEqual(pageErrors, [], "accent-folded browse search has no errors");
  } finally {
    await context.close();
  }
});

test("browse search ignores punctuation", async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  try {
    await page.goto(`${server.base}/browse?q=spider%20man`, {
      waitUntil: "domcontentloaded",
    });
    await page
      .locator(".film-card__title", { hasText: "Spider-Man" })
      .first()
      .waitFor({ timeout: 15_000 });

    await page.goto(`${server.base}/browse?q=wicked%20for%20good`, {
      waitUntil: "domcontentloaded",
    });
    await page
      .locator(".film-card__title", { hasText: "Wicked: For Good" })
      .first()
      .waitFor({ timeout: 15_000 });

    await page.goto(`${server.base}/browse?q=%21%21%21`, {
      waitUntil: "domcontentloaded",
    });
    await page.locator(".empty-state").waitFor({ timeout: 15_000 });

    assert.deepEqual(pageErrors, [], "punctuation-free browse search has no errors");
  } finally {
    await context.close();
  }
});

test("surprise never offers a film you already rated", async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  try {
    await page.goto(`${server.base}/browse?q=Sicario`, { waitUntil: "domcontentloaded" });
    const cards = page.locator(".film-grid .film-card");
    await cards.first().waitFor({ timeout: 15_000 });
    assert.equal(await cards.count(), 1, "the search narrows to one film");

    const surprise = page
      .getByRole("button", { name: "Surprise me", exact: true })
      .first();
    assert.equal(await surprise.isDisabled(), false);

    await page.getByRole("button", { name: "Love Sicario", exact: true }).click();
    await page
      .getByRole("button", { name: "Remove love for Sicario", exact: true })
      .waitFor();
    await page
      .locator('button:has-text("Surprise me"):disabled')
      .first()
      .waitFor({ timeout: 10_000 });

    assert.equal(await surprise.isDisabled(), true, "the only result is now rated");
    assert.equal(new URL(page.url()).pathname, "/browse");
    assert.deepEqual(pageErrors, [], "the rated-only surprise state has no errors");
  } finally {
    await context.close();
  }
});

test("discovery and browse pass WCAG A/AA checks", async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: "dark",
  });
  const page = await context.newPage();

  try {
    for (const viewport of [
      { name: "desktop", width: 1440, height: 1000 },
      { name: "mobile", width: 390, height: 844 },
    ]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      for (const [route, ready] of [
        ["/", "#welcome-title"],
        ["/browse", ".film-grid .film-card"],
      ]) {
        await page.goto(`${server.base}${route}`, { waitUntil: "domcontentloaded" });
        await page.locator(ready).first().waitFor({ timeout: 15_000 });
        await page.evaluate(axeSource);
        await page.waitForTimeout(300);

        const violations = await page.evaluate(async () => {
          await document.fonts.ready;
          const result = await window.axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            },
          });
          return result.violations.map((violation) => ({
            id: violation.id,
            impact: violation.impact,
            help: violation.help,
            targets: violation.nodes.slice(0, 5).map((node) => node.target.join(" ")),
          }));
        });

        assert.deepEqual(
          violations,
          [],
          `${viewport.name} ${route} has no WCAG A/AA violations`,
        );
      }
    }
  } finally {
    await context.close();
  }
});
