---
title: "Making a home project other people can check"
description: "Two templates for a home project others can check, and what to leave out."
pubDate: 2026-12-29
tags: ["documentation", "build-in-public", "open-source"]
draft: false
---

To make a home project checkable, publish the exact steps, the raw numbers and the reasons behind your choices. When I [benchmarked a VPS](/blog/vps-benchmarks-medians/), that meant five runs of each test, with the medians and their spread.

Below are two templates to copy, and a list of what to leave out.

## A measured comparison

Geekbench 7 multi-core moved 31% between runs in that benchmark. A single score would have hidden it. Changing two things at once is just as bad as running once, because you can't say which one mattered.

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

## A decision record

An architectural decision record, or ADR, [captures a single decision and its rationale](https://adr.github.io/). Date it, name the options you rejected, and admit the downsides.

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

Here's a short one: "We will release every change as a patch version, because this is a website and nobody depends on its API. Harder: the version number no longer tells you how big a change was." That's [this site's actual rule](/blog/github-actions-semver/), squeezed into two sentences.

Write it when you decide, not months later when the choice looks obvious. If you change your mind, keep the old record, mark it superseded, and link to the new one.

## A failure write-up

Google's SRE book describes a [postmortem](https://sre.google/sre-book/postmortem-culture/) as a written record of an incident, its impact, the actions taken, the root causes and the follow-ups.

You don't have to wait for an outage. Break something on purpose in a test environment, and write down what you expect before you look. In December I ran [a Kubernetes failure rehearsal](/blog/kubernetes-quorum-test/). An outline as short as this is enough:

```markdown
- What I broke:
- What I expected:
- What happened, with timestamps:
- How I confirmed it had recovered:
- What I will change:
```

If the story ends at "I restarted it and it worked", you have a fix without a cause. If you never found the cause, say so. And label a rehearsal as a rehearsal, never as a production incident.

## What to leave out

People need your method to check your work. They don't need a map of your network. Leave out:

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

If AI did part of the work, say which part, and what you checked yourself. On this site, agents draft articles under my direction, and new drafts go through an automated privacy scan before they're published. "I tested" can mean a test the agents ran. The [about page](/about/#ai-heading) has the details.

For a single script, a useful note is specific: "An AI tool drafted this script. I ran it on a clean virtual machine, and the output is below." Only write that if you did it. "AI-assisted" on its own tells the reader nothing about what was tested.
