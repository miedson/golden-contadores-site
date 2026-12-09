import assert from "node:assert/strict";
import test from "node:test";
import type { getPrismaClient } from "@/src/database/prisma";
import { getFreshGoogleReviewsSnapshot } from "./google-reviews";

const now = new Date("2026-12-07T12:00:00.000Z");

function fakeClient(snapshot: unknown) {
  return {
    googleReviewsSnapshot: {
      findUnique: async () => snapshot
    }
  } as unknown as ReturnType<typeof getPrismaClient>;
}

function row(input: {
  snapshot?: unknown;
  expiresAt?: Date;
  fetchedAt?: Date;
} = {}) {
  return {
    establishmentKey: "golden-contadores",
    snapshot: input.snapshot ?? {
      rating: 4.7,
      userRatingsTotal: 19,
      reviews: [{
        authorName: " Ana ",
        profilePhotoUrl: "https://lh3.googleusercontent.com/a/example",
        rating: 5,
        relativePublishTimeDescription: "há 2 dias",
        text: "  conteúdo original  "
      }]
    },
    fetchedAt: input.fetchedAt ?? new Date("2026-12-06T12:00:00.000Z"),
    expiresAt: input.expiresAt ?? new Date("2027-01-04T12:00:00.000Z"),
    formatVersion: 1
  };
}

test("website reads the sanitized, valid PostgreSQL cache and preserves review content", async () => {
  const snapshot = await getFreshGoogleReviewsSnapshot({ client: fakeClient(row()), now });
  assert.deepEqual(snapshot, {
    rating: 4.7,
    userRatingsTotal: 19,
    reviews: [{
      id: "google-review-0",
      authorName: " Ana ",
      profilePhotoUrl: "https://lh3.googleusercontent.com/a/example",
      rating: 5,
      relativePublishTimeDescription: "há 2 dias",
      text: "  conteúdo original  "
    }]
  });
});

test("website rejects expired, future-dated, malformed, and unsupported cache rows", async () => {
  assert.equal(await getFreshGoogleReviewsSnapshot({ client: fakeClient(row({ expiresAt: now })), now }), null);
  assert.equal(await getFreshGoogleReviewsSnapshot({
    client: fakeClient(row({ fetchedAt: new Date(now.getTime() + 6 * 60_000) })),
    now
  }), null);
  assert.equal(await getFreshGoogleReviewsSnapshot({
    client: fakeClient(row({ snapshot: { reviews: "invalid" } })),
    now
  }), null);
  assert.equal(await getFreshGoogleReviewsSnapshot({ client: fakeClient({ ...row(), formatVersion: 2 }), now }), null);
});

test("website rejects a snapshot older than its configured 29-day lifetime even if expiry is in the future", async () => {
  const snapshot = row({
    fetchedAt: new Date(now.getTime() - 29 * 24 * 60 * 60 * 1_000),
    expiresAt: new Date(now.getTime() + 60_000)
  });
  assert.equal(await getFreshGoogleReviewsSnapshot({ client: fakeClient(snapshot), now }), null);
});

test("website omits unsafe photo URLs and fails quietly when PostgreSQL is unavailable", async () => {
  const unsafe = row({ snapshot: {
    rating: null,
    userRatingsTotal: 0,
    reviews: [{
      authorName: "Author",
      profilePhotoUrl: "https://googleusercontent.com.evil.example/photo",
      rating: null,
      relativePublishTimeDescription: "",
      text: ""
    }]
  } });
  const result = await getFreshGoogleReviewsSnapshot({ client: fakeClient(unsafe), now });
  assert.equal(result?.reviews[0]?.profilePhotoUrl, undefined);
  assert.deepEqual(result?.reviews[0], {
    id: "google-review-0",
    authorName: "Author",
    rating: null,
    relativePublishTimeDescription: "",
    text: ""
  });

  const unavailable = {
    googleReviewsSnapshot: { findUnique: async () => { throw new Error("synthetic database error"); } }
  } as unknown as ReturnType<typeof getPrismaClient>;
  assert.equal(await getFreshGoogleReviewsSnapshot({ client: unavailable, now }), null);
});
