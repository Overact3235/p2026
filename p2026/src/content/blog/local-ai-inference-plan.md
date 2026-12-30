---
title: "Estimate local LLM speed on a mini PC"
description: "Estimate tokens per second from memory speed before buying a GPU, plus a test plan."
pubDate: 2026-11-25
tags: ["local-ai", "self-hosting", "benchmarks"]
project: "local-ai-benchmarks"
topic: "ai"
draft: false
---

Can a mini PC without a graphics card run a useful local LLM, or do you need to buy a GPU first? You can estimate the speed before installing anything, because on a machine like this, memory speed decides how fast a model answers. This post gives you the formula, a way to test it, and a way to decide whether the result is good enough.

**Update, December 2026:** I've now run two tests of my own. One [timed a model on a small server](/blog/local-llm-on-a-small-vps/), and the other [found a default setting that slowed some models down](/blog/local-llm-setting-test/). The rest of this post is the plan as I wrote it in November.

I'm going to try local inference (running a model on your own hardware) soon, and a mini PC is the likely candidate. This is a plan, not a result. None of it is running yet. The closest I've come is running a very small model once with Docker Model Runner on a small VPS without a GPU, to see how the tool works. It answered a prompt and I removed it.

## Estimate tokens per second from memory speed

Models write in tokens, which are short pieces of text. To write each one, the machine reads roughly the whole active model from memory. That gives you an upper limit:

```text
GB/s    = memory speed in MT/s x 8 x channels / 1000
ceiling = GB/s / active model size in GB
```

Here it is for two model files, one of 3.03 GB and one of 5.03 GB. The last row is for your machine.

| Memory | Channels | GB/s | Tokens/s, 3.03 GB | Tokens/s, 5.03 GB |
|---|---|---|---|---|
| DDR4-3200 | 1 | 25.6 | 8.4 | 5.1 |
| DDR4-3200 | 2 | 51.2 | 16.9 | 10.2 |
| DDR5-5600 | 1 | 44.8 | 14.8 | 8.9 |
| DDR5-5600 | 2 | 89.6 | 29.6 | 17.8 |
| *Yours* | | | | |

