<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Approved architecture direction

- Keep Next.js App Router and React. Do not replace the framework as a simplification shortcut.
- Use a modular monolith for the website and a separate Node.js worker. Keep business rules and future database access independent of Next.js request and response types.
- Use Server Components by default. Add Client Components only for browser interaction, state, animation, or browser APIs that need them.
- Prefer native HTML, CSS, SVG, browser APIs, and local assets. Do not add dependencies without a demonstrated need; do not add animation or component frameworks for isolated features.
- PostgreSQL is the approved persistence and durable queue infrastructure. Prisma owns schema and migrations; Zod owns input validation. The worker uses persistent PostgreSQL tasks and `LISTEN/NOTIFY` only to wake it. Keep the notification listener on a session-preserving connection and poll durable work on startup, reconnect, and periodically.
- Node.js is pinned to 24.23.0 for this implementation. Keep the runtime, package engines, and official Docker images aligned; update to supported security patches before production releases.
- Use Brevo as the primary email provider and Resend as a controlled fallback. Keep both provider credentials server-side. Isolate staging and production databases, roles, and migrations.
- Preserve the existing Google Business Profile integration for Golden's own establishment and the same institutional-site purpose. The owner has chosen its technical evolution to a temporary PostgreSQL snapshot and the unified worker; this decision does not establish additional Google authorization. Keep the policy uncertainty documented in `docs/google-reviews.md`, keep local/test sync disabled by default, never call Google for a visitor, and do not expand the purpose or switch APIs/providers. Store only the presentation subset, with explicit expiry and no review history.
- Use Google Analytics 4 only through the direct Google tag, never Google Tag Manager in this stage. The optional runtime-only `GOOGLE_ANALYTICS_MEASUREMENT_ID` is exposed only on official production hostnames; leave it empty in local, test, staging, and preview environments. Do not embed it as `NEXT_PUBLIC_*` or a build argument. Load `gtag.js` only after explicit analytics consent (Consent Mode Basic); send no pre-consent pings, queued pre-consent events, user IDs, form data, arbitrary query strings, or personal data. Keep advertising consent denied and enhanced measurement off; retain manual page views and the event catalog in `docs/google-analytics.md`. Do not use the worker, PostgreSQL, or Measurement Protocol for visitor tracking.
- Prisma persists `ContactRequest` and the durable `Job` outbox. The internal contact operation commits both rows and `pg_notify` in one transaction. The operational email handler runs only in the worker; keep public intake disabled until the responsible party approves privacy requirements and activation.
- Run the separate Node.js worker from the `worker` Docker target. PostgreSQL rows are authoritative; LISTEN/NOTIFY only wakes the worker, which also scans on startup, reconnect, and a 30-second safety poll. Use a session-preserving listener connection and do not communicate with the worker through Next.js routes.
- Keep new business persistence modules independent of Next.js request and response types. `CONTACT_NOTIFICATION` has an operational Brevo/Resend handler in the worker; provider sending remains disabled by default and tests use synthetic handlers.
- Preserve the established commercial guidance for dentistry and service to companies across all sectors. Carry forward security fixes already made on `main`.
- Continue using the installed design and motion skills as engineering references regardless of the frontend implementation stack.
- Before building or changing UI, read `DESIGN.md`.
- Keep contact intake fail-closed until privacy approval. The public POST path must enforce a 16 KiB body ceiling, a 10-second body deadline, a persistent 600-attempt global limit per 10-minute window before Siteverify, and the existing per-address limits. This database limiter does not replace edge controls needed to protect the connection pool.
- Bound and validate JSON read from every external provider response. Keep integration URLs fixed, HTTPS-only, redirect-rejecting, and time-limited. Treat a provider acceptance as acceptance only; never retry or fail over an indeterminate email result automatically.
- Preserve the 10% default email quota margin. Because Resend's Free monthly renewal boundary is not documented precisely, count local monthly reservations over 32 days and recheck official quota documentation before changing that window. A confirmed provider quota/rate-limit rejection must persist a cooldown so the worker does not probe once per backlog item.
- Google review snapshots expire after 29 days. UNLOGGED storage does not prove backup or snapshot expiry; do not enable production sync until the real logical/physical backup and restore policy is checked in Etapa 08D.2.

## Generated validation output

- Do not version generated test, audit, or visual-validation artifacts. Store them in ignored output directories; keep only intentional reference fixtures required by tests under version control.
- Keep screenshots, measurements, browser traces, Docker metrics, and one-off audit reports under ignored `artifacts/` paths. Never add runtime output or credentials to Git.
