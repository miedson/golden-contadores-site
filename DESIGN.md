# Golden Contadores — Design preferences

## Approved direction

- Use Golden Modern as the base for visual evolution. Keep the original homepage and other proposals intact until selected.
- Preserve the approved Hero exactly: its official gold symbol, starting size and position, proportions, orbital composition, and animation timing stay unchanged.
- Keep the Hero symbol and the compact header symbol as independent representations of the same brand. Do not move or clone the Hero composition into the header.
- Keep the page light, editorial, contemporary, and professional. Use the institutional blue more consistently and balance gold as the brand accent.
- Use moderate geometry: 12px controls, 16px cards, and 20px photos as reusable starting tokens.
- Preserve real Google review data as a primary credibility signal. Do not invent ratings, counts, or commercial promises.
- When consecutive sections use different surface colors, assess a subtle full-width color transition that fits the existing spacing. Use it only when it supports the visual narrative; keep intentional high-contrast changes for approved moments.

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

## Golden Modern — approved Header and Hero

- The Header and Hero composition is approved: preserve the signature, menu, floating behavior, brand transition, symbol, orbital geometry, typography, colors, dimensions, spacing, buttons, subtitle, and integrated editorial indicators.
- The institutional message is “Cuidando da contabilidade com excelência, transparência e proximidade, todos os dias.” The visual title cycles indefinitely through “com excelência.”, “com transparência.”, “com proximidade.”, and “todos os dias.” in that order. Keep the initial phrase complete in server-rendered HTML, the full message available semantically, and the changing visual line hidden from assistive technology without `aria-live`.
- Preserve the typing and erase speeds (85ms and 45ms per character), 2,200ms phrase hold, 220ms gap, reserved width for “com transparência.”, and the approved cursor. Pause typing when the Hero leaves the viewport or the tab becomes inactive; resume automatically. The three orbital tracks continue at their approved phases and 21–33 second cycles, pausing only while outside the viewport. Do not add a Hero pause control. Under reduced motion, show the first full phrase without typing or cursor blink and stop the orbital animation.
- Keep the four current indicators in an editorial surface that continues the Hero's `#fbfaf6` background: one fine, low-contrast gold rule, four left-aligned desktop columns, and a two-by-two grid on narrower screens. Use institutional blue for values, deep gold for prefixes and suffixes, tabular numerals, and legible neutral descriptions. Do not add a card, vertical dividers, or a title above the row.
- Preserve the one-time count and stagger on viewport entry (about 1,400ms, 80/100/120ms stagger), the 8px rise and 300ms entrance, stable number widths, reduced-motion behavior, and final values in no-JavaScript output. Do not add continuous motion to the indicators.
- Keep the current indicators (+250, 98%, 24h, 100%) provisional and unverified. Golden must confirm every value before publication; if confirmation is unavailable, remove the indicators from the published site. Do not add other commercial claims.
- Remove Google review presentation from the Hero only. Keep the Google integration, synchronized data, cache, worker, and dedicated reviews section intact.
- Keep modern navigation text at 14px on wide desktop and 13px on medium desktop, neutral by default, gold on hover with a 1px rise on hover-capable pointers. Track the active section with blue text and a stable reserved text width; expose it as `aria-current="location"`. Move only the diagonal arrow in the header CTA on hover. Keep the current mobile menu and its 44px touch target.

The Header and Hero visuals are consolidated and must not receive further visual changes without an explicit request.

## Golden Modern — atendimento e tecnologia

