import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { after, before } from "node:test";
import { startServer } from "./helpers/server.mjs";

const catalogue = JSON.parse(
  await readFile(new URL("../web/public/data/catalogue.json", import.meta.url), "utf8"),
);
const byTitle = new Map(catalogue.films.map((film) => [film.title.toLowerCase(), film]));

function film(title) {
  const found = byTitle.get(title.toLowerCase());
  assert.ok(found, `catalogue is missing "${title}"`);
  return found;
}

let server;

before(async () => {
  server = await startServer();
});

after(async () => {
  await server?.stop();
});

function clientIp() {
  return `198.51.100.${1 + Math.floor(Math.random() * 250)}`;
}

async function api(path, { method = "GET", body, raw, headers = {} } = {}) {
  const hasBody = body !== undefined || raw !== undefined;
  return fetch(`${server.base}${path}`, {
    method,
    headers: {
      ...(hasBody ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: raw !== undefined ? raw : body === undefined ? undefined : JSON.stringify(body),
  });
}

function sessionCookie(response) {
  const header = response.headers.get("set-cookie");
  assert.ok(header, "response sets a session cookie");
  return header.split(";")[0];
}

test("password hashing stays inside the Worker runtime ceiling", async () => {
  const source = await readFile(new URL("../worker/src/index.ts", import.meta.url), "utf8");
  const match = /const PASSWORD_ITERATIONS = ([\d_]+);/.exec(source);
  assert.ok(match, "PASSWORD_ITERATIONS is defined");
  const iterations = Number(match[1].replaceAll("_", ""));
  assert.ok(iterations >= 60_000, "new hashes are stronger than the legacy baseline");
  // Production Workers Web Crypto rejects PBKDF2 above 100,000 iterations.
  assert.ok(iterations <= 100_000, "PBKDF2 iterations stay within the Workers ceiling");
});

test("health, input limits, and catalogue routes", async () => {
  const health = await api("/api/health");
  assert.equal(health.status, 200);
  const healthBody = await health.json();
  assert.equal(healthBody.ok, true);
  assert.equal(healthBody.accounts, true);

  const home = await api("/");
  assert.equal(home.status, 200);
  const csp = home.headers.get("content-security-policy") ?? "";
  assert.match(csp, /default-src 'self'/, "HTML is served with a restrictive CSP");
  assert.match(csp, /frame-ancestors 'none'/, "CSP blocks framing");
  assert.match(csp, /frame-src 'none'/, "CSP blocks third-party frames");
  assert.doesNotMatch(csp, /image\.tmdb\.org/, "CSP does not allow direct TMDB image loads");
  assert.doesNotMatch(csp, /youtube/, "CSP does not allow YouTube embeds");
  assert.equal(home.headers.get("x-content-type-options"), "nosniff");
  assert.equal(home.headers.get("x-frame-options"), "DENY");
  assert.equal(home.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.ok(home.headers.get("permissions-policy"), "Permissions-Policy is present");

  const staticCatalogue = await fetch(`${server.base}/data/catalogue.json`);
  assert.equal(staticCatalogue.status, 200);
  assert.match(
    staticCatalogue.headers.get("cache-control") ?? "",
    /stale-while-revalidate/,
    "the catalogue can be revalidated in the background",
  );

  const malformed = await api("/api/recommend", { method: "POST", raw: "{" });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).error, "Request body must be valid JSON.");

  const array = await api("/api/recommend", { method: "POST", raw: "[]" });
  assert.equal(array.status, 400);
  assert.equal((await array.json()).error, "Request body must be a JSON object.");

  const oversized = await api("/api/recommend", {
    method: "POST",
    raw: `{"likes":"${"x".repeat(2_200_000)}"}`,
  });
  assert.equal(oversized.status, 413);

  const parasite = film("Parasite");
  const recommend = await api("/api/recommend", {
    method: "POST",
    body: { likes: [parasite], passes: [], watchlist: [], region: "US" },
  });
  assert.equal(recommend.status, 200);
  assert.equal(recommend.headers.get("cache-control"), "no-store");
  const payload = await recommend.json();
  assert.equal(payload.taste.loves, 1);
  assert.ok(payload.rows.length > 0, "a one-film taste produces rows");
  assert.ok(
    payload.rows.every((row) => row.picks.length >= 2),
    "every recommendation row has at least two picks",
  );
  assert.ok(
    payload.rows.filter((row) => row.picks.every((pick) => pick.match === 0)).length <= 2,
    "editorial fallback is capped at two rows",
  );

  const detail = await api(`/api/film/${parasite.id}`);
  assert.equal(detail.status, 200);
  const detailBody = await detail.json();
  assert.equal(detailBody.film.id, parasite.id);
  assert.equal(typeof detailBody.inCatalogue, "boolean");

  const missing = await api("/api/nope");
  assert.equal(missing.status, 404);
});

test("search folds punctuation and marks catalogue films", async () => {
  const query = encodeURIComponent("wicked for good");
  const response = await api(`/api/search?q=${query}`);
  assert.equal(response.status, 200);
  const body = await response.json();
  const hit = body.results.find((result) => result.title === "Wicked: For Good");
  assert.ok(hit, "a punctuation-free query finds the catalogue film");
  assert.equal(hit.id, film("Wicked: For Good").id);
  assert.equal(hit.inCatalogue, true);

  const punctuation = await api(`/api/search?q=${encodeURIComponent("!!!")}`);
  assert.deepEqual((await punctuation.json()).results, []);
});

test("Worker invocation logs are disabled", async () => {
  const config = await readFile(new URL("../worker/wrangler.jsonc", import.meta.url), "utf8");
  assert.match(
    config,
    /"invocation_logs"\s*:\s*false/,
    "invocation logs cannot retain request headers or client addresses",
  );
});

test("image proxy rejects anything outside the TMDB artwork path", async () => {
  const badPaths = [
    "/api/img",
    "/api/img/",
    "/api/img/w342/not-an-image.txt",
    "/api/img/w999/foo.jpg",
    "/api/img/w342/foo.svg",
    "/api/img/w342/..%2Fsecret.jpg",
    "/api/img/w342/%2e%2e%2fsecret.jpg",
  ];
  for (const path of badPaths) {
    const response = await api(path);
    assert.equal(response.status, 404, path);
  }

  const posted = await api("/api/img/w342/foo.jpg", { method: "POST" });
  assert.equal(posted.status, 405);
});

test("Worker logs never contain account emails or client addresses", async () => {
  const stamp = Date.now();
  const email = `api-log-${stamp}@example.com`;
  const password = "matinee-api-password";
  const ip = clientIp();

  const signup = await api("/api/auth/signup", {
    method: "POST",
    body: { email, password },
    headers: { "cf-connecting-ip": ip },
  });
  assert.equal(signup.status, 200);

  const logs = server.logs();
  assert.ok(!logs.includes(email), "account emails are not written to Worker logs");
  assert.ok(!logs.includes(ip), "client addresses are not written to Worker logs");
});

test("auth responses are generic and account deletion removes access", async () => {
  const stamp = Date.now();
  const email = `api-auth-${stamp}@example.com`;
  const password = "matinee-api-password";
  const ip = clientIp();
  const parasite = film("Parasite");

  const badEmail = await api("/api/auth/signup", {
    method: "POST",
    body: { email: "not-an-email", password },
    headers: { "cf-connecting-ip": ip },
  });
  assert.equal(badEmail.status, 400);

  const shortPassword = await api("/api/auth/signup", {
    method: "POST",
    body: { email: `short-${stamp}@example.com`, password: "short" },
    headers: { "cf-connecting-ip": ip },
  });
  assert.equal(shortPassword.status, 400);

  const signup = await api("/api/auth/signup", {
    method: "POST",
    body: { email, password },
    headers: { "cf-connecting-ip": ip },
  });
  assert.equal(signup.status, 200);
  const cookie = sessionCookie(signup);
  assert.match(signup.headers.get("set-cookie") ?? "", /HttpOnly/);
  assert.match(signup.headers.get("set-cookie") ?? "", /SameSite=Lax/);
  const signupBody = await signup.json();
  assert.equal(signupBody.user.email, email);

  const duplicate = await api("/api/auth/signup", {
    method: "POST",
    body: { email, password },
    headers: { "cf-connecting-ip": ip },
  });
  assert.equal(duplicate.status, 400);
  const duplicateBody = await duplicate.json();
  assert.equal(duplicateBody.error, "We couldn't create an account with those details.");
  assert.doesNotMatch(duplicateBody.error, /exists|already/i);

  const unknown = await api("/api/auth/login", {
    method: "POST",
    body: { email: `missing-${stamp}@example.com`, password },
    headers: { "cf-connecting-ip": ip },
  });
  assert.equal(unknown.status, 401);
  assert.equal((await unknown.json()).error, "Email or password is incorrect.");

  const wrong = await api("/api/auth/login", {
    method: "POST",
    body: { email, password: "not-the-password" },
    headers: { "cf-connecting-ip": ip },
  });
  assert.equal(wrong.status, 401);
  assert.equal((await wrong.json()).error, "Email or password is incorrect.");

  const me = await api("/api/auth/me", { headers: { cookie, "cf-connecting-ip": ip } });
  const meBody = await me.json();
  assert.equal(meBody.user.email, email);

  const rated = await api(`/api/ratings/${parasite.id}`, {
    method: "PUT",
    body: { value: 1, film: parasite },
    headers: { cookie, "cf-connecting-ip": ip },
  });
  assert.equal(rated.status, 200);

  const ratedMe = await api("/api/auth/me", { headers: { cookie, "cf-connecting-ip": ip } });
  const ratedBody = await ratedMe.json();
  assert.ok(
    ratedBody.ratings.some((entry) => entry.film.id === parasite.id && entry.value === 1),
    "the signed-in state includes the stored rating",
  );

  const wrongDelete = await api("/api/account", {
    method: "DELETE",
    body: { password: "not-the-password" },
    headers: { cookie, "cf-connecting-ip": ip },
  });
  assert.equal(wrongDelete.status, 401);
  assert.equal((await wrongDelete.json()).error, "Email or password is incorrect.");

  const deleted = await api("/api/account", {
    method: "DELETE",
    body: { password },
    headers: { cookie, "cf-connecting-ip": ip },
  });
  assert.equal(deleted.status, 200);
  assert.match(deleted.headers.get("set-cookie") ?? "", /Max-Age=0/);

  const afterDelete = await api("/api/auth/me", {
    headers: { cookie, "cf-connecting-ip": ip },
  });
  assert.equal((await afterDelete.json()).user, null);

  const relogin = await api("/api/auth/login", {
    method: "POST",
    body: { email, password },
    headers: { "cf-connecting-ip": ip },
  });
  assert.equal(relogin.status, 401);
});

test("accounts cannot read each other's taste", async () => {
  const stamp = Date.now();
  const password = "matinee-isolation-password";
  const ip = clientIp();
  const parasite = film("Parasite");
  const memories = film("Memories of Murder");

  const accountA = await api("/api/auth/signup", {
    method: "POST",
    body: { email: `isolation-a-${stamp}@example.com`, password },
    headers: { "cf-connecting-ip": ip },
  });
  const accountB = await api("/api/auth/signup", {
    method: "POST",
    body: { email: `isolation-b-${stamp}@example.com`, password },
    headers: { "cf-connecting-ip": ip },
  });
  assert.equal(accountA.status, 200);
  assert.equal(accountB.status, 200);
  const cookieA = sessionCookie(accountA);
  const cookieB = sessionCookie(accountB);

  await api(`/api/ratings/${parasite.id}`, {
    method: "PUT",
    body: { value: 1, film: parasite },
    headers: { cookie: cookieA, "cf-connecting-ip": ip },
  });
  await api(`/api/ratings/${memories.id}`, {
    method: "PUT",
    body: { value: -1, film: memories },
    headers: { cookie: cookieB, "cf-connecting-ip": ip },
  });

  const stateA = await (await api("/api/auth/me", { headers: { cookie: cookieA } })).json();
  const stateB = await (await api("/api/auth/me", { headers: { cookie: cookieB } })).json();
  assert.deepEqual(stateA.ratings.map((entry) => entry.film.id), [parasite.id]);
  assert.deepEqual(stateB.ratings.map((entry) => entry.film.id), [memories.id]);
});

test("login attempts are rate limited per client address", async () => {
  const ip = `203.0.113.${1 + Math.floor(Math.random() * 250)}`;
  const statuses = [];

  for (let index = 0; index < 31; index += 1) {
    const response = await api("/api/auth/login", {
      method: "POST",
      body: {},
      headers: { "cf-connecting-ip": ip },
    });
    statuses.push(response.status);
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("retry-after"));
      assert.ok(Number.isFinite(retryAfter) && retryAfter > 0, "429 includes Retry-After");
    }
  }

  assert.equal(statuses[29], 401, "attempts under the limit are evaluated normally");
  assert.equal(statuses[30], 429, "the attempt over the limit is rejected");

  const otherIp = await api("/api/auth/login", {
    method: "POST",
    body: {},
    headers: { "cf-connecting-ip": clientIp() },
  });
  assert.equal(otherIp.status, 401, "one client's limit does not block another address");
});
