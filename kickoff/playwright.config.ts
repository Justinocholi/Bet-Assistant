import { defineConfig, devices } from "@playwright/test";

const externalServer = process.env.KICKOFF_TEST_URL;
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const url = externalServer ?? "http://localhost:3100";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  use: { baseURL: url, launchOptions: { executablePath } },
  webServer: externalServer ? undefined : { command: "npm run dev -- --port 3100", url, timeout: 30_000, env: { KICKOFF_FIXTURES_SOURCE: "demo" } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" } },
  ],
});
