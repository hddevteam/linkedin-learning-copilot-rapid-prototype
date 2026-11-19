---
name: init-site
description: Initialize dependencies and start this repository's website locally, then open it in a browser.
---

# Initialize and start the website

Use this skill when asked to set up, run, or open the site in this repository.

1. Work from the repository root. Read `package.json` and follow its `engines` and scripts; this project requires Node.js 24.x.
2. Check whether the app is already running at `http://127.0.0.1:5173/` and its API responds at `http://127.0.0.1:3001/api/health`. Reuse running services rather than starting duplicates.
3. If dependencies are missing, install exactly from the lockfile with `npm ci`. If the active Node.js version is not 24.x, use the temporary Node 24 package instead of changing the machine's global Node installation:

   ```powershell
   npx --yes --package=node@24 --call "node --version"
   npx --yes --package=node@24 --call "npm ci"
   ```

   Confirm the version output is 24.x. Surface installation errors; do not silently fall back to `npm install`.
4. Start both the API and web development servers from the repository root and keep the terminal process running:

   ```powershell
   npm run dev
   ```

   With a non-24 system Node, run `npx --yes --package=node@24 --call "npm run dev"` so child processes also use Node 24.
5. Wait for the API startup message and Vite's local URL. Verify the API health endpoint and that the web page responds, then open or reuse `http://127.0.0.1:5173/` in the browser. Confirm the page has loaded before reporting success.

Do not run database migrations or seed/import commands as part of routine startup. The local database may already contain data; only run those commands when explicitly requested or when an observed error requires them.
