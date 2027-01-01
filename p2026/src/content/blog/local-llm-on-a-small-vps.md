---
title: "Local AI on a small server: the wait"
description: "Timing gpt-oss-20b on a four-core server without a graphics card, using real chat questions."
pubDate: 2026-12-29
tags: ["llm", "vps", "self-hosting"]
project: "local-ai-benchmarks"
draft: false
---

A 20-billion-parameter model does run on a small rented server with no graphics card. But when I asked it real questions, a short one took 36 seconds to start answering at medium reasoning. A long paste took more than 14 minutes.

I was testing it as the backup chat model for an AI agent. I decided against it, and I plan to use a hosted model for that job instead.

## The setup

- **Server:** 4 virtual CPUs, 16 GB of memory, no graphics card
- **Model:** [gpt-oss-20b](https://huggingface.co/openai/gpt-oss-20b), OpenAI's open-weight model, as a file of about 12 GB
- **Software:** `llama-server` from [llama.cpp](https://github.com/ggml-org/llama.cpp), using 4 threads
- **Limits:** 32K context, one request at a time, answers capped at 3,000 tokens

A token is a chunk of text, often a word or part of one. The model used about 11.5 GB of memory. It fits on 16 GB, but it doesn't leave much room for anything else.

## How long I waited

These are the seconds until the answer itself began. gpt-oss "thinks" before it answers, and you can set that effort to low, medium or high. I tried medium and low, once each per question.

| Question | New tokens to read | Medium | Low |
|---|---|---|---|
| Short question | 72 | 35.8 s | 6.7 s |
| Which model to pick | 61 | 30.1 s | 6.4 s |
| Firewall question with rules | 304 | 149.8 s | 12.1 s |
| Pasted command output | 1,940 | 156.5 s | 74.5 s |
| Follow-up question | about 2,000 | 123.0 s | 79.9 s |
| Long paste of benchmark results | 10,885 | 862.2 s | 485.6 s |

Low reasoning makes short questions bearable. It can't rescue the long ones.

## Reading and writing are separate waits

Before a model writes anything, it has to read everything you sent. Then it writes one token at a time, and its thinking counts as writing. So the wait has two parts:

1. **Reading the prompt.** This server managed 23 to 33 tokens per second.
2. **Writing the thinking.** It wrote 13 to 15 tokens per second on short prompts, and about 6 on the long one.

A 72-token question is read in about three seconds. Nearly all of its 36-second wait at medium was thinking, which is why low helped so much.

The long paste is the opposite. The first token of any kind, thinking included, arrived after 446 seconds at medium and 467 at low. That's over seven minutes of reading, and the reasoning setting has no effect on it. Reading was about half the wait at medium and 96% of it at low.

This is why a single "tokens per second" figure can mislead you. It usually describes writing. If you paste logs or documents, check the reading speed too.

## Why follow-ups are slow too

The server keeps what it has already read, so a follow-up doesn't start from zero. But the previous answer has to be read back in, along with your new question. For my follow-up, that came to about 2,000 tokens.

It sounds odd, since the model wrote that answer itself. The likely reason is that gpt-oss is designed to have [its old thinking removed](https://github.com/openai/harmony/blob/main/docs/format.md) from the conversation once it has answered. The saved text then stops matching at the point where the thinking began, and everything after that is read again.

## My benchmark mistake

In an earlier try, I capped answers at 700 tokens. Two of the four replies came back with no answer at all.

Thinking counts towards the cap, and it had used the whole allowance. With a reasoning model, check that you got an answer before you trust the timing. I raised the cap to 3,000.

## The answers needed checking

I read the answers by hand and didn't score them. These errors stood out:

- It invented an option for `ufw`, Ubuntu's firewall tool, and a settings file.
- It claimed Llama 2 would run at 200 to 300 tokens per second on one core. The 12 GB model I was using wrote at 15 or less on four.
- Asked which model was best at sorting, it picked by speed rather than accuracy.

## How far to trust these numbers

I ran each question once per setting, so I can't say how much the times vary. The server ran for about an hour at over 90% CPU with no slowdown that I saw. I had planned 12 hours and stopped early.

## Where a small model might fit

Chat isn't the only job. In a separate comparison, I gave models 48 short prompts to sort by type of request. [Qwen3.5 4B](https://huggingface.co/Qwen/Qwen3.5-4B) took about 0.86 seconds each and agreed with the majority of models on 46 of 48.

The majority can be wrong, so that only shows agreement. But short prompts and tiny answers avoid both of the slow parts. So a small model is still a candidate for sorting requests, and only for that.

If you compare models yourself, check the defaults too. I [found one setting that slowed some models down](/blog/local-llm-setting-test/).

## Estimate your own machine first

Without a graphics card, memory speed limits how fast a model can write. To write each token, the machine reads roughly the whole active model from memory. So you can work out an upper limit before you download anything:

```text
GB/s    = memory speed in MT/s x 8 x channels / 1000
ceiling = GB/s / active model size in GB
```

Here's that limit for a 5.03 GB model file:

| Memory | Channels | GB/s | Most tokens/s |
|---|---|---|---|
| DDR4-3200 | 1 | 25.6 | 5.1 |
| DDR4-3200 | 2 | 51.2 | 10.2 |
| DDR5-5600 | 1 | 44.8 | 8.9 |
| DDR5-5600 | 2 | 89.6 | 17.8 |

Real results are lower. In [one published test](https://msf.github.io/blogpost/local-llm-performance-framework13.html), a laptop with dual-channel DDR5-5600 ran that file on its integrated graphics at 13.41 tokens per second, about 75% of the limit.

"Active" matters. Mixture-of-experts models use only part of their weights for each token, and gpt-oss-20b is one of them. Dividing by its full 12 GB would give a limit that's too low. It still needs the memory for the whole file, though.

The estimate covers writing only. It says nothing about the reading wait, which was the bigger problem for my long paste.

One memory module instead of two roughly halves the limit. On a Linux machine you own, this lists what's fitted:

```bash
sudo dmidecode -t 17
```

A used slot shows a `Size`, and an empty one shows `No Module Installed`. Two modules suggest dual channel but don't prove it, and the [dmidecode manual](https://manpages.debian.org/testing/dmidecode/dmidecode.8.en.html) warns that this data can be wrong.

## Try it with your own prompts

You need an x64 Linux server with 16 GB of memory, most of it free, and about 13 GB of disk space. The commands assume Ubuntu. I haven't run this exact listing from start to finish. My own test used a different script with the same settings.

**1. Install llama.cpp.** This uses a prebuilt CPU version, build b13793. Newer ones are on the [releases page](https://github.com/ggml-org/llama.cpp/releases).

```bash
sudo apt update && sudo apt install -y curl python3 libgomp1
mkdir -p ~/llm && cd ~/llm
curl -fLO https://github.com/ggml-org/llama.cpp/releases/download/b13793/llama-b13793-bin-ubuntu-x64.tar.gz
tar xf llama-b13793-bin-ubuntu-x64.tar.gz
./llama-b13793/llama-server --version
```

The last command should print a version that includes `build 13793`.

**2. Download the model** from the [llama.cpp team's copy](https://huggingface.co/ggml-org/gpt-oss-20b-GGUF):

```bash
curl -fL -C - -o gpt-oss-20b-MXFP4.gguf \
  https://huggingface.co/ggml-org/gpt-oss-20b-GGUF/resolve/main/gpt-oss-20b-MXFP4.gguf
ls -lh gpt-oss-20b-MXFP4.gguf
```

It should show about 12G.

**3. Start the server.** Set `-t` to your number of CPUs, which `nproc` prints. `-c` is the context size and `-np 1` means one request at a time.

```bash
./llama-b13793/llama-server -m gpt-oss-20b-MXFP4.gguf \
  -t 4 -c 32768 -np 1 --host 127.0.0.1 --port 8080
```

Leave it running. `127.0.0.1` keeps it reachable only from the server itself. In a second terminal, check it's ready:

```bash
curl http://127.0.0.1:8080/health
```

You want `{"status":"ok"}`. An error saying `Loading model` means wait a little longer.

**4. Save this as `~/llm/ask.py`.** It sends your question and times the first token and the start of the answer. Give it several files and it asks them in order, as one conversation.

```python
import json, sys, time, urllib.request

effort, files = sys.argv[1], sys.argv[2:]
messages = []
for name in files:
    messages.append({"role": "user", "content": open(name).read()})
    body = {"messages": messages, "reasoning_effort": effort,
            "max_tokens": 3000, "stream": True}
    req = urllib.request.Request(
        "http://127.0.0.1:8080/v1/chat/completions",
        json.dumps(body).encode(), {"Content-Type": "application/json"})
    start = time.time()
    first = answer_at = None
    answer, timings = "", {}
    for line in urllib.request.urlopen(req):
        if not line.startswith(b"data: {"):
            continue
        chunk = json.loads(line[6:])
        timings = chunk.get("timings", timings)
        for choice in chunk.get("choices", []):
            delta = choice["delta"]
            if delta.get("reasoning_content") or delta.get("content"):
                first = first or time.time() - start
            if delta.get("content"):
                answer_at = answer_at or time.time() - start
                answer += delta["content"]
    print(f"\n== {name} ({effort}) ==\n{answer or 'NO ANSWER'}\n")
    print("first token:", first and round(first, 1), "s")
    print("answer began:", answer_at and round(answer_at, 1), "s")
    for key in ("cache_n", "prompt_n", "prompt_per_second",
                "predicted_n", "predicted_per_second"):
        print(f"{key}:", timings.get(key))
    messages.append({"role": "assistant", "content": answer})
```

**5. Ask something you'd really ask.** Put a question in `first.txt` and a follow-up in `second.txt`, then run both at each effort:

```bash
cd ~/llm
nano first.txt
nano second.txt
python3 ask.py low first.txt second.txt
python3 ask.py medium first.txt second.txt
```

`prompt_per_second` is the reading speed and `predicted_per_second` is the writing speed, thinking included. `cache_n` counts prompt tokens reused from before, and `prompt_n` the ones it had to read. They come from the `timings` object in the [llama-server docs](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md).

Restart the server before repeating a prompt. Otherwise, it reuses what it has already read and the second run looks faster than it is. Press `Ctrl+C` in the first terminal to stop it.
