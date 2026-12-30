---
slug: "local-ai-benchmarks"
name: "Local AI benchmarks"
description: "Measuring what language models can do on small machines without a graphics card."
date: 2026-12-28
status: "building"
draft: false
stack: ["llama.cpp", "Bash", "Python"]
---

Finding out what language models can do on ordinary processors, using repeatable tests and real questions.

**Done so far**

- Compared six model files with a llama.cpp default on and off. Turning it off made three of them read prompts 44% to 85% faster, and one slower.
- Timed a 20-billion-parameter model on a four-core server. A short question took 6.7 seconds to start answering at low reasoning. A paste of about 11,000 tokens took just over 8 minutes.
- Decided against using that model for chat on that server.

**Next:** a test set with known right answers, so I can measure accuracy as well as speed, and a run on integrated graphics.
