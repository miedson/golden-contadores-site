import assert from "node:assert/strict";
import test from "node:test";
import {
  contactRateLimitSubjectHash,
  isAllowedContactOrigin,
  trustedCloudflareClientAddress
} from "./contact-security";

function requestWith(headers: Record<string, string>) {
  return new Request("https://golden.example/api/contact", { method: "POST", headers });
}

test("requires an exact configured Origin and rejects cross-site fetch metadata", () => {
  const allowed = ["https://golden.example"];
  assert.equal(isAllowedContactOrigin(requestWith({ origin: "https://golden.example", "sec-fetch-site": "same-origin" }), allowed), true);
  assert.equal(isAllowedContactOrigin(requestWith({ origin: "https://golden.example", "sec-fetch-site": "same-site" }), allowed), true);
  assert.equal(isAllowedContactOrigin(requestWith({ origin: "https://golden.example", "sec-fetch-site": "cross-site" }), allowed), false);
  assert.equal(isAllowedContactOrigin(requestWith({ origin: "https://evil.example" }), allowed), false);
  assert.equal(isAllowedContactOrigin(requestWith({ referer: "https://golden.example/" }), allowed), false);
  assert.equal(isAllowedContactOrigin(requestWith({ origin: "https://golden.example/path" }), allowed), false);
});

test("uses only the Cloudflare-provided client address and rejects ambiguous values", () => {
  assert.equal(trustedCloudflareClientAddress(new Headers({ "cf-connecting-ip": "198.51.100.7" })), "198.51.100.7");
  assert.equal(trustedCloudflareClientAddress(new Headers({ "x-forwarded-for": "198.51.100.7", "x-real-ip": "198.51.100.8" })), null);
  assert.equal(trustedCloudflareClientAddress(new Headers({ "cf-connecting-ip": "198.51.100.7, 198.51.100.8" })), null);
  assert.equal(trustedCloudflareClientAddress(new Headers({ "cf-connecting-ip": "not-an-address" })), null);
});

test("hashes a canonical IPv4 or IPv6 network prefix with a purpose-specific HMAC", () => {
  const secret = "synthetic-secret-for-rate-limiting-tests-only";
  const ipv4 = contactRateLimitSubjectHash("198.51.100.7", secret);
  assert.match(ipv4, /^[0-9a-f]{64}$/);
  assert.notEqual(ipv4, "198.51.100.7");
  assert.notEqual(ipv4, contactRateLimitSubjectHash("198.51.100.8", secret));
  assert.notEqual(ipv4, contactRateLimitSubjectHash("198.51.100.7", secret + "-rotated"));

  const firstIpv6 = contactRateLimitSubjectHash("2001:db8::1", secret);
  const samePrefix = contactRateLimitSubjectHash("2001:0db8:0:0:0000:0000:0000:abcd", secret);
  const otherPrefix = contactRateLimitSubjectHash("2001:db8:1::1", secret);
  assert.equal(firstIpv6, samePrefix);
  assert.notEqual(firstIpv6, otherPrefix);
});
