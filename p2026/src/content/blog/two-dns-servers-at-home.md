---
title: "Two AdGuard Home servers: sync and failover"
description: "Set up a second AdGuard Home server so updates and reboots don't break DNS."
pubDate: 2026-11-23
tags: ["adguard-home", "networking", "self-hosting"]
project: "home-lab"
topic: "home-lab"
draft: false
---

If one AdGuard Home server answers DNS for your whole house, updating or rebooting it looks like an internet outage to everyone in it. The fix is a second server on different hardware. Installing it is the easy part. Keeping the two identical, and knowing what "secondary DNS" really means, takes more thought. This guide covers all three, plus a failover test.

I run two AdGuard Home servers. The main one is in Docker on a home server. The second is in a small Linux container on a Proxmox mini PC. The router hands out both addresses, and settings are copied one way, from the main server to the second.

```text
                 DHCP hands out both DNS addresses
  +---------+  <-----------------------------------  +--------+
  | Devices |                                        | Router |
  +---------+                                        +--------+
     |    |
     |    +-------------------------+
     v                              v
  +------------------+   one-way   +------------------+
  | DNS 1 (main)     |    sync     | DNS 2 (second)   |
  | 192.168.1.10     | ==========> | 192.168.1.11     |
  | edit here only   |             | sync tool here   |
  +------------------+             +------------------+
           |                                |
           +---------------+----------------+
                           v
                  Encrypted upstreams
```

Upstreams are the public DNS servers that yours ask in turn. The addresses and logins in this post are placeholders, so replace them with your own. The Compose files are a clean example to start from, not a copy of mine.

## Secondary DNS doesn't mean standby

It's easy to assume devices use the first DNS server and only touch the second when the first is down. Some do something else:

