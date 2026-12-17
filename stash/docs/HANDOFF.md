# Stash: Agent Handoff (read this first)

Stash is a private, bilingual (EN/ES) money app for one couple: shared envelopes, a Nelson Nash style
Family Bank, birthdays and reminders, a Mercury-streamed advisor, bank statement analysis, and a Land & Ejido tracker.
**Status: feature complete. The next agent's job is to test it with the couple and deploy it, not to add features.**

## 1. Run it

```powershell
# run from the app root (repo root in the standalone repo; the stash/ folder if you are in the old Actual Budget fork)
npm ci --ignore-scripts     # better-sqlite3 needs C++ build tools on Windows; node:sqlite fallback covers it
npm run build               # tsc + tsc(server) + vite. Verified from a clean checkout of this commit.
$env:PORT="3999"; $env:STASH_PIN="<set by owner>"; node server/dist/index.js
```

Open `http://127.0.0.1:3999`. Add `?3d=1` to force the 3D scroll journey (Windows "reduce motion" disables it by default).

## 2. Environment (names only, never commit values)

| Var | Required | Purpose |
| :--- | :--- | :--- |
| `STASH_PIN` | yes | Unlock PIN. Server env only. Never in git, never in client code. |
| `PORT`, `DATA_DIR` | yes in prod | Port and persistent volume for `stash.db` (`/app/data`). |
| `INCEPTION_API_KEY` | optional | Live Mercury `mercury-3` streaming. Without it the advisor uses a grounded fallback. |
| `OPENROUTER_API_KEY` | optional | Free-tier fallback model and the JEV intent router. |
| `COMPOSIO_API_KEY` | optional | OAuth bank/app connections. Without it the CSV statement analyzer still works. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | optional | Hosted auth. Migration: `supabase/migrations/001_stash_isolated.sql`. |

## 3. Hard rules (do not break)

1. Partner B's side is a surprise. Nothing is ever sent to her; the owner shares invite links himself.
2. Each partner's `partner_contexts` row is private. No query may join across `user_id`.
3. Public repo: no secrets, PINs, balances, or personal names in code, docs or commits.
4. Real balances live only in `data/stash.db`, which is gitignored. It exists on the owner's machine only.
5. Audio is opt-in. The reduced-motion fallback stays the default.
6. Bilingual EN/ES for every user-facing string.
7. No production deploy or push to master without the owner's explicit yes.

## 4. What is verified

- Clean-checkout build of this commit passes (`npm ci --ignore-scripts && npm run build`).
- Live browser pass on `127.0.0.1:3999`: PIN unlock, 3D door and saving room, dashboard, 9 envelopes, Land & Ejido save/reload, Recapture simulator. Zero console or API errors.
- Independent review passed 7/7 hard constraints on the earlier build.

## 5. What is NOT done (your work)

1. **Deploy.** Coolify on the owner's server has not confirmed a live URL. The earlier email to the infra agent named commit `5d3dc84`, which was **incomplete** (missing `server/jev.ts`, `server/mercury.ts` and others). Tell them to pull the merged `master` instead.
2. **Seed real balances on the server.** They exist only in the local gitignored `stash.db`. Either copy that file into the server volume (owner approval) or re-enter them through the app.
3. **Couple test.** Both partners log in, run onboarding separately, and confirm contexts do not cross.
4. **Composio and real bank connections** are wired but untested against live accounts.
5. **Plugin manifests** (`/.well-known/ai-plugin.json`, `/api/openapi.json`, `/api/mcp`) exist but are unverified against ChatGPT or Claude.
6. **`.vibe/skills/` is gitignored** (third-party mirror). Run `vibe install .` to restore it locally.

## 6. Test script for the couple

Open the app, press Open Stash, enter the PIN, watch the door open. Check each envelope total. Make a deposit and a withdrawal. Add a birthday. Create a Family Bank self-loan and repay it. Save a land parcel and tick a checklist item. Ask the advisor a question in each language. Upload a CSV statement from each of the five banks.

## 7. Repo layout note

This app was built inside a fork of Actual Budget (`executiveusa/actual-stash`, folder `stash/`). That fork is stale relative to upstream and is NOT the home of Stash. The standalone repo is `executiveusa/stash` (private). Do not merge the fork's feature branch into the fork's `master`: it would import about 1,800 unrelated upstream files.
