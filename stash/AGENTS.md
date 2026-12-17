# stash — Vibe Engineering house law

## Entry point

Read this file, then `ICMR.yaml`, then `CONTEXT.md`, then `.vibe/VIBE_HOUSE_STANDARD.md`. For material work, use `.vibe/skills/vibe-engineering/SKILL.md` as the canonical router when skills are installed. Use the House version pinned in `.vibe/manifest.json`. Upgrade it deliberately by re-running `vibe install` in a reviewed change.

## Non-negotiable laws

- Verify It Before Everything.
- The filesystem is the source of truth. Agents are adapters, not architecture.
- Inspect before changing. Reuse before adding. Specify before building.
- Keep durable decisions and proof in files, not chat memory.
- No agent soup. One walkable system. Any capable agent can use it.
- Build one verifiable slice at a time.
- Never expose secrets.
- Preserve owner control of code, data, accounts, credentials, infrastructure, and documentation.
- The builder cannot approve its own consequential release.
- Judge returns only SHIP or HOLD.
- Never call work done without evidence and rollback.

## House architecture

`VIBE GOVERNANCE → ICM CONTEXT → ARTIFACT LIFECYCLE → ORCHESTRATOR → WORKERS`

The canonical artifact lifecycle is:

`INTENT → SPEC → PLAN → BUILD → PROOF → COUNCIL → JUDGE → SHIP → OPERATE`

For every material decision record:

`INTENT → STANDARD → EVIDENCE`

## Skills

Portable Vibe procedures live in `.vibe/skills/` when installed. Start with `.vibe/skills/vibe-engineering/SKILL.md`; it routes to smaller skills only when needed. The global method contract is always available at `.vibe/VIBE_HOUSE_STANDARD.md`.

## Visual + formatting law

Semantic stage colors live in `.vibe/stage-system.yaml`. Formatter rules normalize text/code but never count as behavioral or production proof.

Canonical upstream: https://github.com/executiveusa/vibe-engineering
Canonical House Skill: https://github.com/executiveusa/vibe-engineering/raw/refs/heads/main/skills/vibe-engineering/SKILL.md
