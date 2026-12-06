<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Frontend architecture direction (target, pending approval)

- Prefer native HTML5, CSS, SVG, ES modules, and browser APIs whenever technically viable. Zero frontend frameworks and zero third-party JavaScript at runtime are goals, not a description of the current implementation.
- Do not replace Next.js with another framework for convenience or remove it until a technical migration strategy has been reviewed and approved by the user.
- Do not add dependencies without a demonstrated technical need and user authorization.
- Continue using the installed design and motion skills as engineering references regardless of the frontend implementation stack.
- The intended direction is static HTTP delivery with the reviews worker kept independent. Treat serving a sanitized public reviews snapshot, daily updates without rebuilding the site, and the related cache and fallback design as goals to validate, not implemented architecture.
- Preserve the established commercial guidance for dentistry and service to companies across all sectors. Carry forward security fixes already made on `main` when planning future migration work.
- Before building or changing UI, read `DESIGN.md`.

## Generated validation output

- Do not version generated test, audit, or visual-validation artifacts. Store them in ignored output directories; keep only intentional reference fixtures required by tests under version control.
