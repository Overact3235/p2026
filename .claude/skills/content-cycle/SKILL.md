---
name: content-cycle
description: Run one cycle of the P2026 content team, or review what the last cycle produced. Use when asked to scan for new article ideas, draft posts, or go through the draft queue.
---

# Content cycle

`scripts/content-team/run-cycle.mjs` does the work. Read `notes/content-team.md` for how the roles are separated and why.

1. To run a cycle: `node scripts/content-team/run-cycle.mjs`. It takes a while, so run it in the background.
2. Read `last-run.md` in the private folder (`$P2026_CONTENT_HOME`, by default `~/.local/share/p2026-content`).
3. For each draft, tell the owner the topic, the local branch, and what the reviewer said. For held drafts, give the reason.
4. Point out anything new at the top of the internal roadmap.

Never push an article branch, open a PR or change `draft: true` unless the owner asks for that article by name. Never copy text from the private folder into this repository or a PR.