Real results are lower. In [one published laptop test](https://msf.github.io/blogpost/local-llm-performance-framework13.html), a laptop with dual-channel DDR5-5600 ran the 5.03 GB model on its integrated graphics at 13.41 tokens per second, about 75% of the ceiling.

Mixture-of-experts models bend the rule. They use only part of their weights per token, so they can answer closer to the speed of a small model. They still need the memory of a large one. Context, the text the model keeps in view, takes memory too. Leave room for it and for everything else on the machine.

## Check how many memory modules you have

One module instead of two roughly halves the bandwidth, and so the ceiling. On Linux:

```bash
sudo dmidecode -t 17
```

Look at the `Size` line in each entry. A fitted slot shows a size. An empty one shows `No Module Installed`. The [dmidecode manual](https://manpages.debian.org/testing/dmidecode/dmidecode.8.en.html) warns that this firmware data can be wrong or incomplete, and two modules suggest dual channel without proving it. If it looks odd, check the manufacturer's specification.

## What the estimate leaves out

The ceiling covers writing the answer. You also wait for the model to read your prompt. At 100 tokens per second, a 4,000-token prompt takes 40 seconds before the first word appears. Hidden "thinking" adds more.

Integrated graphics share the same memory, so I expect them to help more with reading a long prompt than with writing the answer. Published tests don't all agree. [One test](https://dev.to/ikkun1222/cpu-only-llm-inference-16-threads-46gb-1j7a) that moved from the processor to integrated graphics found prompts about four times faster and answers about 40% faster. The laptop test above found nearly the reverse in power-saver mode. So measure both.

## How to benchmark llama.cpp and Ollama

llama.cpp and Ollama are both programs that run models on your own machine.

1. **Benchmark first, no chat app.** Run each model on the processor, then on the integrated graphics. One tool for this is [`llama-bench`](https://raw.githubusercontent.com/ggml-org/llama.cpp/master/tools/llama-bench/README.md), which by default reads a 512-token prompt and writes 128 tokens, five times each. For more on repeated runs, see [benchmarking a shared VPS](/blog/vps-benchmarks-medians).
2. **Record speed, memory use and power draw.** The power mode has to stay fixed. In that laptop test, moving from power-saver to performance raised answer speed by about 36%.
3. **Compare llama.cpp and Ollama.** Both need the same model file and the same context size, or the comparison means little. Ollama [bundles llama.cpp](https://github.com/ollama/ollama/releases), so I expect the differences to come mostly from versions and defaults.
4. **Add Open WebUI, a chat page, only if the speed is good enough.**

Two example models, both Apache 2.0. `Q4` means the weights are compressed to about four bits each:

- **[Qwen3.5-4B](https://huggingface.co/ggml-org/Qwen3.5-4B-GGUF)** at Q4_K_M, a 3.03 GB file. This is the small one.
- **[Gemma 4 26B-A4B](https://huggingface.co/google/gemma-4-26B-A4B-it)** at Q4_0, a 14.62 GB file. It's a mixture-of-experts model with 25.2B parameters, 3.8B of them active.

Check the file size, not the name. The second model uses only a few billion parameters per token, but the whole file has to fit in memory along with the context and everything else on the machine.

## Start a llama.cpp server with Docker Compose

This is the smallest setup I'd start with. It runs on the processor only. I haven't run it yet. Save it as `compose.yaml`:

```yaml
services:
  llama:
    image: ghcr.io/ggml-org/llama.cpp:server
    command:
      - "-hf"
      - "ggml-org/Qwen3.5-4B-GGUF:Q4_K_M"
      - "--no-mmproj"
      - "--ctx-size"
      - "4096"
      - "--parallel"
      - "1"
      - "--cache-ram"
      - "0"
      - "--reasoning"
      - "off"
    environment:
      LLAMA_CACHE: /models
    ports:
      - "127.0.0.1:8080:8080"
    volumes:
      - models:/models
    mem_limit: 8g

volumes:
  models:
```

The lines that matter most:

- **`-hf`** downloads the model on first start, into the named volume.
- **`--ctx-size 4096`** caps the context. The default comes from the model, and this one's is 262,144 tokens.
- **`--cache-ram 0`** turns off a prompt cache that can otherwise grow to 8 GiB, as large as the whole limit here.
- **`--reasoning off`** stops hidden thinking before the answer.
- **`mem_limit: 8g`** is a starting guess. If the host has swap, the container can use that too, which would distort the results.

The rest are in the [llama.cpp server docs](https://raw.githubusercontent.com/ggml-org/llama.cpp/master/tools/server/README.md). For a real benchmark, pin the image to a digest (the ID of one exact build), because `:server` is a moving tag.

**Keep the `127.0.0.1`.** The server has no login by default, and neither does Ollama's local API. Without that prefix, Docker [publishes the port on all interfaces](https://docs.docker.com/engine/network/port-publishing/). Use Docker 28.0.0 or later, because before that, machines on the same network segment could reach ports published to localhost.

**Watch the port in older guides.** A native llama.cpp install [has defaulted to 9931](https://github.com/ggml-org/llama.cpp/pull/30159) instead of 8080 since October 2026. The Docker image still uses 8080 inside the container.

Start it, then check whether it's ready:

```bash
docker compose up -d
curl -i http://127.0.0.1:8080/health
```

The first start has a 3 GB download to finish. `/health` returns 503 while the model loads, so wait for a 200.

## Measure tokens per second with curl

Send one request to the OpenAI-compatible endpoint:

```bash
curl http://127.0.0.1:8080/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"Explain what a memory channel is in three sentences."}],"max_tokens":200}'
```

The reply should contain an answer and a `timings` section. Look for three values:

- `predicted_per_second` is the answer speed. Compare it with your ceiling.
- `prompt_per_second` is the prompt reading speed.
- `cache_n` is the number of prompt tokens reused from cache. Above zero, part of the prompt was skipped.

If the answer speed is above your ceiling, recheck the memory speed and channel count you used.

## The results table

Record each run in a table like this:

| Model | Quantisation | Processor or graphics | Prompt speed (tokens/s) | Answer speed (tokens/s) | Memory (GB) | Watts |
|---|---|---|---|---|---|---|
| | | | | | | |
| | | | | | | |

Next to it go the server version, context size, power mode, memory speed, module count and how the watts were measured. A plug-in meter covers the whole PC. Software readings of the processor package don't.

## Decide how slow is too slow

Pick your numbers before you see any results, or you'll talk yourself into whatever you get:

> If the small model writes fewer than **X** tokens per second, or takes longer than **Y** seconds to start answering a **Z**-token prompt, it is too slow for chat.

Too slow for chat doesn't mean useless. A slow model may still suit background work, where waiting is fine.

You could skip the arithmetic and just run a small model. That's a fair objection, since a real test includes everything the formula ignores. I still think the estimate earns its place, because it rules out hopeless choices before a large download.

The bigger gap is quality. Nothing here tests whether the answers are any good, and a fast 4B model can still be a poor one. If you copy this plan, add five to ten prompts from your own use and judge the answers by hand.
