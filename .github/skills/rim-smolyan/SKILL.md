---
name: rim-smolyan
description: Use when changing or testing the RIM Smolyan museum website, especially bilingual pages, WordPress-backed content, routing, or responsive layouts.
---

# Work on the RIM Smolyan website

## Find the change

1. For a visitor-facing change, start with the URL in `src/components/AppRoutes.js` and follow it to the page or shared component. Check which other pages use a shared component or SCSS rule before changing it.
2. Identify who owns the content. For interface copy, update the matching Bulgarian and English entries in `src/translations/`. For content supplied by WordPress, follow the page's data through `src/store/` and `src/api/` rather than hard-coding a translated copy in the component.
3. Use `npm run start:dev` for manual checks. For a change to navigation or visible text, check the affected page in both languages.
4. Write README and other documentation prose in Bulgarian; keep technical terminology, product names and code identifiers in English.

## Verify the behavior

- **Component or state logic:** run the nearest Vitest suite from the repository root, for example `npm run test:unit -- newsSlice`. Use `npm run test:unit` for the full unit suite.
- **Navigation or layout:** extend the existing spec in `e2e/` that covers the affected page or component; create a new spec file only if none exists. Import `test` and `expect` from `./support/test.ts` so the test cannot silently rely on live WordPress data. If a new request is needed, register its mock before navigation; use `mockPost` or `mockCategoryPosts` from `./support/test.ts` for scenario-specific responses.
- **WordPress data:** if the response shape consumed by `src/store/` or `src/api/` changes, update the corresponding fixture in `e2e/fixtures/` and any matching Vitest fixture to reflect the new shape.
- **Breakpoints:** use `setViewportWidth` from `e2e/support/layout.ts` so the test exercises the intended CSS width on Windows WebKit. Call `waitForFonts` before measuring text-dependent geometry.
- **Browser checks:** run a focused spec in one browser first, for example `npm run test:e2e -- footer --project=chromium`. Before finishing, run the same spec across Chromium, Firefox, and WebKit (`npm run test:e2e -- footer`). Run the full `npm run test:e2e` suite only when a shared component or layout rule changed. Playwright starts Vite in `e2e` mode on port 3100; no separate dev server is needed.
