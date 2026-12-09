import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "../generated/prisma/client";
import { readEmailEnvironment } from "../config/email-env";
import { readGoogleReviewsEnvironment } from "../config/google-reviews-env";
import { readWorkerEnvironment } from "../config/worker-env";
import { createWorkerJobRegistry } from "./job-registry";

test("worker stays operational when email and Google integrations are disabled", () => {
  const environment = {
    WORKER_DATABASE_URL: "postgresql://website_worker:local-only@127.0.0.1:55439/golden_website_local",
    EMAIL_NOTIFICATIONS_ENABLED: "false",
    GOOGLE_REVIEWS_SYNC_ENABLED: "false"
  };

  assert.doesNotThrow(() => readWorkerEnvironment(environment));
  const email = readEmailEnvironment(environment);
  const google = readGoogleReviewsEnvironment(environment);
  assert.equal(email.enabled, false);
  assert.equal(google.enabled, false);

  const registry = createWorkerJobRegistry({} as PrismaClient, email, google);
  assert.equal(registry.CONTACT_NOTIFICATION.enabled, true);
  assert.equal(typeof registry.CONTACT_NOTIFICATION.handler, "function");
  assert.equal(registry.GOOGLE_REVIEWS_SYNC.enabled, false);
  assert.equal(registry.GOOGLE_REVIEWS_SYNC.handler, null);
});
