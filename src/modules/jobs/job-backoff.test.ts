import assert from "node:assert/strict";
import { test } from "node:test";
import { retryDelayMs } from "./job-backoff";

test("retry delay doubles by attempt and stays inside the jitter window", () => {
  assert.equal(retryDelayMs(1, 15_000, 900_000, () => 0), 7_500);
  assert.equal(retryDelayMs(1, 15_000, 900_000, () => 1), 15_000);
  assert.equal(retryDelayMs(2, 15_000, 900_000, () => 0), 15_000);
  assert.equal(retryDelayMs(2, 15_000, 900_000, () => 1), 30_000);
  assert.equal(retryDelayMs(99, 15_000, 900_000, () => 1), 900_000);
});

test("invalid random values are clamped and maximum delay never grows past its cap", () => {
  assert.equal(retryDelayMs(3, 500, 500, () => -2), 250);
  assert.equal(retryDelayMs(3, 500, 500, () => 3), 500);
});
