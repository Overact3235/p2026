---
title: "Badges say you passed. Repos show your work"
description: "Five ways to turn a home project into proof that other people can check."
pubDate: 2026-12-29
tags: ["documentation", "build-in-public", "open-source"]
draft: false
---

To turn a home project into proof, publish something a stranger can check without trusting you. That means the exact steps, the raw numbers, the reason behind a choice, or a change someone else reviewed.

A badge is useful for something different. It says an issuer tested you on a set syllabus. It doesn't show what you built, what broke, or what you did next. A repo can, but only if you leave enough in it for someone to follow.

Here are five kinds of proof, with two templates to copy.

## 1. A reproducible setup

**What makes it checkable:** someone can start from nothing, run your commands and get the result you described. Pin versions, commit the lockfile, and say what success looks like.

**Small example:** for a Node project with a `package-lock.json` and a build script, test your own instructions from a fresh clone:

```bash
workdir="$(mktemp -d)"
git clone https://github.com/youruser/yourproject.git "$workdir"
cd "$workdir"
npm ci
npm run build && echo "build OK"
```

You should see `build OK` at the end. [`npm ci`](https://docs.npmjs.com/cli/v11/commands/npm-ci) suits this because it stops with an error if the lockfile and `package.json` disagree, instead of quietly updating the lockfile.

This site runs a similar check for me: GitHub Actions builds and deploys it on every merge, and [releases are cut automatically](/blog/github-actions-semver/).

**How it goes wrong:** it only works on your machine. There's a package you installed months ago, or a config file you never committed. A fresh clone catches missing files. A fresh virtual machine or container also catches missing packages.

## 2. A measured comparison

**What makes it checkable:** the method, the raw results and the limits are published next to the conclusion.

**Small example:** I [benchmarked a VPS](/blog/vps-benchmarks-medians/) with five runs of each test and published the medians with their spread. Geekbench 7 multi-core moved 31% between runs. A single score would have hidden that.

**How it goes wrong:** one run, a bar chart, and "X is faster". Changing two things at once is just as bad, because you can't say which one mattered.

Copy this for your next benchmark:

```markdown
# Benchmark: <what is being compared>

- Date: YYYY-MM-DD
- Question: <one sentence this test should answer>
- What changed: <the single difference between A and B>
- What stayed the same: <OS, versions, settings, load>

## Method
- Tool and version:
- Exact command:
- Runs per option:
- Runs discarded, and why:

## Results
| Option | Median | Lowest | Highest | Runs |
|---|---|---|---|---|
| A | | | | |
| B | | | | |

Raw output: <link to the logs>

## What this shows
<one or two sentences>

## What this does not show
<untested cases, noise, anything you could not control>
```

Fill in the question before you run anything. It's harder to talk yourself into a result that way.

## 3. A decision record

**What makes it checkable:** it's dated, it names the options you rejected, and it admits the downsides. An architectural decision record, or ADR, [captures a single decision and its rationale](https://adr.github.io/).

The format most people start from is [Michael Nygard's 2011 post](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions): title, context, decision, status, consequences. He suggests one to two pages, and listing all the consequences, not only the good ones. I've added two fields below: options and a trigger to revisit.

```markdown
# ADR 001: <short noun phrase>

- Date: YYYY-MM-DD
- Status: Proposed | Accepted | Superseded by ADR NNN

## Context
<the problem and the constraints, stated neutrally>

## Options considered
- <option A>: <main reason for and against>
- <option B>: <main reason for and against>

## Decision
We will <do this>, because <reason>.

## Consequences
- Easier:
- Harder:
- Accepted risk:

## Revisit when
<the event or number that would change this decision>
```

**Small example:** "We will release every change as a patch version, because this is a website and nobody depends on its API. Harder: the version number no longer tells you how big a change was." That's this site's actual rule, squeezed into two sentences.

**How it goes wrong:** it's written months later to make the choice look obvious. Or it's edited when you change your mind. Keep the old record, mark it superseded, and link to the new one.

## 4. A failure write-up

**What makes it checkable:** a timeline, the evidence (logs, commands, output), the cause, and the fix. Google's SRE book describes a [postmortem](https://sre.google/sre-book/postmortem-culture/) as a written record of an incident, its impact, the actions taken, the root causes and the follow-ups.

**Small example:** you don't have to wait for an outage. Break something on purpose in a test environment and write down what you expected before you look. In December I ran a Kubernetes failure rehearsal and recorded it with its method, raw data and limits. An outline as short as this is enough:

```markdown
- What I broke:
- What I expected:
- What happened, with timestamps:
- How I confirmed it had recovered:
- What I will change:
```

**How it goes wrong:** the story ends at "I restarted it and it worked". That's a fix without a cause. If you never found the cause, say so. And label a rehearsal as a rehearsal, never as a production incident.

## 5. A small open source contribution

**What makes it checkable:** it's public, and somebody else decided whether to accept it. The discussion is often worth more than the diff.

**Small example:** follow a project's install guide, find the step that no longer works, and fix it. GitHub suggests looking for the [`good first issue` and `help wanted` labels](https://docs.github.com/en/get-started/exploring-projects-on-github/finding-ways-to-contribute-to-open-source-on-github). Read the project's contributing docs [before opening anything](https://opensource.guide/how-to-contribute/).

**How it goes wrong:** drive-by pull requests nobody asked for, sent to collect a merged count. Maintainers have to read those. One fix for a problem you actually hit is better than ten reworded sentences.

## Make it easy to check

- **Link to a commit, not a branch.** Press `y` while viewing a file on GitHub to get a [permanent link](https://docs.github.com/en/repositories/working-with-files/using-files/getting-permanent-links-to-files) to that exact version.
- **Add a license if you want people to reuse it.** Without one, [default copyright applies](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository), and nobody may reproduce or build on your work.
- **Put the limits near the top.** "Tested on one machine, one afternoon" makes the rest easier to believe.

## What to leave out

Proof needs your method. It doesn't need a map of your network. Leave out:

- passwords, tokens, keys and `.env` files
- real IP addresses, hostnames, usernames and internal domains
- which security controls you run, and which gaps you haven't closed
- screenshots with browser tabs, account names or notifications in view
- anything about other people who use your systems

Use `example.com` and `192.168.1.0/24` as stand-ins, and say that you did.

Git history counts as published too. List every name and email address in yours before you make a repo public:

```bash
git log --all --format='%an <%ae>%n%cn <%ce>' | sort -u
```

If a personal address shows up, GitHub can give you a [`noreply` address](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address) for future commits. Changing it doesn't alter old ones.

If a secret has already been pushed, [revoke or rotate it first](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository). Rewriting history can't remove it from other people's clones.

## Be plain about AI help

If AI did part of the work, say which part, and what you checked yourself. On this site, agents draft articles, drafts go through an automated privacy scan, and a human approves everything that gets published.

A useful note is specific: "An AI tool drafted this script. I ran it on a clean virtual machine, and the output is below." Only write that if you did it. "AI-assisted" on its own tells the reader nothing about what was tested.

A good test for any of this: could you explain each line, and what would happen without it? If not, you've found the next thing to learn.

## Start with one

Pick something you've already built. Clone it into an empty directory, follow your own README, and fix the first step that fails. That fix is your first piece of proof.
