# Golden Contadores — Design preferences

## Approved direction

- Use Golden Modern as the base for visual evolution. Keep the original homepage and other proposals intact until selected.
- Preserve the approved Hero exactly: its official gold symbol, starting size and position, proportions, orbital composition, and animation timing stay unchanged.
- Keep the Hero symbol and the compact header symbol as independent representations of the same brand. Do not move or clone the Hero composition into the header.
- Keep the page light, editorial, contemporary, and professional. Use the institutional blue more consistently and balance gold as the brand accent.
- Use moderate geometry: 12px controls, 16px cards, and 20px photos as reusable starting tokens.
- Preserve real Google review data as a primary credibility signal. Do not invent ratings, counts, or commercial promises.

## Official identity and assets

- Institutional colors: blue `#041D42`, gray `#808A8E`, white `#FFFFFF`, deep gold `#69481D`, and light gold `#FFF8E5`.
- The reusable metallic symbol gradient comes from `public/logo_only_dourado.svg`: `#A8844F`, `#D8BE8A`, `#A9844B`, and `#E7D2A3` at the original 0%, 35%, 65%, and 100% stops. Keep the SVG's shape and gradient intact.
- `public/logo_only_dourado.svg` and `public/logo_only_white.svg` are vector symbol assets. `public/logo.svg` is the same symbol in black. The enhanced circular seal SVGs contain embedded PNGs, not a horizontal wordmark.
- ONOMA is the primary brand typeface and Montserrat is the secondary typeface. The redesign bundles the OFL-licensed Montserrat Latin variable font locally for the header signature only. No ONOMA font or official horizontal text-signature artwork is available; keep the company name as accessible HTML text and do not describe it as an exact ONOMA wordmark or alter the Hero symbol to compensate.
- Define brand colors, surfaces, borders, type fallbacks, and radii as semantic CSS tokens. Keep body text at accessible contrast; use the official gray for supporting surfaces and darken it for small text when needed.

## Header — approved composition

- The rounded floating header uses a near-opaque off-white surface, a fine border, a light shadow, and restrained blur so page text stays quiet behind navigation.
- At the top on desktop and tablet, the text signature begins at the left edge of a fixed-width brand area with no visible reserved gap. As the Hero leaves the viewport, the 48px vector symbol fades and scales from 0.92 to 1 while the text moves 58px into its final position. A single IntersectionObserver uses 0.42/0.58 visibility thresholds to avoid repeated toggles; CSS transitions keep both parts interruptible and the navigation in place.
- On mobile, show the compact symbol and text together at all times, with a 40px image box and a 44px text offset. Keep the menu target at least 44px and preserve a stable header height.
- Keep the Hero composition in normal document flow. The orbital group is not reduced, cloned, overlaid, or transported. The existing three SVG ellipse tracks keep their approved geometry, phases, and 21–33 second cycles; pause them only while the Hero visual is outside the viewport.
- Preserve the approved 360ms visual continuity, responsive sizes, and header surface. Do not restore physical travel of the Hero mark into the header.

## Golden Modern — current iteration pending human review

- Keep the approved Hero mark, asset, placement, two-column composition, colors, type family, orbital geometry, phases, and speed unchanged. The official institutional message is “Cuidando da contabilidade com excelência, transparência e proximidade, todos os dias.”
- The visual title keeps “Cuidando da contabilidade” fixed in institutional blue and rotates the gold phrase through “com excelência.”, “com transparência.”, “com proximidade.”, and “todos os dias.”, in that order. The initial phrase is complete in the server-rendered HTML.
- Type at 85ms per character, hold a complete phrase for 2,200ms, erase at 45ms per character, and wait 220ms before the next phrase. Reserve the dynamic line's dimensions for “com transparência.” using the current title font metrics. Keep a thin gold cursor, visible while typing and softly blinking on a one-second cycle while waiting.
- The title is one H1. Its complete message is available to assistive technology in the initial HTML while the changing visual line is hidden from assistive technology. Do not use `aria-live`. Provide a pause/resume control for the title and orbital paths; stop typing when the user pauses, the Hero leaves the viewport, or the tab becomes hidden. Under reduced motion, show the first complete phrase without typing or cursor blink. Keep the approved orbital phases, speeds, and viewport behavior unchanged.
- Remove Google review presentation from the Hero only. Keep the Google integration, synchronized data, cache, worker, and dedicated reviews section intact.
- Use a contained institutional-blue “A GOLDEN EM NÚMEROS” surface with white values, light-gold details, clear descriptions, and a two-column mobile grid. Count once on viewport entry over about 1,400ms with a non-uniform 80/100/120ms stagger; use opacity and an 8px rise for a one-time 300ms entrance. Reduced motion and no-JavaScript output show final values immediately.
- The current indicators (+250, 98%, 24h, 100%) are provisional, not audited or verified, and require confirmation by Golden before publication. Keep them centralized and do not add other claims.
- Refine modern navigation text to 14px on wide desktop and 13px on medium desktop, with neutral default color, gold hover color and a 1px rise on hover-capable pointers. Track the active section with blue text and a stable reserved text width; expose it as `aria-current="location"`. Move only the diagonal arrow in the header CTA on hover. Keep the current mobile menu and its 44px touch target.
- The new headline, indicator surface and count, and navigation refinements are experiments pending visual evaluation. Preserve the current approved Hero and header composition while tuning them.

## Motion, access, and performance

- Motion should explain continuity or state. Keep the symbol still, orbit paths subtle, and content readable.
- Respect keyboard focus and touch targets. Decorative SVG and the moving composition are hidden from assistive technology; the header link names the company.
- Prefer CSS, SVG, transform, opacity, and browser observers. Do not add animation dependencies, update React state per frame, or animate layout dimensions. The counter may update its four text nodes in one `requestAnimationFrame` loop.
- Under `prefers-reduced-motion`, stop continuous orbits and remove the header's scale and position transitions while retaining its usable states. Make the surface opaque when reduced transparency is requested.
- Maintain smooth touch and sticky behavior on mobile. Browser emulation checks layout; confirm touch and safe-area behavior on real hardware before treating mobile motion as final.
