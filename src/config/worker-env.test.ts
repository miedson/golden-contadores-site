import assert from "node:assert/strict";
import { test } from "node:test";
import { readWorkerEnvironment } from "./worker-env";

const validEnvironment = {
  WORKER_DATABASE_URL: "postgresql://website_worker:local-only@127.0.0.1:55439/golden_website_local"
};
const stagingEnvironment = {
  WORKER_DATABASE_URL: "postgresql://website_worker_staging:local-only@127.0.0.1:55439/golden_website_staging"
};

test("worker settings use safe internal defaults and ignore external tuning variables", () => {
  const config = readWorkerEnvironment({
    ...validEnvironment,
    DATABASE_URL: "must-not-be-read",
    MIGRATION_DATABASE_URL: "must-not-be-read",
    WORKER_CONCURRENCY: "16",
    WORKER_POLL_INTERVAL_MS: "100"
  });

  assert.equal(config.WORKER_CONCURRENCY, 3);
  assert.equal(config.WORKER_POLL_INTERVAL_MS, 30_000);
  assert.equal(config.WORKER_LEASE_DURATION_MS, 120_000);
  assert.equal(config.WORKER_LEASE_RENEW_INTERVAL_MS, 30_000);
  assert.equal(config.WORKER_MAX_ATTEMPTS, 5);
  assert.equal(config.WORKER_RETRY_BASE_DELAY_MS, 15_000);
  assert.equal(config.WORKER_RETRY_MAX_DELAY_MS, 900_000);
  assert.equal(config.WORKER_SHUTDOWN_TIMEOUT_MS, 30_000);
  assert.equal("DATABASE_URL" in config, false);
});

test("worker accepts explicit synthetic settings for isolated tests", () => {
  const config = readWorkerEnvironment(validEnvironment, {
    WORKER_CONCURRENCY: 2,
    WORKER_POLL_INTERVAL_MS: 200,
    WORKER_LEASE_DURATION_MS: 1200,
    WORKER_LEASE_RENEW_INTERVAL_MS: 200,
    WORKER_RETRY_BASE_DELAY_MS: 100,
    WORKER_RETRY_MAX_DELAY_MS: 500,
    WORKER_SHUTDOWN_TIMEOUT_MS: 1000
  });

  assert.equal(config.WORKER_CONCURRENCY, 2);
  assert.equal(config.WORKER_POLL_INTERVAL_MS, 200);
  assert.equal(config.WORKER_LEASE_DURATION_MS, 1200);
  assert.equal(config.WORKER_LEASE_RENEW_INTERVAL_MS, 200);
});

test("worker accepts only the matching staging role and staging database", () => {
  assert.equal(readWorkerEnvironment(stagingEnvironment).WORKER_DATABASE_URL, stagingEnvironment.WORKER_DATABASE_URL);
  assert.throws(() => readWorkerEnvironment({
    WORKER_DATABASE_URL: "postgresql://website_worker_staging:local-only@127.0.0.1:55439/golden_website"
  }), /WORKER_DATABASE_URL/);
  assert.throws(() => readWorkerEnvironment({
    WORKER_DATABASE_URL: "postgresql://website_worker:local-only@db.internal:5432/golden_fiscal"
  }), /WORKER_DATABASE_URL/);
});

test("worker rejects wrong roles, unsafe capacity, invalid lease ratios and backoff", () => {
  assert.throws(
    () => readWorkerEnvironment({ WORKER_DATABASE_URL: "postgresql://website_web:local@127.0.0.1/db" }),
    /WORKER_DATABASE_URL/
  );
  assert.throws(() => readWorkerEnvironment(validEnvironment, {
    WORKER_CONCURRENCY: 17
  }), /WORKER_CONCURRENCY/);
  assert.throws(() => readWorkerEnvironment(validEnvironment, {
    WORKER_LEASE_DURATION_MS: 3000,
    WORKER_LEASE_RENEW_INTERVAL_MS: 1100
  }), /WORKER_LEASE_RENEW_INTERVAL_MS/);
  assert.throws(() => readWorkerEnvironment(validEnvironment, {
    WORKER_RETRY_BASE_DELAY_MS: 5000,
    WORKER_RETRY_MAX_DELAY_MS: 4999
  }), /WORKER_RETRY_MAX_DELAY_MS/);
});
