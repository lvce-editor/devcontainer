// Cold Linux boots on the shared CI runners exceed the 120 s user default
// (see runtime.ts). CI passes this value to the page with `?bootTimeoutMs=`.
// Expect and test timeouts in playwright.config.ts are derived from it so the
// app's own timeout message always appears before Playwright gives up.
export const bootTimeoutMs = process.env.CI ? 300_000 : 120_000
