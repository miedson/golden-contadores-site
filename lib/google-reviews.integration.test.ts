import "dotenv/config";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { requireLocalTestDatabaseUrl } from "../src/config/test-database-env";
import { GET } from "../app/api/reviews/route";

const adminUrl = requireLocalTestDatabaseUrl("TEST_DATABASE_ADMIN_URL");
requireLocalTestDatabaseUrl("DATABASE_URL");

const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl, max: 2 }) });
const establishmentKey = "golden-contadores";

async function clearSnapshot() {
  await admin.googleReviewsSnapshot.deleteMany({ where: { establishmentKey } });
}

after(async () => {
  await clearSnapshot();
  await admin.$disconnect();
});

test("GET /api/reviews preserves its public contract and private no-store headers", async () => {
  await clearSnapshot();
  const fetchedAt = new Date();
  await admin.googleReviewsSnapshot.create({
    data: {
      establishmentKey,
      snapshot: {
        rating: 4.7,
        userRatingsTotal: 23,
        reviews: [{
          authorName: "Synthetic Reviewer",
          rating: 5,
          relativePublishTimeDescription: "há 2 dias",
          text: " Synthetic original review content "
        }]
      },
      fetchedAt,
      expiresAt: new Date(fetchedAt.getTime() + 24 * 60 * 60 * 1_000),
      formatVersion: 1
    }
  });

  const response = await GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store, max-age=0");
  assert.deepEqual(await response.json(), {
    rating: 4.7,
    userRatingsTotal: 23,
    reviews: [{
      id: "google-review-0",
      authorName: "Synthetic Reviewer",
      rating: 5,
      relativePublishTimeDescription: "há 2 dias",
      text: " Synthetic original review content "
    }]
  });
});

test("GET /api/reviews returns the existing empty state for missing and expired snapshots", async () => {
  await clearSnapshot();
  assert.equal(await (await GET()).json(), null);

  const fetchedAt = new Date(Date.now() - 31 * 24 * 60 * 60 * 1_000);
  await admin.googleReviewsSnapshot.create({
    data: {
      establishmentKey,
      snapshot: { rating: null, userRatingsTotal: 0, reviews: [] },
      fetchedAt,
      expiresAt: new Date(fetchedAt.getTime() + 29 * 24 * 60 * 60 * 1_000),
      formatVersion: 1
    }
  });
  assert.equal(await (await GET()).json(), null);
});
