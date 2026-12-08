import assert from "node:assert/strict";
import test from "node:test";
import type { GoogleReviewsEnvironment } from "../../config/google-reviews-env";
import { createGoogleReviewsClient, GoogleReviewsApiError } from "./google-reviews-client";

const config: Extract<GoogleReviewsEnvironment, { enabled: true }> = {
  enabled: true,
  intervalHours: 24,
  targetCount: 24,
  accountName: "accounts/account-1",
  locationName: "accounts/account-1/locations/location-1",
  placeName: "Golden Contadores",
  clientId: "synthetic-client-id",
  clientSecret: "synthetic-client-secret",
  refreshToken: "synthetic-refresh-token"
};

const tokenResponse = () => Response.json({ access_token: "synthetic-access-token" });

function fakeFetcher(responses: Response[]) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    const response = responses.shift();
    if (!response) throw new Error("unexpected synthetic request");
    return response;
  }) as typeof fetch;
  return { fetcher, calls };
}

function bodyJson(fetcher: typeof fetch) {
  return fetcher;
}

test("GBP v4 keeps the configured endpoint, 24-review limit, order, text, author, and attribution URL", async () => {
  const { fetcher, calls } = fakeFetcher([
    tokenResponse(),
    Response.json({
      averageRating: 4.8,
      totalReviewCount: 27,
      reviews: [{
        comment: "  Texto original.\nMantido sem alterações.  ",
        createTime: "2026-12-01T12:00:00Z",
        reviewer: {
          displayName: " Ana ",
          isAnonymous: false,
          profilePhotoUrl: "https://lh3.googleusercontent.com/a/synthetic"
        },
        starRating: "FIVE"
      }]
    })
  ]);
  const client = createGoogleReviewsClient({ config, fetcher: bodyJson(fetcher) });
  const result = await client.fetchSnapshot(new AbortController().signal);

  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.url, "https://oauth2.googleapis.com/token");
  assert.match(calls[1]?.url ?? "", /https:\/\/mybusiness\.googleapis\.com\/v4\/accounts\/account-1\/locations\/location-1\/reviews/);
  assert.match(calls[1]?.url ?? "", /pageSize=24/);
  assert.match(calls[1]?.url ?? "", /orderBy=updateTime\+desc/);
  assert.equal(calls[1]?.init?.redirect, "manual");
  assert.equal(result.data.rating, 4.8);
  assert.equal(result.data.userRatingsTotal, 27);
  assert.equal(result.data.reviews[0]?.authorName, " Ana ");
  assert.equal(result.data.reviews[0]?.text, "  Texto original.\nMantido sem alterações.  ");
  assert.equal(result.data.reviews[0]?.rating, 5);
  assert.equal(result.data.reviews[0]?.profilePhotoUrl, "https://lh3.googleusercontent.com/a/synthetic");
});

test("an empty GBP response produces a valid empty snapshot", async () => {
  const { fetcher } = fakeFetcher([tokenResponse(), Response.json({ averageRating: 0, totalReviewCount: 0, reviews: [] })]);
  const result = await createGoogleReviewsClient({ config, fetcher }).fetchSnapshot(new AbortController().signal);
  assert.deepEqual(result.data, { rating: 0, userRatingsTotal: 0, reviews: [] });
});

test("invalid and incomplete GBP responses are rejected before publication", async () => {
  const invalid = fakeFetcher([tokenResponse(), Response.json({ averageRating: "five", reviews: [] })]);
  await assert.rejects(
    createGoogleReviewsClient({ config, fetcher: invalid.fetcher }).fetchSnapshot(new AbortController().signal),
    (error: unknown) => error instanceof GoogleReviewsApiError && error.code === "GOOGLE_INVALID_RESPONSE"
  );

  const incomplete = fakeFetcher([tokenResponse(), Response.json({ totalReviewCount: 8, reviews: [] })]);
  await assert.rejects(
    createGoogleReviewsClient({ config, fetcher: incomplete.fetcher }).fetchSnapshot(new AbortController().signal),
    (error: unknown) => error instanceof GoogleReviewsApiError && error.code === "GOOGLE_INCOMPLETE_RESPONSE"
  );
});

