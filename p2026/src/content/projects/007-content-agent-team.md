---
slug: "content-agent-team"
name: "Content agent team"
description: "AI agents that research and draft articles, with a person approving everything published."
date: 2026-12-23
status: "building"
draft: false
stack: ["Claude Code", "Node.js", "GitHub"]
---

A team of AI agents that helps write this site, with each agent limited to what its job needs.

**Done so far**

- Split the work into roles. The agent that searches the web can't read private notes, and the reviewer that checks for private details has no web access.
- Added an automated privacy scan that runs on drafts before they are published.
- Kept the final decision with a person. Agents write drafts, and nothing goes live without approval.

**Next:** run it on a regular schedule.
