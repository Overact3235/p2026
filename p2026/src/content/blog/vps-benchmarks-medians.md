---
title: "Benchmarking a shared VPS: five runs and the median"
description: "How to benchmark a VPS with Geekbench, 7-Zip and Blender, and read results honestly."
pubDate: 2026-11-05
tags: ["vps", "benchmarks", "self-hosting"]
draft: false
---

This is how to get a performance baseline for a VPS that you can compare against later, for example when you move to a new plan or provider. It uses four free benchmarks, runs each one five times, and compares medians.

Why five runs? On a shared VPS, other tenants use the same physical cores. On mine, the Geekbench 7 multi-core score moved 31% between two runs taken minutes apart. A single run can land anywhere in that range, so on its own it tells you very little.

**Update, December 2026:** I've since run the same tests on a second server. See [how the two compare](/blog/second-vps-benchmark/), including why I had to rerun this one.

## What you'll run

| Benchmark | Measures | Time per run | Results |
|---|---|---|---|
| Geekbench 6 | Single- and multi-core CPU | about 8 min | Uploaded, read online |
| Geekbench 7 | Single- and multi-core CPU, new scale | about 9 min | Uploaded, read online |
| 7-Zip `7z b` | Compression and decompression | about 35 s | Printed locally |
| Blender Benchmark | CPU rendering, three scenes | about 3 min | JSON, locally |

Five runs of everything takes about an hour and 45 minutes. Run the benchmarks on the server's normal load, not on an idle box, and write down what was running. My VPS kept its Minecraft server, n8n and Uptime Kuma running throughout, because that's the load it actually carries.

## Step 1: Record the machine

```bash
lscpu | grep -E 'Model name|^CPU\(s\)|MHz'
nproc
free -h
```

Save the full `lscpu` output next to your results. Don't be surprised if it doesn't name a real CPU. Mine reports `AMD EPYC Processor (with IBPB)`, which is QEMU's generic EPYC model. It hides the host's actual chip from the guest, and Geekbench can't see past it either. Record it as "unknown" rather than guessing.

## Step 2: Install the benchmarks

Everything goes in one working directory:

```bash
mkdir -p ~/bench && cd ~/bench
```

**Geekbench 6 and 7.** Both need an internet connection, because the free editions upload every result to the Geekbench Browser:

```bash
wget https://cdn.geekbench.com/Geekbench-6.7.1-Linux.tar.gz
wget https://cdn.geekbench.com/Geekbench-7.0.0-Linux.tar.gz
tar xf Geekbench-6.7.1-Linux.tar.gz
tar xf Geekbench-7.0.0-Linux.tar.gz
```

Geekbench 7 uses a new scale. Compare its scores only with other Geekbench 7 runs, never with Geekbench 6.

**7-Zip.** On Ubuntu 26.04 it's in the `7zip` package:

```bash
sudo apt install 7zip
```

**Blender Benchmark.** Download the Linux command-line launcher (3.3.0) from Blender's servers. Newer versions are listed on [opendata.blender.org](https://opendata.blender.org).

```bash
wget https://download.blender.org/release/BlenderBenchmark2.0/launcher/benchmark-launcher-cli-3.3.0-linux.tar.gz
tar xf benchmark-launcher-cli-3.3.0-linux.tar.gz
```

On a headless server, Blender also needs a few X11 and GL libraries, even though nothing is drawn on screen. Without them, it fails at "Warming up monster" with `Did not receive Benchmark JSON Data`:

```bash
sudo apt-get install -y libxfixes3 libxi6 libsm6 libice6 libgl1
```

Then download a Blender version and the three standard scenes:

```bash
./benchmark-launcher-cli blender list
./benchmark-launcher-cli blender download 5.2.0
./benchmark-launcher-cli scenes download --blender-version 5.2.0 monster junkshop classroom
```

My results below use Blender 5.2.0. `blender list` shows which other versions the launcher offers. Scores from different Blender versions aren't comparable, so pick one version and keep it for every run you want to compare.