- **Windows** asks the first server, then [tries the second after about a second](https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/dns-client-resolution-timeouts) without a reply.
- **Linux with systemd-resolved** switches when it hits an error, then [stays on the new server](https://www.freedesktop.org/software/systemd/man/latest/systemd-resolved.service.html) until that one fails.
- **Linux with the traditional resolver** asks in order, with a [default timeout of 5 seconds](https://man7.org/linux/man-pages/man5/resolv.conf.5.html).

So both servers must filter the same way. Don't put a public resolver in the second slot, or some lookups will skip your filter.

It also means failover isn't always instant. If only the service is stopped, the machine usually refuses the connection and the device moves on at once. If the whole machine is off, the device has to wait for a timeout first, possibly on more than one lookup.

## Step 1: Run AdGuard Home on both machines

Give both machines fixed addresses. On each Linux machine that runs Docker, save this as `compose.yaml` in its own folder:

```yaml
services:
  adguardhome:
    image: adguard/adguardhome:v1.0.3
    container_name: adguardhome
    network_mode: host
    restart: unless-stopped
    volumes:
      - ./work:/opt/adguardhome/work
      - ./conf:/opt/adguardhome/conf
```

Start it from that folder:

```sh
docker compose up -d
```

Host networking lets AdGuard Home see real client addresses. If port 53 is already taken, which is common on Ubuntu, run `docker compose pull` and then follow the fix in [AdGuard's Docker guide](https://adguard-dns.io/kb/adguard-home/docker/). Pull first, because the fix points the machine at AdGuard Home for its own lookups before AdGuard Home is running.

Open `http://192.168.1.10:3000` and finish the setup wizard, then do the same on `192.168.1.11`. The sync needs both installs finished. Note the web port you choose, because the sync tool has to use it. I've assumed you keep `3000`.

## Step 2: Use plain IPs for bootstrap DNS

An encrypted upstream given by name, such as `cloudflare-dns.com`, has to be looked up before it can be used. That is [all bootstrap DNS does](https://adguard-dns.io/kb/adguard-home/configuration/). Normal lookups don't go through it.

I got this wrong. One of my bootstrap entries led back to the DNS server itself, so after a restart it was waiting for an answer only it could give. The encrypted upstreams were slow to recover. Plain public IP addresses fixed it.

In the main server's DNS settings, set the bootstrap servers to public resolvers, for example:

```text
1.1.1.1
1.0.0.1
```

Those two are real Cloudflare addresses, not placeholders.

## Step 3: Sync AdGuard Home settings one way

I use [`adguardhome-sync`](https://github.com/bakito/adguardhome-sync). It runs on the second server and pulls from the main one. If the main server is down, the sync fails harmlessly and the second keeps its last good settings.

On the second machine, make a separate folder with this `compose.yaml`:

```yaml
services:
  adguardhome-sync:
    image: ghcr.io/bakito/adguardhome-sync:latest
    container_name: adguardhome-sync
    restart: unless-stopped
    env_file:
      - ./sync.env
    environment:
      ORIGIN_URL: "http://192.168.1.10:3000"
      REPLICA1_URL: "http://192.168.1.11:3000"
      CRON: "*/30 * * * *"
      RUN_ON_START: "true"
      API_PORT: "0"
      FEATURES_DHCP_SERVER_CONFIG: "false"
      FEATURES_DHCP_STATIC_LEASES: "false"
```

Put the logins in `sync.env` next to it, and keep the single quotes so a `$` in a password is taken literally:

```dotenv
ORIGIN_USERNAME='replace-me'
ORIGIN_PASSWORD='replace-me'
REPLICA1_USERNAME='replace-me'
REPLICA1_PASSWORD='replace-me'
```

Add that file to `.gitignore` before you commit anything:

```text
sync.env
```

Then start it:

```sh
docker compose up -d
```

Every 30 minutes is a sensible starting point. The two DHCP lines matter because the tool [syncs everything by default](https://raw.githubusercontent.com/bakito/adguardhome-sync/main/README.md). The example uses plain HTTP, so the logins cross your home network unencrypted.

From here on, edit settings only on the main server. The next sync overwrites synced settings on the second. It copies mistakes just as faithfully, so two servers protect you from a reboot, not from a bad setting. Query logs and statistics aren't copied, so each dashboard shows only its own share.

## Step 4: Check the sync

1. On the main server, add a custom filtering rule: `||sync-test.example.com^`
2. On the second machine, in the sync folder, trigger a sync:

   ```sh
   docker compose restart adguardhome-sync
   ```

3. Give it a moment, then ask the second server:

   ```sh
   dig @192.168.1.11 sync-test.example.com +short
   ```

With the default blocking mode you should get `0.0.0.0`. An empty reply means the rule hasn't arrived. Afterwards, remove the rule on the main server, sync again and check that the reply is empty.

## Step 5: Add both DNS servers to the router

In the router's DHCP or LAN settings, enter both server addresses as DNS. Don't confuse this with the router's own WAN or internet DNS. That only changes who the router asks, and devices would still be sent to the router.

Devices pick up the change when they renew their lease. Reconnecting usually does it.

Check for a separate IPv6 DNS setting too. If the router advertises its own IPv6 address for DNS, [devices can bypass your filter](https://discourse.pi-hole.net/t/devices-bypassing-pihole-dns-filtering-with-ipv6/71803), according to a Pi-hole forum thread.

## Step 6: Test DNS failover

I tested mine by stopping the main server and checking that lookups were still answered. That test is also what exposed the bootstrap mistake.

Query both servers from another machine:

```sh
dig @192.168.1.10 example.com +short +time=2 +tries=1
dig @192.168.1.11 example.com +short +time=2 +tries=1
```

On the main server, in the AdGuard Home folder, stop it:

```sh
docker compose stop adguardhome
```

Run both queries again. The first should fail and the second should still answer. `dig` tests a server, not a device's failover, so also open a few sites you haven't visited recently on a phone and a laptop. Then start it again:

```sh
docker compose start adguardhome
```

Repeat the two queries, then look up a name you haven't used recently. A cached answer can hide a bootstrap problem.

For the slower case, shut the whole main machine down and try again.

## Update AdGuard Home one server at a time

Never update both at once. There is a catch: for a while, the two run different versions. In November 2026, a 0.107.x main server [couldn't send its DNS settings to a 1.0.0 second server](https://github.com/bakito/adguardhome-sync/issues/1004). The fix came in [sync v0.10.0](https://github.com/bakito/adguardhome-sync/releases), so update the sync tool first. This is the order I'd suggest:

1. Read the release notes and copy the `conf` folder on both servers, so you have the old settings if you need to go back.
2. Update the sync tool, then pause it with `docker compose stop adguardhome-sync`.
3. Change the image tag on the second server, then run:

   ```sh
   docker compose pull
   docker compose up -d
   ```

4. Test the second server with `dig`.
5. Repeat on the main server.
6. Resume with `docker compose start adguardhome-sync` and repeat the sync check.

If a server isn't in Docker, use AdGuard Home's [built-in update](https://adguard-dns.io/kb/adguard-home/getting-started/) instead.

## Why not a floating IP with keepalived?

With keepalived, both machines share one address that moves when one fails. Devices never have to choose, and most logs stay in one place. I considered it and rejected it as more moving parts than a home needs. If short delays or split logs really bother you, it's the better design.

## If you use Pi-hole

The same pairing works in principle: two servers, both handed out by the router. For Pi-hole 6, the community tool [nebula-sync](https://github.com/lovelaze/nebula-sync) copies settings from a primary to one or more replicas. Older guides may point to Gravity Sync, which is [archived](https://github.com/vmstan/gravity-sync). I haven't tested this setup.

## When one server is enough

If you live alone, or nobody minds a short outage, one is fine. The same goes if you're happy to switch the router's DHCP DNS to a public resolver during an update. Do it early, since devices keep the old address until they renew, and accept that filtering is off meanwhile.

If in doubt, start with one. You can add the second later without rebuilding the first.
