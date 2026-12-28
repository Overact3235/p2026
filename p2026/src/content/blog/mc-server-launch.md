---
title: "Hosting a Minecraft server"
description: "How I designed a private Minecraft host for resilience, recoverability, and safer network exposure."
pubDate: 2026-02-28
tags: ["minecraft", "networking", "security"]
project: "mc-server"
---

Starting a Minecraft server is easy now: pick a flavor, expose port `25565`, and run it. The hard part is operating it safely. For `mc.p2026.xyz`, the objective was a private server that is predictable, recoverable, and harder to abuse.

## Core hosting decisions

I made a few decisions early and kept them explicit:

- **Container model:** use `itzg/minecraft-server` so configuration is declarative and repeatable.
- **Server flavor:** use **Paper** for better runtime behavior and plugin support.
- **Version policy:** pin Minecraft version (`1.21.11`) to avoid surprise breakage from automatic updates.
- **Resource policy:** keep heap conservative (`2G` with `1G` initial) and cap container memory (`4G`). Average load is around five players, so this leaves enough headroom.

The theme is consistency over peak throughput. I want the server to behave the same after restarts, updates, and mistakes.

## Why Paper and these plugins

Paper was a practical choice. On this hardware profile, it gives better operational headroom than vanilla once players spread out.

Plugin scope stayed narrow:

- **Chunky** for pre-generation, so world expansion does not hit players with generation spikes.
- **CoreProtect / Protocol tooling** for rollback visibility and network-side integration where needed.

Rule: every plugin needs a clear operational or gameplay reason. Avoiding plugin sprawl keeps upgrades and troubleshooting manageable.

## Backup and recovery strategy

The main backup is a **weekly offline full backup** of the entire game directory. The server is stopped while it runs, so the world files aren't changing as they're copied. It covers the worst case: the live data is corrupted or lost.

I also take a separate full backup before any change that can't be undone, like a new game version. [Upgrading a Minecraft server without losing the world](/blog/minecraft-server-upgrade) covers how to take one, check it and restore from it.

Storage is the hard constraint. This VPS has only `50GB`, and Chunky pre-generation adds multiple gigabytes to world data. Full backups are expensive, so retention has to stay conservative.

## Monitoring, networking, and security boundary

I use Uptime Kuma to catch availability regressions before players report them.

On networking, `mc.p2026.xyz` resolves to **TCPShield**, not directly to the origin host. TCPShield then forwards valid traffic to the backend.

I also enforce whitelist-only access (`ENABLE_WHITELIST: "TRUE"`), so only approved players can join even if the address is shared. That keeps access control simple and lowers moderation overhead for a private server.

Operationally, I manage whitelist changes with `rcon-cli`, which lets me add or remove users without restarting the server.

This setup is not immune to abuse, but it materially improves the baseline by reducing direct-origin exposure and absorbing routine garbage traffic.

Next decision: keep this as a private friend server, or open it up and add a public status page with clearer operating targets.

## References

- [My Resources Page](https://p2026.xyz/resources)
- [itzg/minecraft-server Docker image](https://github.com/itzg/docker-minecraft-server)
- [TCPShield](https://tcpshield.com/)