- Place Atendimento e Tecnologia immediately after the Hero and its institutional indicators, before Sobre a Golden. Keep the narrative order: identity, service channels, people, reputation, solutions.
- Use the editorial heading “CONECTADOS COM VOCÊ”, “Mais facilidade. / Mais perto de você.” and the approved supporting sentence. Keep the section compact and white, with a soft transition from the Hero's `#fbfaf6` surface.
- Use an asymmetric Bento Grid: the `#041D42` app card spans two rows; WhatsApp uses a soft `#E9F0E9`; Área do cliente uses `#F0EBDF`. Keep blue localized to the app card and institutional type.
- The application links are `https://apps.apple.com/br/app/golden-contadores/id6762212886` and `https://play.google.com/store/apps/details?id=br.com.nibo.customer.golden.app&hl=pt_BR`. The client area is `https://passport.nibo.com.br/Account/Login`; send visitors directly to this URL without OAuth parameters or an embedded login.
- Reuse the configured WhatsApp channel `https://wa.me/5598981790800`. Keep all official channel URLs in `institutionalLinks` for future Header and Footer reuse.
- Keep the existing WhatsApp message as a single dark-green bubble (`#145440`) with a small upper-right tail, pale-green sender label, and white copy. Do not add chat status, timestamps, avatars, or extra conversation chrome.
- Use local store badges from Apple's localized marketing tools and Google's localized Play badge. Preserve the supplied artwork, ratio, clear space, and legibility. The phone uses a public App Store capture with no client names or account data; do not fabricate screens or expose personal or financial information.
- Keep WhatsApp and client-area graphics conceptual. Do not invent service status, staff, response times, or platform features. Never present the internal Controle Fiscal system as a client product.
- Animate the heading, cards, and phone once on viewport entry with transform and opacity only. Keep the composition still afterward, respect reduced motion, and leave all content visible without JavaScript.

- Keep commercial contact actions global and outside Atendimento e Tecnologia: use the shared contact dialog and WhatsApp channel. Do not add a fixed bottom contact bar or form fields to this section.

## About a Golden — human editorial direction

- Use the main site grid. On desktop, place “SOBRE A GOLDEN” and “Mais que números. / Pessoas que cuidam.” at left, with the approved short introduction at right; stack them on narrower screens.
- Keep the first title line institutional blue and the second deep gold, using the approved type family. Use no typing animation.
- Keep values simple and unnumbered: Proximidade — “Entendemos a realidade da sua empresa.”; Excelência — “Responsabilidade em cada entrega.”; Transparência — “Clareza para decisões mais seguras.” Use discreet native line icons, stronger blue titles, and legible neutral descriptions without cards or shadows.
- Preserve the supplied `public/team-golden.jpg` as the treated source photograph (1824×1376). Golden Modern serves a byte-identical `.webp` copy so the media type matches the file and Next.js does not reuse the previous image cache. Preserve the real people and content; do not regenerate, retouch faces, or distort proportions. Frame the group non-destructively at about 2.4:1 on desktop, 16:9 on tablet, and the full near-4:3 source on mobile. Position the crop to keep every face visible and reduce excess ceiling and foreground furniture.
- Keep Sobre a Golden white after Atendimento e Tecnologia; the Hero-to-white transition belongs at the top of Atendimento e Tecnologia. Do not add a separator or extra section.
- Keep only one-time, subtle opacity and 8px vertical entrance motion for the heading, photo, and values. Respect reduced motion and keep all content visible without JavaScript.

The About composition was visually approved and consolidated in the dedicated worktree checkpoint.
- Keep the four current indicators in an editorial surface that continues the Hero's `#fbfaf6` background: one fine, low-contrast gold rule, four left-aligned desktop columns, and a two-by-two grid on narrower screens. Use institutional blue for values, deep gold for prefixes and suffixes, tabular numerals, and legible neutral descriptions. Do not add a card, vertical dividers, or a title above the row.
- Preserve the one-time count and stagger on viewport entry (about 1,400ms, 80/100/120ms stagger), the 8px rise and 300ms entrance, stable number widths, reduced-motion behavior, and final values in no-JavaScript output. Do not add continuous motion to the indicators.
- Keep the current indicators (+250, 98%, 24h, 100%) provisional and unverified. Golden must confirm every value before publication; if confirmation is unavailable, remove the indicators from the published site. Do not add other commercial claims.
- Use stronger institutional-blue surfaces only where the content gives them a clear narrative role, including the company, team, customer reputation, dentistry specialization, or commercial calls to action.
- Remove Google review presentation from the Hero only. Keep the Google integration, synchronized data, cache, worker, and dedicated reviews section intact.
- Keep modern navigation text at 14px on wide desktop and 13px on medium desktop, neutral by default, gold on hover with a 1px rise on hover-capable pointers. Track the active section with blue text and a stable reserved text width; expose it as `aria-current="location"`. Move only the diagonal arrow in the header CTA on hover. Keep the current mobile menu and its 44px touch target.

The editorial indicators and bounded title animation are experiments pending visual evaluation. The Hero and header composition remain approved.

## Golden Modern — evaluations and trust

