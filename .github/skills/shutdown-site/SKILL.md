---
name: shutdown-site
description: Stop this repository's local website and all of its development-server processes.
---

# Shut down the website

Use this skill when asked to stop or shut down this repository's local site.

1. If the active dev-server terminal/session started for this workspace is available, stop that exact session first (for example, send Ctrl+C).
2. From the repository root, run the bundled Windows cleanup script to stop any remaining listeners:

   ```powershell
   .\.github\skills\shutdown-site\scripts\stop-site.ps1
   ```

   The script only targets ports `5173` and `3001`, verifies each listener's process path and command line against this repository, and verifies the ports are released. It stops without killing anything if ownership is unclear.
3. If Windows blocks the script because of execution policy, do not bypass the policy. Stop only the known dev-server terminal/session, or ask the user for an approved way to run it.
4. If the script reports an unverified process, do not stop it by executable name or use wildcard matching. Inspect the exact PID and command line, and ask before proceeding if ownership remains unclear.
5. Verify that neither `http://127.0.0.1:5173/` nor `http://127.0.0.1:3001/api/health` responds. Report any process that could not be safely stopped.

This stops the local web and API servers; it does not delete dependencies, database files, or other project data.
