import assert from "node:assert/strict";
import test from "node:test";
import { capacityAvailableAt, effectiveLimit, jitteredRunAt, nextProviderTime } from "./quota-manager";

const hour = 60 * 60 * 1000;

test("free tier margin reduces local caps without going above the configured cap", () => {
  assert.equal(effectiveLimit(300, 10), 270);
  assert.equal(effectiveLimit(100, 10), 90);
  assert.equal(effectiveLimit(3000, 10), 2700);
  assert.equal(effectiveLimit(4, 50), 2);
});

test("rolling availability frees enough oldest reservations, including multi-recipient sends", () => {
  const now = new Date("2026-12-07T12:00:00.000Z");
  const rows = [
    { createdAt: new Date(now.getTime() - 23 * hour), recipientUnits: 2, status: "CONSUMED" },
    { createdAt: new Date(now.getTime() - 4 * hour), recipientUnits: 1, status: "CONSUMED" }
  ];
  assert.equal(capacityAvailableAt(rows, 1, 3, 24 * hour, now)?.toISOString(), "2026-12-07T13:00:00.000Z");
  assert.equal(capacityAvailableAt(rows, 3, 3, 24 * hour, now)?.toISOString(), "2026-12-08T08:00:00.000Z");
  assert.equal(capacityAvailableAt(rows, 3, 3, 30 * 24 * hour, now)?.toISOString(), "2027-01-06T08:00:00.000Z");
});

test("renewal calculation stays conservative across daily and monthly limits", () => {
  const now = new Date("2026-12-07T12:00:00.000Z");
  const fixed = jitteredRunAt(new Date(now.getTime() + hour), () => 0.5);
  assert.equal(fixed.toISOString(), "2026-12-07T13:00:30.000Z");
  const next = nextProviderTime([
    { nextAvailableAt: new Date(now.getTime() + 2 * hour) },
    { nextAvailableAt: new Date(now.getTime() + 5 * hour) }
  ], now, () => 0);
  assert.equal(next.toISOString(), "2026-12-07T14:00:00.000Z");
});