- Position Google reviews immediately after the approved About section. Keep `#avaliacoes` as a direct anchor, but omit it from the primary menu; retain the preceding active menu item while the visitor passes through reviews.
- The full-width institutional-blue review surface was rejected. Use the approved light editorial direction: `#F8F6F0` section, white cards, `#041D42` titles and author names, `#69481D` editorial emphasis, `#B18A45` stars, and `#E6E0D5` borders. Keep the palette locally scoped.
- Read only a fresh Google Business Profile worker snapshot. Never substitute the versioned seed for public rating, total count, or review text. Keep Google attribution, source order, original review text, and the distinction between total profile reviews and individual returned reviews. Do not expose credentials or unused payload fields.
- Keep the local `?data=worst` preview development-only and label every synthetic score, count, and review; never use fixtures as public fallback data.
- The existing worker requests up to 24 reviews ordered by update time. The mural can only show individual reviews returned in that snapshot; do not manufacture or reshuffle reviews to fill a line.
- Use two opposite marquee lines only when distinct reviews and measured width can sustain a seamless loop without showing the same review twice at once. Keep visual copies inert and hidden from assistive technology. Pause on hover or focus, suspend outside the viewport and when the tab is hidden, and resume from the current position without resetting the loop.
- Preserve the existing continuous speeds (132s and 144s), direction, entry motion, masking, focus and reading pauses, and seamless loops. Visual refinement must not turn the desktop mural into a static list or conventional carousel.
- Under reduced motion and on mobile, provide static, manually scrollable content. Mobile uses one ordered, snap-scrolling line so every returned review remains available. Open long text in an accessible dialog without changing card height.
- Show no unavailable or expired snapshot data. Keep cached Google content temporary and within Google's 30-day storage limit. Render review strings as text, validate fields and links, omit absent authors and ratings, and do not fetch reviewer photos from external hosts.
- Keep the existing review integration and update worker separate from page visits. Keep the final Google action linked to the existing Maps URL; do not add a request-review CTA.
- Blend the white About section into the warm review surface and return to the existing light Solutions surface with subtle transitions inside section spacing. Do not use a full-width blue transition or a separate decorative divider.

## Motion, access, and performance

- Motion should explain continuity or state. Keep the symbol still, orbit paths subtle, and content readable.
- Respect keyboard focus and touch targets. Decorative SVG and the moving composition are hidden from assistive technology; the header link names the company.
- Prefer CSS, SVG, transform, opacity, and browser observers. Do not add animation dependencies, update React state per frame, or animate layout dimensions. The counter may update its four text nodes in one `requestAnimationFrame` loop.
- Under `prefers-reduced-motion`, stop continuous orbits and remove the header's scale and position transitions while retaining its usable states. Make the surface opaque when reduced transparency is requested.
- The moving reviews mural pauses on hover/focus and while a detail dialog is open, suspends offscreen or when the tab is hidden, and falls back to static scrollable content under reduced motion and on coarse pointers. Keep a compact pause/resume action in the review toolbar available on hover or keyboard focus for WCAG 2.2.2; it stays visually absent at rest. Do not add permanent playback controls to approved compositions. Keep the approved Hero loops infinite while visible and stop them when hidden, offscreen, or reduced motion requires it.
- Maintain smooth touch and sticky behavior on mobile. Browser emulation checks layout; confirm touch and safe-area behavior on real hardware before treating mobile motion as final.

## Golden Modern — refinement system

