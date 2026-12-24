# Content team

- Version: 1.0.0
- Last updated: 2026-12-23

A small team of agents that reads the private infrastructure repo, keeps an internal roadmap and drafts articles for this site. It drafts; the owner publishes. Nothing it writes is pushed.

## Roles

| Role | Job | Private notes | Web |
|---|---|---|---|
| `architect` | Internal roadmap, topic briefs, technologies to explore | Yes | No |
| `journalist` | Research with sources; technology radar | No | Yes |
| `author` | Full draft in the site's voice | No | No |
| `seo-editor` | Search intent, titles, structure, internal links | No | No |
| `privacy-reviewer` | Last gate: pass or fail | Yes | No |

The role files are in `.claude/agents/`. They hold both the instructions and the tool list.

**The main rule: no role has both private notes and web access.** An agent with both could leak through a search query or a URL, not only through an article.

## One cycle

1. The runner exports selected committed files from the private repo. Untracked files such as `.env` are never included.
2. The architect updates the internal roadmap and writes briefs in public wording.
3. A script scans each brief before any web-connected role sees it.
4. The journalist researches it, the author writes it, the SEO editor edits it.
5. The script scans the draft, then the privacy reviewer compares it with the private notes. A failed draft gets one fix, then it is held in `drafts/` with the reason in `last-run.md`.
6. Drafts that pass are committed to `feature/blog-<slug>` with `draft: true`. The branch stays local.

## What is enforced, and what is judgement

Enforced by the runner: each role is its own process, limited to a temporary folder with only its inputs, with no shell and only the tools in its role file. The runner does the git work and has no push command. The scan stops if its private denylist is missing.

Judgement: whether a paraphrase or a combination of harmless facts gives too much away. The reviewer looks for that, and it can miss things. Read every draft before pushing, because a pushed branch in this repo is public even without a PR.

## Private folder

`~/.local/share/p2026-content` (or `$P2026_CONTENT_HOME`). It is outside every git repo on purpose, so it is not backed up by git.

| File | What it is |
|---|---|
| `config.json` | Path to the private repo, exported paths, limits |
| `direction.md` | The owner's current priorities. Edit this to steer the team |
| `evidence.md` | What was really done or tested. The reviewer checks first-person claims against it |
| `guardrails.md` | Banned topics and what to generalize |
| `denylist.txt` | Real identifiers, rebuilt on every run |
| `denylist-extra.txt` | Hand-kept additions |
| `roadmap.md`, `radar.md`, `planned.md` | Internal roadmap, technology scan, suggestions for the planned page |
| `briefs/`, `research/`, `drafts/`, `reviews/` | Working files for each article |
| `last-run.md` | What happened in the last run |

Do not describe the contents of `guardrails.md` in this repo. A list of what to hide is itself a leak.

## Running it

```bash
node scripts/content-team/run-cycle.mjs            # skips if the private repo has not changed
node scripts/content-team/run-cycle.mjs --force --briefs 1
node scripts/content-team/run-cycle.mjs --write <slug>    # write from a brief you put in briefs/
node scripts/content-team/run-cycle.mjs --recheck <slug>  # review a held draft again after editing it
node scripts/content-team/privacy-scan.mjs <file>  # scan anything before pushing
```

In Claude Code, `/content-cycle` runs it and summarizes the result. When `maxOpenDrafts` branches are waiting for review, a run only updates the roadmap. Delete branches you do not want.

To run it weekly from cron, use a checkout that stays on `main`:

```cron
0 13 * * 1 PATH=$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin node /path/to/p2026/scripts/content-team/run-cycle.mjs >/dev/null 2>&1
```
