---
name: verify-prototype
description: "Verify this training prototype after an approved feature change or when asked to repeat prototype acceptance checks. Use when: 验收原型、重复验证原型、变更后检查。Read the project commands, preserve demo data, and report executed and unverified checks."
---

# Verify the training prototype

## Scope

Use for completed feature changes and regression checks, not for a TDD Red step that intentionally expects missing behavior. Read the current task and explain the checks before running commands. This skill provides a procedure; it does not grant permissions or replace command approval.

## Procedure

1. Work from the repository root. Read [README](../../../README.md), [package.json](../../../package.json), and the tests relevant to the current change. Confirm the current teaching stage; do not require later-stage features to exist.
2. Inspect the proposed diff for unrelated changes, weakened assertions, and sensitive data. Do not create a new implementation or silently fix issues during acceptance.
3. Explain and obtain required approval for `npm run build` and `npm test`. Missing dependencies or a failed command must be reported, not treated as a passing check.
4. For browser acceptance, explain `npm run test:e2e`. It starts local services and resets only the dedicated e2e database. Check port conflicts first; never stop another process or reset demo data without explicit approval.
5. Run approved checks. If a failure occurs, retain the original output, identify which check failed, and propose a separate bounded repair task. Do not delete or weaken assertions.
6. Report what ran and passed, what failed, what was not run, and what the evidence does not prove. Local tests do not validate Windows Copilot UI, Azure deployment, or production access control.

## Safety

Do not run demo reset, deploy resources, expose public ports, install unrelated software, or change permissions as an automatic fallback. Follow repository instructions and current tool permissions. Optional scripts/resources can be added when needed; this minimal skill reuses existing npm commands.
