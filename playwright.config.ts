import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  use: { baseURL: "http://127.0.0.1:5173" },
  webServer: {
    command: "npm run db:setup:e2e && npm run dev",
    env: { COURSE_DATABASE_PROFILE: "e2e" },
    url: "http://127.0.0.1:5173",
    reuseExistingServer: false,
    timeout: 60000,
  },
});
