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

## Header experiment — pending human review

- The rounded floating header uses a near-opaque off-white surface, a fine border, a light shadow, and restrained blur so page text stays quiet behind navigation.
- At the top on desktop and tablet, the text signature begins at the left edge of a fixed-width brand area with no visible reserved gap. As the Hero leaves the viewport, the 48px vector symbol fades and scales from 0.92 to 1 while the text moves 58px into its final position. A single IntersectionObserver uses 0.42/0.58 visibility thresholds to avoid repeated toggles; CSS transitions keep both parts interruptible and the navigation in place.
- On mobile, show the compact symbol and text together at all times, with a 40px image box and a 44px text offset. Keep the menu target at least 44px and preserve a stable header height.
- Keep the Hero composition in normal document flow. The orbital group is not reduced, cloned, overlaid, or transported. The existing three SVG ellipse tracks keep their approved geometry, phases, and 21–33 second cycles; pause them only while the Hero visual is outside the viewport.
- The 360ms opacity/scale and wordmark accommodation, responsive sizes, and header surface are visual experiments until reviewed. The Hero's initial appearance and orbital movement are approved and must remain unchanged.

## Motion, access, and performance

- Motion should explain continuity or state. Keep the symbol still, orbit paths subtle, and content readable.
- Respect keyboard focus and touch targets. Decorative SVG and the moving composition are hidden from assistive technology; the header link names the company.
- Prefer CSS, SVG, transform, opacity, and one IntersectionObserver. Do not add animation dependencies, update React state per frame, or animate layout dimensions.
- Under `prefers-reduced-motion`, stop continuous orbits and remove the header's scale and position transitions while retaining its usable states. Make the surface opaque when reduced transparency is requested.
- Maintain smooth touch and sticky behavior on mobile. Browser emulation checks layout; confirm touch and safe-area behavior on real hardware before treating mobile motion as final.