## Step 3: Run everything five times

Save this as `~/bench/bench.sh`. It runs each benchmark five times back to back, keeps one log per run, and writes a summary:

```bash
#!/bin/bash
# Five runs each of Geekbench 6, Geekbench 7, 7-Zip and Blender.
cd ~/bench
S=summary.log; : > "$S"
lscpu > lscpu.txt
for i in 1 2 3 4 5; do
  ./Geekbench-6.7.1-Linux/geekbench6 > gb6-run$i.log 2>&1
  grep -oE 'https://browser.geekbench.com/v6/cpu/[0-9]+$' gb6-run$i.log | sed "s/^/gb6 run$i /" >> "$S"
done
for i in 1 2 3 4 5; do
  ./Geekbench-7.0.0-Linux/geekbench7 > gb7-run$i.log 2>&1
  grep -oE 'https://browser.geekbench.com/v7/cpu/[0-9]+$' gb7-run$i.log | sed "s/^/gb7 run$i /" >> "$S"
done
for i in 1 2 3 4 5; do
  7z b > 7z-run$i.log 2>&1
  echo "7z run$i $(awk '/^Tot:/ {print $NF}' 7z-run$i.log)" >> "$S"
done
for i in 1 2 3 4 5; do
  ./benchmark-launcher-cli benchmark --blender-version 5.2.0 --device-type CPU --json \
    monster junkshop classroom > blender-run$i.json 2> blender-run$i.err
  echo "blender run$i $(grep -oE '"samples_per_minute": *[0-9.]+' blender-run$i.json | tr '\n' ' ')" >> "$S"
done
echo "all done $(date -Is)" >> "$S"
```

Start it so that it survives a dropped SSH session or a closed laptop:

```bash
chmod +x ~/bench/bench.sh
setsid nohup ~/bench/bench.sh > ~/bench/bench.out 2>&1 &
tail -f ~/bench/summary.log
```

Only start it once. If two copies run at the same time, they compete for the same cores and every result is wrong.

## Step 4: Collect the scores

- **Geekbench:** neither free CLI prints scores locally, and Geekbench 7's local export is a paid feature. Open each link in `summary.log` and read the single-core and multi-core scores from the results page.
- **7-Zip:** the summary has the total rating from each run's `Tot:` line, in MIPS. Higher is better.
- **Blender:** the summary has samples per minute for each scene. Compare scene by scene, or add the three together.

If a Geekbench upload fails, that run has no score at all. Five of my Geekbench 6.5.0 runs finished their workloads and then failed to upload with `unknown error (internal code 35)`, which left nothing to read. Check the summary for missing links and re-run those.

## Step 5: Take the median and write down the spread

For five numbers, the median is the middle one once they're sorted. The spread is how far apart the highest and lowest are. This prints both:

```bash
printf '%s\n' 3438 2857 3406 3181 3297 | sort -n |
  awk '{v[NR]=$1} END {printf "median %s, spread %.0f%%\n", v[3], (v[NR]-v[1])/v[1]*100}'
# median 3297, spread 20%
```

Compare medians between machines, never single runs. Keep the spread next to the median. A difference smaller than the spread is probably noise.

## Example: my VPS on Ubuntu 26.04.1

6 vCPU, about 12 GB of RAM, normal load:

| Benchmark | Median | Spread across 5 runs |
|---|---|---|
| Geekbench 6.7.1 single-core | 1000 | 6% |
| Geekbench 6.7.1 multi-core | 3297 | 20% |
| Geekbench 7.0.0 single-core | 941 | 10% |
| Geekbench 7.0.0 multi-core | 3550 | 31% |
| 7-Zip 26.00 total | 19917 MIPS | 23% |
| Blender 5.2.0, three scenes summed | 46.5 samples/min | 16% |

Single-core scores stay fairly tight. Anything that uses every core swings much more. Other tenants are a likely cause, but my Minecraft server was running too. 7-Zip's compression score alone moved 39% between runs.

