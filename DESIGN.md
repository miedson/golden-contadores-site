# Golden Contadores — Design preferences

## Approved direction

- Use Golden Modern as the base for visual evolution. Keep the original homepage and other proposals intact until selected.
- Keep the approved Hero composition: the official gold symbol stays large, sharp, stable, and centered among delicate orbit lines. Preserve its starting size, position, and proportions.
- Keep the page light, editorial, contemporary, and professional. Use the institutional blue more consistently and balance gold as the brand accent.
- Use moderate geometry: 12px controls, 16px cards, and 20px photos as reusable starting tokens.
- Preserve real Google review data as a primary credibility signal. Do not invent ratings, counts, or commercial promises.

## Official identity and assets

- Institutional colors: blue `#041D42`, gray `#808A8E`, white `#FFFFFF`, deep gold `#69481D`, and light gold `#FFF8E5`.
- The reusable metallic symbol gradient comes from `public/logo_only_dourado.svg`: `#A8844F`, `#D8BE8A`, `#A9844B`, and `#E7D2A3` at the original 0%, 35%, 65%, and 100% stops. Keep the SVG's shape and gradient intact.
- `public/logo_only_dourado.svg` and `public/logo_only_white.svg` are vector symbol assets. `public/logo.svg` is the same symbol in black. The `golden-contadores-enhanced*.svg` files contain embedded PNG imagery and are not vector wordmarks.
- ONOMA is the primary brand typeface; Montserrat is the secondary typeface. No licensed local font files or official text-signature image/vector are currently present. Do not invent ONOMA letterforms or label fallback text as a reconstructed official wordmark. Keep the accessible HTML name in the interface until source artwork and licensed font files are available; do not load fonts from a CDN.
- Define brand colors, surfaces, borders, type fallbacks, and radii as semantic CSS tokens. Keep body text at accessible contrast; use the official gray for supporting surfaces and darken it for small text when needed.

## Current visual experiment — pending human review

- The floating sticky header uses a clear white surface, quiet border, subtle shadow, and restrained rounding. It begins with the textual name; its fixed brand area keeps navigation steady while the wordmark first clears the measured mark slot. The symbol passes behind the surface for final docking, and the wordmark returns after it leaves.
- On desktop and tablet, scroll thresholds trigger one automatic, reversible 780ms transfer. The Hero composition travels and scales as one group with WAAPI; its orbit lines fade near the end. The transition does not track individual scroll frames.
- The Hero caption fades with the transferring composition and returns with the Hero, so it does not remain detached after the symbol leaves.
- On narrow screens, the composition dissolves in place while the compact header mark appears, avoiding a path across Hero copy. Reduced-motion preferences stop continuous orbits and use stable states without large travel.
- The three SVG ellipse tracks keep the approved orbital footprint while moving at independent 21–33 second cycles. They pause outside the visible Hero and during transfer.
- These transfer timings, track shapes, floating-header dimensions, and mobile adaptation remain experiments until visually approved.

## Motion, access, and performance

- Motion should explain continuity or state. Keep the symbol still, orbit paths subtle, and content readable.
- Respect keyboard focus and touch targets. Decorative SVG and the moving composition are hidden from assistive technology; the header link names the company.
- Prefer CSS, SVG, transform, opacity, WAAPI, IntersectionObserver, and ResizeObserver. Do not add animation dependencies, update React state per frame, or animate layout dimensions.
- Stop decorative loops when the Hero is not visible. Under `prefers-reduced-motion`, remove continuous orbit motion and spatial transfer while keeping the header usable.
- Maintain smooth touch and sticky behavior on mobile; confirm device-specific behavior on real hardware before treating mobile motion as final.
