---
slug: "mc-server"
name: "mc.p2026.xyz"
description: "Java TCP endpoint for a private Minecraft server, not a browser-accessible site."
date: 2026-02-28
status: "shipped"
stack: ["Docker", "Paper", "TCPShield"]
---

Launched a private Minecraft server at `mc.p2026.xyz`.

Note: this is a Java edition TCP endpoint, not a browser-accessible website. It is meant to be used in the Minecraft client, not opened over `https://` in a tab.

**November 2026:** upgraded from Paper 1.21.11 to 26.2, then 26.3. The container image went first, then a cold backup, then the game version. The world carried over both times.
