import assert from "node:assert/strict";
import test from "node:test";
import { getContactAllowedOrigins, getSiteConfiguration } from "./site";

test("indexing is restricted to the official HTTPS host in production builds", () => {
  assert.deepEqual(getSiteConfiguration({
    NODE_ENV: "production",
    SITE_URL: "https://www.goldencontadores.com.br"
  }), {
    url: "https://goldencontadores.com.br",
    origin: "https://goldencontadores.com.br",
    indexable: true
  });
  assert.equal(getSiteConfiguration({
    NODE_ENV: "production",
    SITE_URL: "https://staging.golden.example"
  }).indexable, false);
  assert.equal(getSiteConfiguration({
    NODE_ENV: "development",
    SITE_URL: "https://goldencontadores.com.br"
  }).indexable, false);
  assert.equal(getSiteConfiguration({
    NODE_ENV: "production",
    SITE_URL: "https://goldencontadores.com.br.evil.example"
  }).indexable, false);
  assert.equal(getSiteConfiguration({
    NODE_ENV: "production",
    SITE_URL: "https://goldencontadores.com.br:8443"
  }).indexable, false);
  assert.deepEqual(getSiteConfiguration({
    NODE_ENV: "production",
    SITE_URL: "https://goldencontadores.com.br/path"
  }), {
    url: "http://localhost:3000",
    origin: "http://localhost:3000",
    indexable: false
  });
  assert.equal(getSiteConfiguration({ NODE_ENV: "production", SITE_URL: "not a URL" }).indexable, false);
  assert.equal(getSiteConfiguration({ NODE_ENV: "production" }).indexable, false);
});

test("contact origins come only from canonical configuration and the known production alias", () => {
  assert.deepEqual(getContactAllowedOrigins("https://goldencontadores.com.br", "production"), [
    "https://goldencontadores.com.br",
    "https://www.goldencontadores.com.br"
  ]);
  assert.deepEqual(getContactAllowedOrigins("https://staging.golden.example", "production"), [
    "https://staging.golden.example"
  ]);
  assert.deepEqual(getContactAllowedOrigins("http://localhost:3006", "development"), [
    "http://localhost:3006"
  ]);
  assert.deepEqual(getContactAllowedOrigins("http://localhost:3006", "production"), []);
});
