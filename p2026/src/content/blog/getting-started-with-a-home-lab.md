---
title: "Starting a home lab: what to run first"
description: "Five things to set up first on a spare mini PC, and what to skip."
pubDate: 2026-11-20
tags: ["home-lab", "self-hosting", "dns"]
project: "home-lab"
topic: "home-lab"
draft: false
---

You have one spare mini PC or old laptop and a forum-length list of things to install. Start with the boring parts: a Git repo, DNS, remote access, names, and uptime checks. They make everything after them easier. Skip the platforms until a real problem asks for one. This is a suggested order, not the only one.

My setup today is a home server, a few mini PCs, and a small VPS in front for the public parts. Docker Compose runs the apps, and some of the mini PCs run Proxmox (a system for running virtual machines and containers) with small LXC containers. None of that is needed on day one.

You'll need a Linux machine with Docker and Compose installed. Throughout this post, `example.com`, `192.168.1.0/24` and `youruser` are placeholders. Swap in your own.

## Step 1: A Git repo for configs

**Why now:** every later step produces a file: `compose.yaml`, a Caddyfile, DNS settings. Make the repo first and every change is recorded from day one.

```bash
mkdir -p ~/homelab && cd ~/homelab
git init
```

The repo on its own is already worth having. A bot that proposes updates is optional at the start.