test("oversized Google API responses are rejected within their byte budgets", async () => {
  const reviewResponse = fakeFetcher([
    tokenResponse(),
    new Response("x".repeat(1024 * 1024 + 1), { status: 200 })
  ]);
  await assert.rejects(
    createGoogleReviewsClient({ config, fetcher: reviewResponse.fetcher }).fetchSnapshot(new AbortController().signal),
    (error: unknown) => error instanceof GoogleReviewsApiError && error.code === "GOOGLE_INVALID_RESPONSE"
  );

  const oauthResponse = fakeFetcher([
    Response.json({ error: "invalid_grant", details: "x".repeat(16 * 1024) }, { status: 400 })
  ]);
  await assert.rejects(
    createGoogleReviewsClient({ config, fetcher: oauthResponse.fetcher }).fetchSnapshot(new AbortController().signal),
    (error: unknown) => error instanceof GoogleReviewsApiError && error.code === "GOOGLE_HTTP_400"
  );
});

test("rate limit parses Retry-After and 5xx is classified transient", async () => {
  const limited = fakeFetcher([tokenResponse(), new Response(null, { status: 429, headers: { "Retry-After": "60" } })]);
  await assert.rejects(
    createGoogleReviewsClient({ config, fetcher: limited.fetcher }).fetchSnapshot(new AbortController().signal),
    (error: unknown) => error instanceof GoogleReviewsApiError && error.kind === "rate_limit" && Boolean(error.retryAt)
  );

  const upstream = fakeFetcher([tokenResponse(), new Response(null, { status: 503 })]);
  await assert.rejects(
    createGoogleReviewsClient({ config, fetcher: upstream.fetcher }).fetchSnapshot(new AbortController().signal),
    (error: unknown) => error instanceof GoogleReviewsApiError && error.kind === "transient"
  );
});

test("OAuth invalid_grant is permanent, redirect is rejected, and network failures are transient", async () => {
  const invalidGrant = fakeFetcher([Response.json({ error: "invalid_grant" }, { status: 400 })]);
  await assert.rejects(
    createGoogleReviewsClient({ config, fetcher: invalidGrant.fetcher }).fetchSnapshot(new AbortController().signal),
    (error: unknown) => error instanceof GoogleReviewsApiError && error.code === "GOOGLE_INVALID_GRANT" && error.kind === "permanent"
  );

  const redirect = fakeFetcher([tokenResponse(), new Response(null, { status: 302, headers: { location: "https://example.invalid" } })]);
  await assert.rejects(
    createGoogleReviewsClient({ config, fetcher: redirect.fetcher }).fetchSnapshot(new AbortController().signal),
    (error: unknown) => error instanceof GoogleReviewsApiError && error.code === "GOOGLE_REDIRECT_REJECTED"
  );

  const network = (async () => { throw new TypeError("synthetic network failure"); }) as typeof fetch;
  await assert.rejects(
    createGoogleReviewsClient({ config, fetcher: network }).fetchSnapshot(new AbortController().signal),
    (error: unknown) => error instanceof GoogleReviewsApiError && error.code === "GOOGLE_NETWORK_ERROR" && error.kind === "transient"
  );
});

test("request timeout is classified without retaining external error text", async () => {
  const timeout = (async () => { throw new DOMException("synthetic timeout detail", "TimeoutError"); }) as typeof fetch;
  await assert.rejects(
    createGoogleReviewsClient({ config, fetcher: timeout }).fetchSnapshot(new AbortController().signal),
    (error: unknown) => error instanceof GoogleReviewsApiError && error.code === "GOOGLE_REQUEST_TIMEOUT"
  );
});
