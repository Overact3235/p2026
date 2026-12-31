---
title: "Six cores or four: which VPS is faster?"
description: "Two servers, the same tests on the same day, and a different winner for each job."
pubDate: 2026-12-30
tags: ["vps", "benchmarks", "self-hosting"]
draft: false
---

My second VPS has four cores and my first has six. I ran the same tests on both on the same day. The six-core server won at rendering, and the other all-core tests were close. The four-core one was clearly faster on a single core and at running local AI models.

**Correction, December 31, 2026:** this post first said the second server had a newer processor. It doesn't. The first server hides its processor's name, and a closer look showed that both are the same generation. [How I found out](#the-hidden-processor) is below.

So "which VPS is faster?" has no single answer here. It depends on whether your work can use every core.

## The two servers

| | First VPS | Second VPS |
|---|---|---|
| Virtual cores | 6 | 4 |
| Memory | 12 GB | 16 GB |
| Processor | Name hidden, but Zen 4 or later | AMD EPYC, Zen 4 |
| AI-friendly instructions (AVX-512) available | No, switched off by the host | Yes |

I [benchmarked the first one in November](/blog/vps-benchmarks-medians/), before I had the second. That post has the full method and script: five runs of each test, compared by median.

## A fair comparison needed a rerun

My first idea was to compare the new server with November's numbers. That would have given the wrong answer.

In November, the first VPS was running a Minecraft server. The second was nearly idle. So I stopped Minecraft, with nobody online, and ran everything again.

| First VPS, median of five | November, Minecraft running | December, Minecraft stopped |
|---|---|---|
| 7-Zip | 19,917 MIPS | 24,754 MIPS |
| Blender, three scenes added up | 46.5 samples/min | 53.4 samples/min |
| Geekbench 6.7.1 single-core | 1000 | 1185 |
| Geekbench 6.7.1 multi-core | 3297 | 4478 |
| Geekbench 7.0.0 single-core | 941 | 1077 |
| Geekbench 7.0.0 multi-core | 3550 | 5250 |

That's between 14% and 48% higher. Against the November figures, the second server would have looked 20% faster at 7-Zip. Against the December ones, it's 3% slower.

I can't say Minecraft caused all of that. The tests ran eight weeks apart, and other customers on the same hardware may have been quieter. But it's a good reason not to compare a busy server with an idle one.

## All cores working: six cores hold up

Both servers, same day, median of five. Higher is better. The spread is the gap between the highest and lowest run, as a share of the lowest.

| Test | First VPS, 6 cores | Second VPS, 4 cores |
|---|---|---|
| 7-Zip 26.00 | 24,754 MIPS (spread 16%) | 23,950 MIPS (spread 13%) |
| Geekbench 6.7.1 multi-core | 4478 (spread 18%) | 4421 (spread 11%) |
| Geekbench 7.0.0 multi-core | 5250 (spread 12%) | 4903 (spread 5%) |
| Blender 5.2.0, three scenes added up | 53.4 samples/min (spread 5%) | 45.6 samples/min (spread 8%) |

The gaps in 7-Zip (3%) and Geekbench 6 (1%) are well inside the spread, so I'd call both a tie. Geekbench 7 gives the first server a 7% lead, though the two sets of runs overlap. Blender is a clear win: the slowest run on the first server beat the fastest run on the second.

Divide by the number of cores and the picture flips. The second server did 45% more 7-Zip work and 28% more Blender work per core. That's a rough measure, since a virtual core isn't always a whole physical one.

## One core working: the second server wins

| Test | First VPS | Second VPS |
|---|---|---|
| Geekbench 6.7.1 single-core | 1185 (spread 9%) | 1463 (spread 3%) |
| Geekbench 7.0.0 single-core | 1077 (spread 5%) | 1360 (spread 5%) |

That's 23% faster in Geekbench 6 and 26% in Geekbench 7. In both, the slowest run on the second server beat the fastest on the first. The two versions use different scales, so only compare scores along a row. This matters for work that can't be split up, which includes a lot of everyday server software.

The Geekbench 6 score is still low for this kind of processor. The published Zen 4 results in [my November post](/blog/vps-benchmarks-medians/) range from 1621 to 1976. I don't know why mine is lower. On a shared server, the usual suspects are busy neighbours and lower clock speeds when the whole machine is loaded.

## Local AI: the second server wins again

I also ran two sizes of the same language model, Qwen3.5 in 4B and 9B, with llama.cpp. "Reading" is taking in your prompt and "writing" is producing the answer. Each server used all its cores.

| Test, tokens per second | First VPS | Second VPS | Second is faster by |
|---|---|---|---|
| 4B, reading | 46.8 | 62.4 | 33% |
| 4B, reading, repacking off | 55.5 | 93.3 | 68% |
| 4B, writing | 11.8 | 15.5 | 31% |
| 9B, reading | 24.5 | 34.7 | 42% |
| 9B, reading, repacking off | 28.5 | 55.2 | 94% |
| 9B, writing | 6.8 | 9.2 | 35% |

Four cores beat six in every row. The extra AVX-512 instructions are a likely reason for the reading speeds, and memory speed usually matters most for writing. I didn't test either cause on its own.

The "repacking off" rows use a llama.cpp setting I [tested earlier on another machine](/blog/local-llm-setting-test/). Turning it off made reading faster on both of these servers too, and much more so on the second one. Writing got a little slower, so it suits long prompts with short answers.

## A zero that doesn't mean much

I logged CPU steal during every run. That's the share of time your server wanted the processor and the host gave it to someone else.

The second VPS reported between 0.4% and 6.2%. The two 7-Zip runs with the most steal were also its two slowest.

The first VPS reported exactly 0% in every run, even though its 7-Zip results still moved by 16%. A provider can leave steal unreported, so a zero may only mean you can't see it. The spread between runs tells you more.

## The hidden processor

The first server reports a generic name that looks like a chip from 2017. I took that as a hint that the hardware was old. It was only a label.

A host can hide a processor's name and features from you, but many instructions still run if you try them. So I wrote a small test that tries instructions introduced with each generation, and checked it on two machines I knew were Zen 4.

| Check | First VPS | Second VPS |
|---|---|---|
| Instruction added in Zen 3 (VAES) | Runs | Runs |
| Instruction added in Zen 4 (GFNI) | Runs | Runs |
| Clock speed during the test | 3.55 GHz | 3.69 GHz |

So the first server is on Zen 4 hardware or later. I can't tell if it was in November, because I didn't run this check then.

That changes how I read the results. The gap per core isn't about age. More likely reasons are how busy each machine is, the small difference in clock speed, and which features the host lets you use.

## Which one I'd use for what

- **Work that uses every core**, such as rendering or compressing large files: the six-core server, or a tie.
- **Work that runs on one core at a time:** the second server.
- **Local AI models:** the second server, by a clear margin.
- **Several small services at once:** either. Memory is more likely to run out first, and the second one has more.

If you're choosing a VPS, don't stop at the core count or the processor's name. Run something close to your real work on both, on the same day, under the same load.

## What this doesn't show

- **It's one server of each kind.** Another customer's server on the same plan could land on busier hardware.
- **The first server wasn't empty.** Its other small services kept running, though they used very little.
- **It's a single evening.** I'd want runs on other days before trusting small differences.
- **I didn't compare disk or network speed.** For many websites, those matter more than any of this.
