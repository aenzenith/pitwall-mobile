# Behaviour harness

Headless Chromium (Playwright's own, never Chrome.app) against the vite dev server with a mocked Mac.

1. `npx vite --port 1460 --strictPort` in the project (another port: give the harness its address in `HARNESS_URL`).
2. Run `node tools/harness/behave.cjs` (every case prints PASS or FAIL) and
   `node tools/harness/errs.cjs`. They need `playwright-core` (`npm i --no-save playwright-core`,
   then `npx playwright-core install --only-shell chromium`) or its folder in `PLAYWRIGHT_CORE`.
   The whole list takes minutes in one run: `SHARD=0/6` … `SHARD=5/6` run a sixth of it each, side
   by side; `ONLY=<part of a name>` runs those cases, `LANGS=tr` one language of `errs.cjs`.
3. Stop the vite you started.

The blind-permission cases (`pdlg`: `blind`, `bare`, `numbered`) and `chat empty bash on mac` guard K3:
the phone never offers Allow for what it can't show. Their dialog rows are made up; only Bash and
Codex permissions have real fixtures (`src/pw/lib/screenAsk.test.ts`).