- Progressive Scroll Reveal is centralized in `app/prototypes/modern/ModernScrollReveal.tsx` and uses `IntersectionObserver` with CSS opacity and a 14px vertical offset over 480ms. Reveal grouped content once, stagger related items by 65ms, and leave server-rendered content visible until JavaScript successfully enables the observer. Apply no exit transition when preparing pending content; animate only its reveal. Hash targets, browser history, visible content, and keyboard focus must reveal their content; reduced motion reveals everything without movement.
- Keep the Hero and Header out of Scroll Reveal. Their approved first paint, signature, typing loop, and orbit composition remain unchanged. Measure the floating Header's visible bottom edge and share its anchor offset across Golden Modern sections. Keep menu order aligned with section order; reviews stay outside the menu and retain the preceding active section until Solutions.
- Centralize Golden Modern surface colors and full-width transition gradients in the root CSS tokens. Keep the Hero and indicators on `#FBFAF6`, About and Solutions white, reviews on `#F8F6F0`, and preserve each surface's approved local palette. Use a transition only where adjacent sections change color.
- Functional and institutional line icons use the local Lucide SVG assets in `public/icons/lucide/`: a shared 24×24 viewBox, native 2px stroke, rounded joins and caps, and inherited color. Keep their ISC notice with the assets. Use dedicated SVG compositions for editorial illustrations. Keep official brand marks and supplied app-store badges in their approved brand forms and proportions.
- The contact panel uses the official gold symbol SVG and the same accessible HTML signature as the approved Header. The repository has no standalone horizontal vector wordmark; the enhanced seal SVGs embed raster artwork and are not a horizontal logo. Do not distort or present the seal as a wordmark. Keep the modal's decorative geometry separate from the signature and omit fictitious form-step indicators.
- The solutions showcase uses four editorial category cards, a two-column detail panel, visible service summaries, and one expanded service at a time. Keep each panel at its natural content height; briefly bridge height changes when switching categories to avoid a jarring shift. Keep all ten service records and the shared contact context.

## Golden Modern — solutions and global contact

- Keep the solutions showcase after evaluations, organized into the four journey tabs Começar, Crescer, Gerenciar, and Regularizar. Preserve all ten current services and present dentistry as its own editorial specialization immediately afterward.
- Use one shared contact dialog from the Header, Hero, solution details, and “Outras soluções.” Keep service IDs and reason options centralized in `app/prototypes/modern/solution-data.ts`; retain the request origin for a future integration.
- The current form is a local demonstration only: it does not send, persist, or log personal data, and its submit action stays disabled in production until a real integration is ready. Keep the explicit demonstration notice and do not represent it as a delivered lead.
- Use a single configurable institutional WhatsApp number from `institutionalContact` in `components/site-data.ts`; the current number is `+55 98 98179-0800` and must be confirmed before publication. Keep direct WhatsApp contact independent from the form dialog.
- The repository has no valid Privacy Policy URL. Keep the notice without an invented link and add a confirmed policy URL before real lead collection or publication of that flow.
- Header social links use the official Instagram, Facebook, and LinkedIn destinations, with accessible SVG links opening in a protected new tab. Keep them in the desktop Header and expanded mobile menu; do not add a fixed contact bar.
- Keep the closing contact invitation centered and give visitors two separate paths: the shared contact dialog for a callback request, and the institutional WhatsApp link for direct conversation.
- Use the institutional blue `#041D42` as the Golden Modern Footer surface, with the white symbol, confirmed social/contact/navigation links, official client and app links, and an automatically updated copyright year. Omit legal or contact details without a confirmed destination or value.

## Golden Modern — dentistry specialization

- Place the dentistry specialization directly after Nossas Soluções. Keep the editorial title blue and deep gold, the two-column desktop composition, a square local photograph, compact benefit list, contextual shared contact action, and three integrated differentiators.
- Present dentistry as an important specialization within Golden's broader service to businesses across sectors; do not imply that Golden serves only dental businesses. The Golden Modern proposal does not include a separate market coverage section after dentistry.
- The supplied dentistry image is an illustrative segment image. Preserve its composition and colors, keep it local and square, and never describe it as a Golden client clinic.
- Keep the benefit statements as proposed service descriptions pending Golden's confirmation before publication. Do not add client counts, credentials, savings, testimonials, or guaranteed tax results.
- Keep the contact CTA in the shared dialog and preselect the centralized dentistry reason while preserving the user's ability to change it. Keep form validation and demonstration-only behavior.
- Use four cohesive, local SVG illustrations for Começar, Crescer, Gerenciar, and Regularizar. Favor filled modular geometry and distinct concepts; keep the Hero as the only orbital composition. Animate each illustration once when its category is selected and disable movement under reduced-motion preferences.
- Keep line icons from the local Lucide SVG family at 24×24 with consistent stroke, caps, joins, and optical alignment. Use users-round for proximity, award for excellence, eye for transparency, user-round for human service, message-circle for conversation, and handshake for partnership; preserve official external brand marks.
- Reuse the established surface tokens for the reviews-to-solutions transition. Keep Solutions and dentistry white, then dissolve directly from dentistry into the soft closing contact invitation using the existing section spacing.
- Dissolve the warm review surface into white inside the existing bottom padding with one continuous background gradient; do not stack an opaque layer over the exit gradient or add a separate band.