My Compose files live in Git, and image updates arrive as pull requests. If you want that too, [Renovate's docker-compose manager](https://docs.renovatebot.com/modules/manager/docker-compose/) matches `compose.yaml` by default, and [Dependabot supports Compose version updates](https://github.blog/changelog/2025-02-25-dependabot-version-updates-now-support-docker-compose-in-general-availability/) (but not Compose security updates). One catch: [Renovate only checks for upgrades when a tag looks like a version](https://docs.renovatebot.com/docker/). Pin real versions, not `:latest`.

## Step 2: DNS with AdGuard Home

**Why now:** the names you add in step 4 depend on DNS. It's also the service to be most careful with, because when DNS stops, the internet looks down for everyone using it.

So with one box, start small. My suggestion: leave the router's DNS settings as they are, and don't point every device at a single resolver until a second one exists. Set AdGuard Home as the DNS server on one or two of your own devices first.

Here's a starter `compose.yaml` with AdGuard Home and Uptime Kuma. The images are pinned, every data path gets its own named volume, and the web pages listen only on the server's LAN address. Replace `192.168.1.10` with yours:

```yaml
# compose.yaml — starter: DNS + uptime checks
services:
  adguardhome:
    image: adguard/adguardhome:v1.0.3
    container_name: adguardhome
    restart: unless-stopped
    ports:
      - "53:53/tcp"        # DNS
      - "53:53/udp"        # DNS
      - "192.168.1.10:3000:3000/tcp"  # setup wizard: remove afterwards
      - "192.168.1.10:8080:80/tcp"    # admin UI after setup
    volumes:
      - adguard_work:/opt/adguardhome/work
      - adguard_conf:/opt/adguardhome/conf

  uptime-kuma:
    image: louislam/uptime-kuma:2.5.13
    container_name: uptime-kuma
    restart: unless-stopped
    ports:
      - "192.168.1.10:3001:3001"      # web UI
    volumes:
      - uptime_kuma_data:/app/data

volumes:
  adguard_work:
  adguard_conf:
  uptime_kuma_data:
```

Notes on this file:

- AdGuard Home has two documented data paths, `work` and `conf`, so it gets two volumes.
- The `8080` line keeps host port 80 free for the reverse proxy later. In the setup wizard, leave the admin UI on port 80, which is the container's side of that line.
- No DHCP ports. Leave DHCP on the router for now.
- Do a test run on a scratch machine before you depend on it.

### Free port 53 on Ubuntu or Debian

On Ubuntu or Debian, systemd-resolved may already hold port 53, so AdGuard can't bind to it. The fix below points the machine at AdGuard Home for its own lookups, and AdGuard Home isn't running yet. So download the images first, with `docker compose pull`.

The [AdGuard Home Docker page](https://hub.docker.com/r/adguard/adguardhome) gives the fix:

```bash
sudo mkdir -p /etc/systemd/resolved.conf.d
printf '[Resolve]\nDNS=127.0.0.1\nDNSStubListener=no\n' | sudo tee /etc/systemd/resolved.conf.d/adguardhome.conf
sudo mv /etc/resolv.conf /etc/resolv.conf.backup
sudo ln -s /run/systemd/resolve/resolv.conf /etc/resolv.conf
sudo systemctl restart systemd-resolved
```

### Start it and run the wizard

Start the stack and check that both containers are up:

```bash
docker compose up -d
docker compose ps
```

Open `http://192.168.1.10:3000` to run the AdGuard setup wizard. Once it's done, delete the `3000` line from `compose.yaml` and run `docker compose up -d` again. The admin page is now at `http://192.168.1.10:8080`.

Two things have changed recently. [AdGuard Home v1.0.0](https://github.com/AdguardTeam/AdGuardHome/releases/tag/v1.0.0) removed the `--host` and `--port` flags, so older tutorials that use them are now wrong. New installs also default to Cloudflare as the upstream DNS (the server AdGuard Home asks in turn) instead of Quad9. If that matters to you, change it in the settings.

## Step 3: Remote access with Tailscale

**Why now:** once DNS works at home, you'll want to reach it and the admin UIs from outside, and to fix things while you're away. Tailscale puts your devices on one private network. I use it and have no inbound port forwards at home.

The [free Personal plan](https://tailscale.com/pricing) allows up to 6 users and unlimited devices, for non-commercial use. Install Tailscale on the server and on the devices you carry, and sign in on each.

To reach LAN devices that can't run Tailscale themselves, make the server a [subnet router](https://tailscale.com/kb/1019/subnets), which passes traffic on to the rest of your home network:

```bash
echo 'net.ipv4.ip_forward = 1' | sudo tee -a /etc/sysctl.d/99-tailscale.conf
echo 'net.ipv6.conf.all.forwarding = 1' | sudo tee -a /etc/sysctl.d/99-tailscale.conf
sudo sysctl -p /etc/sysctl.d/99-tailscale.conf
sudo tailscale set --advertise-routes=192.168.1.0/24
```

Then approve the route in the admin console (Machines → Subnets → Review). If subnet routes "don't work", check first for an unapproved route or IP forwarding that's switched off.

You can't add your own records to MagicDNS, Tailscale's built-in naming, so [point Tailscale's DNS at your AdGuard Home](https://tailscale.com/kb/1054/dns). Use its Tailscale IP, either as a global nameserver or as a split-DNS nameserver, which handles your internal domain only. Before you turn on "Override DNS servers", make sure every device can actually reach that nameserver.

The trade-off: "no port forwards" now depends on Tailscale's hosted coordination. If that bothers you, [Headscale](https://raw.githubusercontent.com/juanfont/headscale/HEAD/README.md) replaces the coordination server and keeps the official clients.

## Step 4: Names and HTTPS with Caddy

**Why now:** by this point you're juggling several `host:port` addresses. I use Caddy as a reverse proxy, which gives each service a name and HTTPS. The minimal config from [Caddy's docs](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) is this:

```
example.com {
	reverse_proxy localhost:3001
}
```

That example assumes Caddy runs on the same machine, outside Docker. For it to reach Uptime Kuma, change the address on that port line in `compose.yaml` to `127.0.0.1` and run `docker compose up -d`. The service then answers only through Caddy.

The hard part is certificates, and there are [three main options](https://caddyserver.com/docs/automatic-https):

- **Public certificates over HTTP** need ports 80/443 reachable, which conflicts with having no port forwards.
- **Caddy's internal CA** (it signs its own certificates) works without open ports. Its root certificate must be trusted on every client, and when Caddy runs in a container it can't reliably install that root for you. If certificates "don't work" on your phones, check this first.
- **The DNS challenge** proves you own the name with a DNS record. It needs no open ports, but Caddy needs credentials for your DNS provider, and provider support is a community effort.

## Step 5: Uptime checks with Uptime Kuma

**Why now:** with several services running, you want to hear that one stopped answering before someone else on the network tells you. I use Uptime Kuma for this. It's already in the compose file above. Open its Caddy name, or `http://192.168.1.10:3001` if you left the port line alone in step 4. Then add a separate monitor for DNS and for each service.

Stay on the [2.x line](https://github.com/louislam/uptime-kuma/releases). 3.0 is still in beta. Keep its data on a local disk or volume, because [NFS isn't supported](https://github.com/louislam/uptime-kuma).

## What to skip for now

- **Kubernetes:** it schedules work across many machines, and one mini PC isn't many machines.
- **Clustering Proxmox nodes:** a cluster ties the nodes together. [It goes read-only when it loses quorum](https://pve.proxmox.com/wiki/Cluster_Manager), meaning too few nodes are online to outvote the rest. With two nodes, losing one is enough, unless you add a QDevice as a third vote. At this scale, standalone nodes are simpler. I don't cluster mine.
- **A VPN mesh you wrote yourself:** you'd own key exchange, NAT traversal and DNS. Headscale is there if you want to host the control part yourself.
- **Auto-updaters:** they change running services with no review and no record. The best-known one, [Watchtower, was archived in December 2025](https://github.com/containrrr/watchtower). AdGuard's v1.0 and Uptime Kuma's v2 migration are the kind of changes to read about before they land. I take updates as pull requests instead.

## The case against starting with plumbing

Plumbing isn't fun, and some people say to start with one app you actually care about. If plumbing first would kill your motivation, that's a real cost. The case for these five is that everything else sits on names, DNS and remote access.
