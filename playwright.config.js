import { defineConfig } from "@playwright/test";

const published = process.env.DISPATCH_SITE;

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.js",
  use: { baseURL: published ?? "http://127.0.0.1:4237" },
  projects: [
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1280, height: 900 } } },
    { name: "phone", use: { browserName: "webkit", viewport: { width: 320, height: 800 }, isMobile: true, hasTouch: true } },
  ],
  webServer: published ? undefined : {
    command: "npm run dev",
    url: "http://127.0.0.1:4237/",
    timeout: 45_000,
    reuseExistingServer: false,
    env: { WRANGLER_SEND_METRICS: "false" },
  },
});
