import { defineConfig } from "@playwright/test";

import { baseURL } from "./e2e/settings.js";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL, browserName: "chromium", trace: "retain-on-failure" },
  webServer: {
    command: "node --import tsx e2e/server.js",
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
  },
});
