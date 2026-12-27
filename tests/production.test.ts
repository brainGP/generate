import assert from "node:assert/strict";
import { test } from "node:test";
import { configProblems } from "../lib/config";
import { isLive, siteUrl } from "../lib/site";

test("the site address prefers SITE_URL, then the production domain, then the preview's own address", () => {
  assert.equal(siteUrl({ SITE_URL: "https://contour.example" }).origin, "https://contour.example");
  assert.equal(siteUrl({ SITE_URL: " not a url ", VERCEL_URL: "x.vercel.app" }).origin, "https://x.vercel.app");
  assert.equal(siteUrl({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "contour.example", VERCEL_URL: "x.vercel.app" }).origin, "https://contour.example");
  assert.equal(siteUrl({ VERCEL_ENV: "preview", VERCEL_PROJECT_PRODUCTION_URL: "contour.example", VERCEL_URL: "x.vercel.app" }).origin, "https://x.vercel.app");
  assert.equal(siteUrl({}).origin, "http://localhost:3000");
});

test("only the live site is open to search engines", () => {
  assert.equal(isLive({ VERCEL: "1", VERCEL_ENV: "production" }), true);
  assert.equal(isLive({ VERCEL: "1", VERCEL_ENV: "preview", NODE_ENV: "production" }), false);
  assert.equal(isLive({ NODE_ENV: "production" }), true);
  assert.equal(isLive({ NODE_ENV: "development" }), false);
});

test("a complete production setup has no warnings", () => {
  assert.deepEqual(configProblems({ VERCEL: "1", VERCEL_ENV: "production", MONGODB_URI: "mongodb+srv://u:p@c.example/contour", ADMIN_KEY: "a".repeat(32), RATE_SALT: "s".repeat(32), SITE_URL: "https://contour.example" }), []);
  assert.deepEqual(configProblems({}), [], "local work needs nothing");
});

test("missing or weak production settings are named", () => {
  const said = configProblems({ VERCEL: "1", VERCEL_ENV: "production", DATABASE_URL: "postgres://x", ADMIN_KEY: "short", KEEP_DAYS: "ninety", SITE_URL: "http://contour.example" }).join("\n");
  for (const name of ["DATABASE_URL", "ADMIN_KEY", "KEEP_DAYS", "SITE_URL"]) assert.match(said, new RegExp(name));
  assert.match(configProblems({ VERCEL: "1" }).join("\n"), /No database/);
  assert.match(configProblems({ VERCEL: "1", MONGODB_URI: "mongodb://h/db", ADMIN_KEY: "k".repeat(20) }).join("\n"), /RATE_SALT/);
  assert.deepEqual(configProblems({ VERCEL: "1", MONGODB_URI: "mongodb://h/db", REVIEWERS: `Anna:${"k".repeat(20)}`, RATE_SALT: "x".repeat(20) }), [], "a reviewer list is enough without ADMIN_KEY");
});
