---
title: "A Claude Code agent team with split permissions"
description: "Five Claude Code agents, and why none gets both private notes and web access."
pubDate: 2026-11-30
tags: ["ai", "agents", "claude-code"]
project: "content-agent-team"
topic: "ai"
draft: false
---

Part of this site is now run by a team of AI agents, each one a separate Claude Code process. Agents read my private infrastructure notes, keep an internal roadmap and draft articles. I set the direction and approve everything that gets published. The interesting part isn't how many agents there are. It's what each one isn't allowed to do.

I didn't write this setup by hand. A coding agent built it to my direction, so it's agents building agents. This post is the build story: how access is split, what broke on the first run, and whether one agent would have been enough. For a simpler version you can copy, see [my AI writing workflow with human review](/blog/ai-drafts-human-approval).

## Five agent roles, one access rule

There are five roles, and the main rule is that none has both my private notes and web access:

| Role | Job | Private notes | Web |
|---|---|---|---|
| Architect | plans, keeps the roadmap, writes briefs | yes | no |
| Journalist | researches with sources, keeps a technology radar | no | yes |
| Author | writes the drafts | no | no |
| SEO editor | edits the drafts | no | no |
| Privacy reviewer | checks drafts against my notes | yes | no |

The reason is that an agent with both can leak more than an article. It can leak through a search query. That isn't a hypothetical. [Rall et al.](https://arxiv.org/abs/2510.09093) describe data exfiltration through an agent's web search tool.

Simon Willison's ["lethal trifecta"](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/) gives the general version: private data, untrusted content and a way to communicate out. His advice is to "avoid that lethal trifecta combination entirely." Web access counts twice here. Pages are untrusted content, and the request itself is a way out. Every role in my setup is missing at least one of the three.

The published article is also a way out. Three things guard it: a scanner, the privacy reviewer and me.

## Separate Claude Code processes, not personas

Each role runs in its own temporary folder, holds only its input files, has no shell and gets a fixed tool list. An ordinary script does the git work. It scans every brief and draft for real identifiers and commits to local branches. It has no push command.

Separate processes matter because of who enforces what. The Claude Code docs are blunt about it: ["Permission rules are enforced by Claude Code, not by the model."](https://code.claude.com/docs/en/permissions) A line in a prompt saying "never search for X" is a request, not a control. Removing the shell is also stronger than filtering it. The same docs point out that a deny rule for `git push *` doesn't match `git -C . push`.

Claude Code has experimental [agent teams](https://code.claude.com/docs/en/agent-teams) now, but they don't fit this well. A teammate can get its own tool list from a subagent definition. But "You can't set per-teammate permission modes at spawn time," and teammates run under the lead's allow and deny rules. When the access split is the whole point, one process per role, each started with its own flags, is the simpler fit.

Here is the shape of a launch for a role with neither notes nor web. It's a sketch built from the [CLI reference](https://code.claude.com/docs/en/cli-reference), not a copy of my file:

```bash
claude -p \
  --tools "Read,Write" \
  --disallowedTools "mcp__*" \
  --strict-mcp-config \
  --permission-mode dontAsk \
  --system-prompt-file author.md
```

Two traps are in those flags. `--allowedTools` only pre-approves tools. It's `--tools` that restricts them. And `--tools` doesn't touch MCP tools, the ones added by MCP servers, which is why the `mcp__*` deny is there.

The flow of an article:

```
owner (direction)
  → architect         [notes, no web]   roadmap + brief
  → journalist        [web, no notes]   research with sources
  → author            [neither]         draft
  → SEO editor        [neither]         edits
  → script            [no push]         scan for identifiers
  → privacy reviewer  [notes, no web]   block / pass
  → script            [no push]         commit to a local branch
  → owner             approves → publish
```

I tested the isolation with a canary file, a test file placed outside the workspace. A role without web tools and a role with web tools were both refused.

## What went wrong on the first run

The first run took about 20 minutes and produced four drafts.

**Unsupported claims.** The reviewer blocked two of the four. Both had claims written in my voice that my notes didn't support. One of them was blocked twice. The second time the problem was the line "I've run the check script". Nothing recorded that run, so the reviewer had nothing to check it against.

My rule for "I" is now simple. Work my agents do under my direction counts as mine if there's a record of it. Experiences and opinions have to be mine.

**A false alarm.** The scanner stopped a draft over generic private address ranges, the [RFC 1918](https://www.rfc-editor.org/rfc/rfc1918) kind like `192.168.0.0/16` that home networks everywhere share. Naming them reveals nothing. A scanner has to tell "an address from my network" apart from "a private range in general".

**Branches tracking `main`.** New branches were set up in a way that could have sent a plain push to the live branch. I fixed it before anything was pushed.

## Single agent or multi-agent: would one do?

The case for one agent is strong:

- **Cost.** Anthropic's own [guide on multi-agent systems](https://claude.com/resources/articles/building-multi-agent-systems-when-and-how-to-use-them) says they "typically use 3-10x more tokens than single-agent approaches."
- **Lost context.** The same guide warns that splitting by role, like planner, implementer and tester, turns into a "telephone game". My five roles are a split by role.
- **Reliability.** In [Don't build multi-agents](https://cognition.com/blog/dont-build-multi-agents), Cognition called multi-agent collaboration "fragile" in 2025.
- **Results.** A recent paper on automated code review found that [single agents perform comparably to multi-agent systems, and sometimes better](https://arxiv.org/abs/2611.23283).

The sharpest version for this build: a single agent with a checklist and a human approving the output might do the job. Much of the safety here comes from the human approval step and the plain script.

The reply is that the trifecta is about capabilities held at the same time. One agent can't both have web access and not have it. You could run one agent in phases, research with no notes and then writing with no web, but that's already two processes with different permissions. So the real question is how many processes you need, not how many personas. Two or three access zones carry the security. Five roles is an editorial choice on top, and it costs tokens.

Anthropic's guide gives three reasons to split, and access control isn't one of them. Cognition's [2026 follow-up](https://cognition.com/blog/multi-agents-working) is closer to what I ended up with. It says setups work best "when writes stay single-threaded and the additional agents contribute intelligence rather than actions," and that a review agent with "a completely clean context" goes deeper. In my setup, git writes go through one dumb script, and the reviewer starts clean.

## What's next

So far I've only run this by hand. Next I'm going to try a weekly schedule.
