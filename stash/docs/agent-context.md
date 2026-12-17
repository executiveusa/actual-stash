# Stash Couples OS — Agent Context

- **Purpose:** Private bilingual (EN/ES) Couples Money OS (enchanted bamboo forest 3D entry + visual envelope stuffing + programmed birthdays/reminders + Nelson Nash Family Bank self-loans + Voice/Mercury Diffusion Advisor with strictly isolated per-partner context + Composio statement analyzer + ChatGPT/MCP plugin endpoints + installable PWA).
- **Stack:** React 18 + Vite 5 + TypeScript + Three.js + GSAP ScrollTrigger + i18next; Node + Express + better-sqlite3 (plus isolated Supabase Postgres RLS migration in `supabase/migrations/001_stash_isolated.sql`).
- **Key Files:**
  - `src/hero/` — `JourneyScene.tsx` (5-stash moonlit bamboo scroll + PIN unlock -> 3D door swing -> butterfly flies into 3D Saving Room), `Landing.tsx`, `sound.ts` (opt-in `intro.mp3` + chime/arpeggio).
  - `src/components/` — `Dashboard.tsx` (5 Notion/Linear matte tabs: Envelopes, Dates & Bank, Land & Ejido, AI Advisor, Banks & Connect), `CategoryCard.tsx` (fill gauge), `DatesAndBankPanel.tsx` (birthdays + Nelson Nash self-loans + Recapture & UDI Yield Simulator), `LandTrackerPanel.tsx` (Ejido & Restricted-Zone identifier + tracked parcel checklists + 6-step Mexico buying playbook), `AdvisorPanel.tsx` (voice mic + Mercury `CrystallizeText` + per-person 5-step onboarding), `ConnectPanel.tsx` (partner invite link + Composio + 5-bank MXN/USD statement leak scanner + MCP/ChatGPT plugin links), `PinLogin.tsx` (frosted overlay + `?invite=` + Supabase OAuth ready).
  - `server/` — `db.ts` (SQLite schema with `better-sqlite3` + Node 24 `node:sqlite` fallback, including `land_parcels`), `jev.ts` (optional `~typesafe/jev-latest` via OpenRouter + deterministic fallback), `mercury.ts` (Inception `mercury-3` SSE streamer + isolated per-user context), `index.ts` (REST `/api/land`, `/api/loans`, `/api/occasions`, `/api/composio/analyze` + SSE + `/.well-known/ai-plugin.json` + `/api/openapi.json` + `/api/mcp`).
  - `public/` — `stash-logo.svg`, `manifest.webmanifest`, `sw.js`, `icon.svg`, `hero-fallback.png`, `intro.mp3`.
- **Reusable Skills Created:**
  - `C:\Users\execu\.agents\skills\cook` (from `Leonxlnx/cook`)
  - `C:\Users\execu\.agents\skills\mercury-diffusion-chat` (Mercury `mercury-3` + `CrystallizeText` + JEV router)
- **Build Command:** `npm run build` (`tsc -p tsconfig.json && tsc -p server/tsconfig.json && vite build`).
- **Privacy / Rules:** Public repo `executiveusa/actual-stash` — NEVER commit secrets, PINs, or real bank data. Private partner contexts (`partner_contexts`) are strictly keyed by `user_id` and never cross.