Here's why one run isn't enough. Months earlier, I ran Geekbench 6 once on the same VPS and got 1056 single-core and 2922 multi-core. Next to these medians, that suggests single-core got worse and multi-core got better. Maybe something changed, maybe not. With one run, there's no way to tell.

## All five runs, charted

Here is every run behind that table. The benchmarks use different units, so each run is shown as a percentage of its own median. The upright line is the median, so it always sits at 100%.

<figure style="margin:1.5rem 0 2rem">
<div aria-hidden="true" style="display:flex;flex-wrap:wrap;gap:0.25rem 1.25rem;margin-bottom:0.75rem;color:var(--ink-muted);font-family:var(--mono);font-size:12px">
<span style="display:inline-flex;align-items:center;gap:0.4rem"><svg width="18" height="18" style="flex:none"><circle cx="9" cy="9" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"></circle></svg>one run</span>
<span style="display:inline-flex;align-items:center;gap:0.4rem"><svg width="18" height="18" style="flex:none"><line x1="9" x2="9" y1="1" y2="17" style="stroke:var(--ink);stroke-width:3"/></svg>median of five (100%)</span>
</div>
<svg width="100%" height="450" role="img" aria-labelledby="runs-t runs-d" style="display:block;font-family:var(--mono);font-size:12px">
<title id="runs-t">Five runs of each benchmark on my VPS, as a percentage of the median</title>
<desc id="runs-d">Geekbench 6 single-core: lowest 96.4%, highest 102.6%. Geekbench 6 multi-core: lowest 86.7%, highest 104.3%. Geekbench 7 single-core: lowest 93.2%, highest 102.2%. Geekbench 7 multi-core: lowest 80.6%, highest 106%. 7-Zip total: lowest 93.2%, highest 114.4%. Blender, three scenes: lowest 91.5%, highest 106.5%.</desc>
<text x="7.7%" y="12" text-anchor="middle" style="fill:var(--ink-muted)">80%</text>
<line x1="7.7%" x2="7.7%" y1="20" y2="450" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="31.2%" y="12" text-anchor="middle" style="fill:var(--ink-muted)">90%</text>
<line x1="31.2%" x2="31.2%" y1="20" y2="450" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="54.7%" y="12" text-anchor="middle" style="fill:var(--ink-muted)">100%</text>
<line x1="54.7%" x2="54.7%" y1="20" y2="450" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="78.2%" y="12" text-anchor="middle" style="fill:var(--ink-muted)">110%</text>
<line x1="78.2%" x2="78.2%" y1="20" y2="450" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="0" y="43" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">Geekbench 6 single-core</text>
<text x="100%" y="43" text-anchor="end" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">spread 6%</text>
<line x1="46.24%" x2="60.81%" y1="68" y2="68" style="stroke:var(--ink-muted);stroke-width:1"/>
<line x1="54.7%" x2="54.7%" y1="54" y2="82" style="stroke:var(--ink);stroke-width:3"/>
<circle cx="54.7%" cy="68" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 5: 1000, 100.0% of the median</title></circle>
<circle cx="57.05%" cy="57" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 3: 1010, 101.0% of the median</title></circle>
<circle cx="60.81%" cy="68" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 1: 1026, 102.6% of the median</title></circle>
<circle cx="47.41%" cy="68" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 2: 969, 96.9% of the median</title></circle>
<circle cx="46.24%" cy="57" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 4: 964, 96.4% of the median</title></circle>
<text x="46.24%" y="95" text-anchor="middle" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">96%</text>
<text x="60.81%" y="95" text-anchor="middle" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">103%</text>
<text x="0" y="113" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">Geekbench 6 multi-core</text>
<text x="100%" y="113" text-anchor="end" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">spread 20%</text>
<line x1="23.34%" x2="64.75%" y1="138" y2="138" style="stroke:var(--ink-muted);stroke-width:1"/>
<line x1="54.7%" x2="54.7%" y1="124" y2="152" style="stroke:var(--ink);stroke-width:3"/>
<circle cx="54.7%" cy="138" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 5: 3297, 100.0% of the median</title></circle>
<circle cx="62.47%" cy="138" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 3: 3406, 103.3% of the median</title></circle>
<circle cx="46.43%" cy="138" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 4: 3181, 96.5% of the median</title></circle>
<circle cx="64.75%" cy="127" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 1: 3438, 104.3% of the median</title></circle>
<circle cx="23.34%" cy="138" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 2: 2857, 86.7% of the median</title></circle>
<text x="23.34%" y="165" text-anchor="middle" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">87%</text>
<text x="64.75%" y="165" text-anchor="middle" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">104%</text>
<text x="0" y="183" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">Geekbench 7 single-core</text>
<text x="100%" y="183" text-anchor="end" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">spread 10%</text>
<line x1="38.72%" x2="59.94%" y1="208" y2="208" style="stroke:var(--ink-muted);stroke-width:1"/>
<line x1="54.7%" x2="54.7%" y1="194" y2="222" style="stroke:var(--ink);stroke-width:3"/>
<circle cx="54.7%" cy="208" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 5: 941, 100.0% of the median</title></circle>
<circle cx="53.95%" cy="197" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 4: 938, 99.7% of the median</title></circle>
<circle cx="58.2%" cy="197" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 3: 955, 101.5% of the median</title></circle>
<circle cx="59.94%" cy="208" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 1: 962, 102.2% of the median</title></circle>
<circle cx="38.72%" cy="208" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 2: 877, 93.2% of the median</title></circle>
<text x="38.72%" y="235" text-anchor="middle" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">93%</text>
<text x="59.94%" y="235" text-anchor="middle" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">102%</text>
<text x="0" y="253" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">Geekbench 7 multi-core</text>
<text x="100%" y="253" text-anchor="end" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">spread 31%</text>
<line x1="9.22%" x2="68.8%" y1="278" y2="278" style="stroke:var(--ink-muted);stroke-width:1"/>
<line x1="54.7%" x2="54.7%" y1="264" y2="292" style="stroke:var(--ink);stroke-width:3"/>
<circle cx="54.7%" cy="278" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 4: 3550, 100.0% of the median</title></circle>
<circle cx="62.05%" cy="278" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 2: 3661, 103.1% of the median</title></circle>
<circle cx="68.8%" cy="278" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 5: 3763, 106.0% of the median</title></circle>
<circle cx="22.06%" cy="278" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 3: 3057, 86.1% of the median</title></circle>
<circle cx="9.22%" cy="278" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 1: 2863, 80.6% of the median</title></circle>
<text x="9.22%" y="305" text-anchor="middle" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">81%</text>
<text x="68.8%" y="305" text-anchor="middle" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">106%</text>
<text x="0" y="323" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">7-Zip total</text>
<text x="100%" y="323" text-anchor="end" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">spread 23%</text>
<line x1="38.68%" x2="88.55%" y1="348" y2="348" style="stroke:var(--ink-muted);stroke-width:1"/>
<line x1="54.7%" x2="54.7%" y1="334" y2="362" style="stroke:var(--ink);stroke-width:3"/>
<circle cx="54.7%" cy="348" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 2: 19917 MIPS, 100.0% of the median</title></circle>
<circle cx="55.22%" cy="337" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 4: 19961 MIPS, 100.2% of the median</title></circle>
<circle cx="43.57%" cy="348" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 1: 18974 MIPS, 95.3% of the median</title></circle>
<circle cx="38.68%" cy="348" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 3: 18559 MIPS, 93.2% of the median</title></circle>
<circle cx="88.55%" cy="348" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 5: 22786 MIPS, 114.4% of the median</title></circle>
<text x="38.68%" y="375" text-anchor="middle" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">93%</text>
<text x="88.55%" y="375" text-anchor="middle" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">114%</text>
<text x="0" y="393" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">Blender, three scenes</text>
<text x="100%" y="393" text-anchor="end" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">spread 16%</text>
<line x1="34.64%" x2="69.86%" y1="418" y2="418" style="stroke:var(--ink-muted);stroke-width:1"/>
<line x1="54.7%" x2="54.7%" y1="404" y2="432" style="stroke:var(--ink);stroke-width:3"/>
<circle cx="54.7%" cy="418" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 2: 46.50 samples/min, 100.0% of the median</title></circle>
<circle cx="57.53%" cy="407" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 5: 47.06 samples/min, 101.2% of the median</title></circle>
<circle cx="44.44%" cy="418" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 4: 44.47 samples/min, 95.6% of the median</title></circle>
<circle cx="69.86%" cy="418" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 1: 49.50 samples/min, 106.5% of the median</title></circle>
<circle cx="34.64%" cy="418" r="5" style="fill:var(--amber);stroke:var(--bg);stroke-width:1.5"><title>Run 3: 42.53 samples/min, 91.5% of the median</title></circle>
<text x="34.64%" y="445" text-anchor="middle" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">91%</text>
<text x="69.86%" y="445" text-anchor="middle" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">106%</text>
</svg>
<figcaption style="margin-top:0.75rem;font-size:0.9rem;line-height:1.6;color:var(--ink-muted)">Five runs of each benchmark on my VPS, each as a percentage of that benchmark's median. Labels under the dots are the lowest and highest run. Spread is the same as in the table above: highest minus lowest, divided by lowest. Dots that would overlap are nudged up or down.</figcaption>
<details style="margin-top:0.75rem">
<summary style="cursor:pointer;color:var(--ink-muted);font-family:var(--mono);font-size:0.8rem">All five runs as numbers</summary>
<div role="region" aria-label="All five runs as numbers" tabindex="0" style="overflow-x:auto;margin-top:0.5rem">
<table style="font-size:0.85rem">
<thead><tr><th scope="col">Benchmark</th><th scope="col">Run 1</th><th scope="col">Run 2</th><th scope="col">Run 3</th><th scope="col">Run 4</th><th scope="col">Run 5</th><th scope="col">Median</th></tr></thead>
<tbody>
<tr><th scope="row">Geekbench 6 single-core</th><td>1026</td><td>969</td><td>1010</td><td>964</td><td>1000</td><td>1000</td></tr>
<tr><th scope="row">Geekbench 6 multi-core</th><td>3438</td><td>2857</td><td>3406</td><td>3181</td><td>3297</td><td>3297</td></tr>
<tr><th scope="row">Geekbench 7 single-core</th><td>962</td><td>877</td><td>955</td><td>938</td><td>941</td><td>941</td></tr>
<tr><th scope="row">Geekbench 7 multi-core</th><td>2863</td><td>3661</td><td>3057</td><td>3550</td><td>3763</td><td>3550</td></tr>
<tr><th scope="row">7-Zip total, MIPS</th><td>18974</td><td>19917</td><td>18559</td><td>19961</td><td>22786</td><td>19917</td></tr>
<tr><th scope="row">Blender, three scenes, samples/min</th><td>49.50</td><td>46.50</td><td>42.53</td><td>44.47</td><td>47.06</td><td>46.50</td></tr>
</tbody>
</table>
</div>
</details>
</figure>

