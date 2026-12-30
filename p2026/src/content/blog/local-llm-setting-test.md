---
title: "A llama.cpp default made my local model slower"
description: "Turning off llama.cpp weight repacking made some models read prompts up to 85% faster."
pubDate: 2026-12-29
tags: ["llm", "llama-cpp", "benchmarks"]
project: "local-ai-benchmarks"
draft: false
---

If you run a language model on a CPU with llama.cpp, try it once with `--no-repack`. On my machine, that one flag made three of the six model files I tested read prompts 44% to 85% faster. Two didn't change, and one got slower, so this is a setting to test, not one to switch off everywhere.

These are results from one processor and one build. I haven't investigated the cause.

## What repacking is

A model file stores its weights (the numbers that make up the model) in a compact, quantized form. `Q4_K_M` and `Q5_K_M` in a file name are types of quantization, roughly 4 and 5 bits per weight.

Repacking rearranges those weights in memory when the model loads, so the CPU can work on several rows at once. The file on disk doesn't change. It's meant to be a speedup, and often is: the [change that added it for Q4_K on x86](https://github.com/ggml-org/llama.cpp/pull/12332) reported good gains in prompt processing.

It's on by default. The [llama-server documentation](https://github.com/ggml-org/llama.cpp/blob/b13741/tools/server/README.md) lists `--repack` and `--no-repack`, with "default: enabled".

## What I measured

I used `llama-bench` from llama.cpp build b13741 on 28 December 2026, with 4 threads, in a virtual machine with 4 virtual cores of a recent laptop-class AMD processor (Zen 4). The prompt was 512 tokens. Each figure is the median of 5 repetitions, in tokens per second, so higher is better.

"Reading" is processing your prompt. "Writing" is generating the answer.

| Model | Reading, repack on | Reading, repack off | Change with it off | Writing, on / off |
|---|---:|---:|---:|---:|
| Qwen3.5 2B Q4_0 | 201.5 | 143.6 | -29% | 36.4 / 32.4 |
| Qwen3.5 2B Q4_K_M | 250.2 | 361.4 | +44% | 34.9 / 35.5 |
| Qwen3.5 2B Q5_K_M | 353.3 | 354.1 | none | 32.1 / 32.0 |
| Qwen3.5 2B Q6_K | 320.1 | 321.1 | none | 29.9 / 29.8 |
| Granite 4.2 3B Q4_K_M | 106.7 | 177.1 | +66% | 22.6 / 22.6 |
| Granite 3.1 3B-A800M Q4_K_M | 238.3 | 441.0 | +85% | 73.1 / 71.8 |

All three Q4_K_M files read faster with repacking off. The Q4_0 file went the other way: turning repacking off cost it 29% of its reading speed and 11% of its writing speed. For the rest, writing barely moved.

The "on" runs went first, so I checked whether order explained the gap. Repeating the "on" run for the last model afterwards gave 244.9, close to the original 238.3 and nowhere near 441.0.

The difference also showed up through `llama-server`. With Qwen3.5 2B Q4_K_M and a 506-token prompt, the first token arrived after 2.14 seconds by default and 1.44 seconds with `--no-repack`.

## Test it on your own machine

These steps are for a Debian or Ubuntu machine running models on the CPU. You need a model in GGUF format already downloaded. I ran the commands on December 30, 2026, in a clean Ubuntu 26.04 container with a small Qwen3.5 0.8B model.

Build the same version I tested:

```bash
sudo apt update
sudo apt install -y build-essential cmake git jq curl
git clone --depth 1 --branch b13741 https://github.com/ggml-org/llama.cpp
cd llama.cpp
cmake -B build
cmake --build build --config Release -j "$(nproc)"
```

Check that the benchmark tool has the flag:

```bash
./build/bin/llama-bench --help | grep -- --repack
```

You should see `--repack <0|1>`. If you already have llama.cpp and see nothing, update it: the option was [added to llama-bench in September 2026](https://github.com/ggml-org/llama.cpp/pull/28968).

Now run both settings. Change the model path, and set `-t` to the number of threads you normally use:

```bash
MODEL="$HOME/models/your-model.gguf"
./build/bin/llama-bench -m "$MODEL" -t 4 -p 512 -n 128 -r 5 \
  --repack 1,0 -o jsonl > repack.jsonl
```

`1` is on and `0` is off. Close anything heavy first, because other work on the machine will disturb the numbers.

The tool's normal table shows averages. The JSON output keeps every repetition, so you can get the medians from it:

```bash
jq -r '"\(if .n_prompt > 0 then "read" else "write" end)  repack=\(.repack)  median=\(.samples_ts | sort | .[length/2|floor])"' repack.jsonl
```

That prints four lines: reading and writing, with repacking on (`true`) and off (`false`). Then reverse the order with `--repack 0,1` and run it again. If the winner changes, you're measuring something else, such as heat or background load.

### Use the result

If "off" wins, start the server with the flag:

```bash
./build/bin/llama-server -m "$MODEL" -t 4 --port 8080 --no-repack
```

The `--port` matters, because this build listens on 9931 by default. In a second terminal, send it a long prompt and see how long reading took:

```bash
PROMPT="$(yes 'The quick brown fox jumps over the lazy dog.' | head -n 50 | tr '\n' ' ')"
jq -n --arg p "$PROMPT" '{prompt: $p, n_predict: 1, cache_prompt: false}' |
  curl -s http://127.0.0.1:8080/completion \
    -H 'Content-Type: application/json' -d @- |
  jq '.timings | {prompt_n, prompt_ms, prompt_per_second}'
```

Run that a few times, restart the server without `--no-repack`, and compare. `cache_prompt: false` matters. Without it, the server can reuse the previous prompt and skip most of the work you're trying to time.

## Why the median, and not one run

One run can catch a background task or a CPU changing speed, and you can't tell from the number. The median is the middle of the five results, so one odd run barely affects it. An average gets pulled towards it.

A median doesn't fix everything. If the machine gets steadily hotter, all five later runs suffer. That's what reversing the order is for. I wrote more about this in [benchmarking a shared VPS](/blog/vps-benchmarks-medians/).

## A possible explanation

I haven't tested this, so treat it as a lead.

In September 2026, llama.cpp merged [a new way to do the matrix maths for K-type quantizations](https://github.com/ggml-org/llama.cpp/pull/27851), the ones with `_K` in the name. In the author's tests of the maths alone, on a desktop AMD chip, it ran about twice as fast as the repacked version for large batches. In build b13741, [that code steps aside](https://github.com/ggml-org/llama.cpp/blob/b13741/ggml/src/ggml-cpu/tiled/tiled.cpp) when the weights have already been repacked. So the default may be sending Q4_K models down the older, slower path.

The other rows fit. On x86, [the repacking code](https://github.com/ggml-org/llama.cpp/blob/b13741/ggml/src/ggml-cpu/repack.cpp) has no layout for Q5_K or Q6_K, so the flag has little to change. Q4_0 isn't a K-type, so it can't use the new code and still gains from repacking. Fitting the pattern isn't proof, though. One way to check would be to run with `--repack 0` and the environment variable `GGML_CPU_TILED_MM=0`, which turns the new code off. If the lead is right, the Q4_K advantage should disappear.

A search of the llama.cpp issues on 29 December 2026 turned up no report of this exact slowdown. There is an [open pull request to speed up the repacked Q4_K code](https://github.com/ggml-org/llama.cpp/pull/29397) on newer AVX-512 processors, so the result could flip in a later build.

## What not to conclude

- **"Repacking is bad."** It clearly helped Q4_0 here, and other processors use different code.
- **"This applies to every machine."** On a different server with 4 virtual CPUs, running gpt-oss-20b (in a format called MXFP4), the setting made little difference. That was only 3 repetitions.
- **"Answers will be 85% faster."** Only reading changed much. You'll notice it with long prompts, such as documents or code, and hardly at all with a short question and a long answer.
- **"Q5 is better than Q4."** I measured speed, not the quality of the answers.

Thread count is worth testing too. Going from 2 to 4 threads made reading 71% to 79% faster, but writing peaked at 3.

Write down the build number with your results, and run the test again when you update.
