import { defineConfig } from "@playwright/test";

// Tests the actual built static artifact, with no external payment calls.
const PORT = Number(process.env.E2E_PORT ?? 5393);
export default defineConfig({
  testDir: "e2e",
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, browserName: "chromium" },
  webServer: {
    command: `./node_modules/.bin/astro preview --port ${PORT}`,
    url: `http://localhost:${PORT}/`,
    env: { PUBLIC_SITE_URL: "https://linerfm.xyz", PUBLIC_BASE_PATH: "/" },
    reuseExistingServer: false,
    timeout: 60000,
  },
});