Look at Geekbench 7 multi-core. The lowest run is 81% of the median and the highest is 106%. Same server, same script. With one run, I could have ended up with either number.

## Next to other systems

This is roughly where my Geekbench 6 scores sit next to other VPSes. I didn't run the others. They're public community runs on vpsbenchmarks.com, from other people, in other regions, under other loads, on other dates and with other Geekbench 6 versions.

That means it isn't a like-for-like comparison. My VPS is a median of five runs. The others are just what was published, and I don't know their spread. Use it as a rough guide only.

Multi-core scores depend on how many vCPUs a system has, so check the count before you compare. I left Geekbench 7 out because its scores can't be compared with Geekbench 6.

<figure style="margin:1.5rem 0 2rem">
<div aria-hidden="true" style="display:flex;flex-wrap:wrap;gap:0.25rem 1.25rem;margin-bottom:0.75rem;color:var(--ink-muted);font-family:var(--mono);font-size:12px">
<span style="display:inline-flex;align-items:center;gap:0.4rem"><svg width="18" height="18" style="flex:none"><rect x="1" y="4" width="16" height="10" style="fill:var(--amber)"></rect><line x1="9" x2="9" y1="1" y2="17" style="stroke:var(--ink);stroke-width:3"/></svg>my VPS: five-run range and median</span>
<span style="display:inline-flex;align-items:center;gap:0.4rem"><svg width="18" height="18" style="flex:none"><circle cx="9" cy="9" r="5" style="fill:var(--bg);stroke:var(--ink-muted);stroke-width:2"></circle></svg>published result</span>
</div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr));gap:2rem">
<svg width="100%" height="352" role="img" aria-labelledby="sys-single-t sys-single-d" style="display:block;font-family:var(--mono);font-size:12px">
<title id="sys-single-t">Geekbench 6 single-core: my VPS and published results</title>
<desc id="sys-single-d">My VPS, 6 vCPU: median of five 1000, range 964 to 1026. Published results from other people: EPYC Zen 4, 2 vCPU: 1976; EPYC Zen 4, 4 vCPU: 1621; EPYC Zen 4, 8 vCPU: 1933; EPYC Zen 5, 8 vCPU: 1746; Generic Haswell-type vCPU, 8 vCPU: 787. Rough guide only.</desc>
<text x="0" y="12" text-anchor="start" style="fill:var(--ink);font-weight:500">Geekbench 6 single-core</text>
<text x="3%" y="32" text-anchor="middle" style="fill:var(--ink-muted)">0</text>
<line x1="3%" x2="3%" y1="38" y2="352" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="25.38%" y="32" text-anchor="middle" style="fill:var(--ink-muted)">500</text>
<line x1="25.38%" x2="25.38%" y1="38" y2="352" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="47.76%" y="32" text-anchor="middle" style="fill:var(--ink-muted)">1000</text>
<line x1="47.76%" x2="47.76%" y1="38" y2="352" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="70.14%" y="32" text-anchor="middle" style="fill:var(--ink-muted)">1500</text>
<line x1="70.14%" x2="70.14%" y1="38" y2="352" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="92.52%" y="32" text-anchor="middle" style="fill:var(--ink-muted)">2000</text>
<line x1="92.52%" x2="92.52%" y1="38" y2="352" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="0" y="56" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">My VPS, 6 vCPU</text>
<text x="100%" y="56" text-anchor="end" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">1000 (964–1026)</text>
<rect x="46.15%" y="67" width="2.78%" height="10" style="fill:var(--amber)"><title>Range of my five runs: 964–1026</title></rect>
<line x1="47.76%" x2="47.76%" y1="63" y2="81" style="stroke:var(--ink);stroke-width:3"/>
<line x1="0" x2="100%" y1="92" y2="92" style="stroke:var(--ink-muted);stroke-width:1"/>
<text x="0" y="108" text-anchor="start" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">Other people's published results:</text>
<text x="0" y="130" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">EPYC Zen 4, 2 vCPU</text>
<text x="100%" y="130" text-anchor="end" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">1976</text>
<circle cx="91.45%" cy="146" r="5" style="fill:var(--bg);stroke:var(--ink-muted);stroke-width:2"><title>EPYC Zen 4, 2 vCPU, published result: 1976</title></circle>
<text x="0" y="176" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">EPYC Zen 4, 4 vCPU</text>
<text x="100%" y="176" text-anchor="end" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">1621</text>
<circle cx="75.56%" cy="192" r="5" style="fill:var(--bg);stroke:var(--ink-muted);stroke-width:2"><title>EPYC Zen 4, 4 vCPU, published result: 1621</title></circle>
<text x="0" y="222" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">EPYC Zen 4, 8 vCPU</text>
<text x="100%" y="222" text-anchor="end" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">1933</text>
<circle cx="89.52%" cy="238" r="5" style="fill:var(--bg);stroke:var(--ink-muted);stroke-width:2"><title>EPYC Zen 4, 8 vCPU, published result: 1933</title></circle>
<text x="0" y="268" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">EPYC Zen 5, 8 vCPU</text>
<text x="100%" y="268" text-anchor="end" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">1746</text>
<circle cx="81.15%" cy="284" r="5" style="fill:var(--bg);stroke:var(--ink-muted);stroke-width:2"><title>EPYC Zen 5, 8 vCPU, published result: 1746</title></circle>
<text x="0" y="314" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">Haswell-type, 8 vCPU</text>
<text x="100%" y="314" text-anchor="end" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">787</text>
<circle cx="38.23%" cy="330" r="5" style="fill:var(--bg);stroke:var(--ink-muted);stroke-width:2"><title>Generic Haswell-type vCPU, 8 vCPU, published result: 787</title></circle>
</svg>
<svg width="100%" height="352" role="img" aria-labelledby="sys-multi-t sys-multi-d" style="display:block;font-family:var(--mono);font-size:12px">
<title id="sys-multi-t">Geekbench 6 multi-core: my VPS and published results</title>
<desc id="sys-multi-d">My VPS, 6 vCPU: median of five 3297, range 2857 to 3438. Published results from other people: EPYC Zen 4, 2 vCPU: 3583; EPYC Zen 4, 4 vCPU: 4821; EPYC Zen 4, 8 vCPU: 9650; EPYC Zen 5, 8 vCPU: 8483; Generic Haswell-type vCPU, 8 vCPU: 3937. Rough guide only.</desc>
<text x="0" y="12" text-anchor="start" style="fill:var(--ink);font-weight:500">Geekbench 6 multi-core</text>
<text x="3%" y="32" text-anchor="middle" style="fill:var(--ink-muted)">0</text>
<line x1="3%" x2="3%" y1="38" y2="352" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="25.38%" y="32" text-anchor="middle" style="fill:var(--ink-muted)">2500</text>
<line x1="25.38%" x2="25.38%" y1="38" y2="352" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="47.76%" y="32" text-anchor="middle" style="fill:var(--ink-muted)">5000</text>
<line x1="47.76%" x2="47.76%" y1="38" y2="352" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="70.14%" y="32" text-anchor="middle" style="fill:var(--ink-muted)">7500</text>
<line x1="70.14%" x2="70.14%" y1="38" y2="352" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="92.52%" y="32" text-anchor="middle" style="fill:var(--ink-muted)">10000</text>
<line x1="92.52%" x2="92.52%" y1="38" y2="352" style="stroke:var(--rule);stroke-width:1;opacity:0.6"/>
<text x="0" y="56" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">My VPS, 6 vCPU</text>
<text x="100%" y="56" text-anchor="end" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">3297 (2857–3438)</text>
<rect x="28.58%" y="67" width="5.2%" height="10" style="fill:var(--amber)"><title>Range of my five runs: 2857–3438</title></rect>
<line x1="32.52%" x2="32.52%" y1="63" y2="81" style="stroke:var(--ink);stroke-width:3"/>
<line x1="0" x2="100%" y1="92" y2="92" style="stroke:var(--ink-muted);stroke-width:1"/>
<text x="0" y="108" text-anchor="start" style="fill:var(--ink-muted);stroke:var(--bg);stroke-width:4;paint-order:stroke">Other people's published results:</text>
<text x="0" y="130" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">EPYC Zen 4, 2 vCPU</text>
<text x="100%" y="130" text-anchor="end" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">3583</text>
<circle cx="35.08%" cy="146" r="5" style="fill:var(--bg);stroke:var(--ink-muted);stroke-width:2"><title>EPYC Zen 4, 2 vCPU, published result: 3583</title></circle>
<text x="0" y="176" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">EPYC Zen 4, 4 vCPU</text>
<text x="100%" y="176" text-anchor="end" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">4821</text>
<circle cx="46.16%" cy="192" r="5" style="fill:var(--bg);stroke:var(--ink-muted);stroke-width:2"><title>EPYC Zen 4, 4 vCPU, published result: 4821</title></circle>
<text x="0" y="222" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">EPYC Zen 4, 8 vCPU</text>
<text x="100%" y="222" text-anchor="end" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">9650</text>
<circle cx="89.39%" cy="238" r="5" style="fill:var(--bg);stroke:var(--ink-muted);stroke-width:2"><title>EPYC Zen 4, 8 vCPU, published result: 9650</title></circle>
<text x="0" y="268" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">EPYC Zen 5, 8 vCPU</text>
<text x="100%" y="268" text-anchor="end" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">8483</text>
<circle cx="78.94%" cy="284" r="5" style="fill:var(--bg);stroke:var(--ink-muted);stroke-width:2"><title>EPYC Zen 5, 8 vCPU, published result: 8483</title></circle>
<text x="0" y="314" text-anchor="start" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">Haswell-type, 8 vCPU</text>
<text x="100%" y="314" text-anchor="end" style="fill:var(--ink);stroke:var(--bg);stroke-width:4;paint-order:stroke">3937</text>
<circle cx="38.25%" cy="330" r="5" style="fill:var(--bg);stroke:var(--ink-muted);stroke-width:2"><title>Generic Haswell-type vCPU, 8 vCPU, published result: 3937</title></circle>
</svg>
</div>
<figcaption style="margin-top:0.75rem;font-size:0.9rem;line-height:1.6;color:var(--ink-muted)">Rough guide only, not a ranking. My VPS is a median of five runs. The rest are public community runs on vpsbenchmarks.com, from other people, regions, loads, dates and Geekbench 6 versions. After mine, systems are in order of vCPU count. The two panels use different scales.</figcaption>
<details style="margin-top:0.75rem">
<summary style="cursor:pointer;color:var(--ink-muted);font-family:var(--mono);font-size:0.8rem">These scores as numbers</summary>
<div role="region" aria-label="These scores as numbers" tabindex="0" style="overflow-x:auto;margin-top:0.5rem">
<table style="font-size:0.85rem">
<thead><tr><th scope="col">System</th><th scope="col">vCPU</th><th scope="col">RAM</th><th scope="col">Single-core</th><th scope="col">Multi-core</th><th scope="col">What it is</th></tr></thead>
<tbody>
<tr><th scope="row">My VPS</th><td>6</td><td>about 12 GB</td><td>1000 (964–1026)</td><td>3297 (2857–3438)</td><td>Median of five (range)</td></tr>
<tr><th scope="row">EPYC Zen 4</th><td>2</td><td>8 GB</td><td>1976</td><td>3583</td><td>Published result, Apr 2026</td></tr>
<tr><th scope="row">EPYC Zen 4</th><td>4</td><td>16 GB</td><td>1621</td><td>4821</td><td>Published result, Aug 2026</td></tr>
<tr><th scope="row">EPYC Zen 4</th><td>8</td><td>32 GB</td><td>1933</td><td>9650</td><td>Published result, Nov 2025</td></tr>
<tr><th scope="row">EPYC Zen 5</th><td>8</td><td>16 GB</td><td>1746</td><td>8483</td><td>Published result, Jul 2026</td></tr>
<tr><th scope="row">Generic Haswell-type vCPU</th><td>8</td><td>24 GB</td><td>787</td><td>3937</td><td>Published result, Dec 2025</td></tr>
</tbody>
</table>
</div>
</details>
</figure>

## Keep the raw data

Keep the logs, `lscpu.txt`, `summary.log` and the script together, ideally in a repo. When you move to a new server, run the same script there and compare medians against these.
