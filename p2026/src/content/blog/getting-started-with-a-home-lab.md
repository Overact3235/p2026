---
title: "Starting a home lab: what to run first"
description: "Five services to run first on a spare mini PC, and what to skip."
pubDate: 2026-11-20
tags: ["home-lab", "self-hosting", "dns"]
project: "home-lab"
topic: "home-lab"
draft: true
---

Starting a home lab with one spare mini PC or old laptop and a forum-length list of things to install? Start with the boring services: a Git repo, DNS, remote access, names, and uptime checks. They make everything after them easier. Skip the platforms until a real problem asks for one. This is a suggested order, not the only one.

My setup today is a home server, a few mini PCs, and a small VPS in front for the public parts. Docker Compose runs the apps, and some of the mini PCs run Proxmox with small LXC containers. None of that is needed on day one.

Throughout this post, `example.com`, `192.168.1.0/24` and `youruser` are placeholders. Swap in your own.

## Step 1: A Git repo for configs

**Why now:** every later step produces a file: `compose.yaml`, a Caddyfile, DNS settings. Make the repo first and every change is recorded from day one.

```bash
mkdir -p ~/homelab && cd ~/homelab
git init
```

My Compose files live in Git, and image updates arrive as pull requests. If you want that too, [Renovate's docker-compose manager](https://docs.renovatebot.com/modules/manager/docker-compose/) matches `compose.yaml` by default, and [Dependabot supports Compose version updates](https://github.blog/changelog/2025-02-25-dependabot-version-updates-now-support-docker-compose-in-general-availability/) (but not Compose security updates). One catch: [Renovate only checks for upgrades when a tag looks like a version](https://docs.renovatebot.com/docker/). Pin real versions, not `:latest`.

A bot is optional at the start. The repo on its own is already worth having.

## Step 2: DNS with AdGuard Home

**Why now:** DNS is the one outage that takes everyone on the network offline. The names you add in step 4 also depend on it.

A beginner with one box should start carefully. My suggestion: keep the router's DNS as a fallback, and don't point every device at a single resolver until a second one exists.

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

- AdGuard Home has two documented data paths, `work` and `conf`, so it gets two volumes. Sharing one volume between them would lose either data or config when the container is recreated.
- The `8080` line keeps host port 80 free for the reverse proxy later. In the setup wizard, leave the admin UI on port 80, which is the container's side of that line.
- Once setup is done, delete the `3000` line and run `docker compose up -d` again.
- No DHCP ports. Leave DHCP on the router for now.
- Do a test run on a scratch machine before you depend on it.

On Ubuntu or Debian, systemd-resolved already holds port 53, so AdGuard can't bind to it. The [AdGuard Home Docker page](https://hub.docker.com/r/adguard/adguardhome) gives the fix:

```bash
sudo mkdir -p /etc/systemd/resolved.conf.d
printf '[Resolve]\nDNS=127.0.0.1\nDNSStubListener=no\n' | sudo tee /etc/systemd/resolved.conf.d/adguardhome.conf
sudo mv /etc/resolv.conf /etc/resolv.conf.backup
sudo ln -s /run/systemd/resolve/resolv.conf /etc/resolv.conf
sudo systemctl restart systemd-resolved
```

Then start the stack and check that both containers are up:

```bash
docker compose up -d
docker compose ps
```

Open `http://192.168.1.10:3000` to run the AdGuard setup wizard.

Two things have changed recently. [AdGuard Home v1.0.0](https://github.com/AdguardTeam/AdGuardHome/releases/tag/v1.0.0) removed the `--host` and `--port` flags, so older tutorials that use them are now wrong. New installs also default to Cloudflare as the upstream DNS instead of Quad9. If that matters to you, change it in the settings.

## Step 3: Remote access with Tailscale

**Why now:** once DNS works at home, you'll want to reach it and the admin UIs from outside, and to fix things while you're away. I use Tailscale and have no inbound port forwards at home.

The [free Personal plan](https://tailscale.com/pricing) allows up to 6 users and unlimited devices, for non-commercial use. To reach LAN devices that can't run Tailscale themselves, make one machine a [subnet router](https://tailscale.com/kb/1019/subnets):

```bash
echo 'net.ipv4.ip_forward = 1' | sudo tee -a /etc/sysctl.d/99-tailscale.conf
echo 'net.ipv6.conf.all.forwarding = 1' | sudo tee -a /etc/sysctl.d/99-tailscale.conf
sudo sysctl -p /etc/sysctl.d/99-tailscale.conf
sudo tailscale set --advertise-routes=192.168.1.0/24
```

Then approve the route in the admin console (Machines → Subnets → Review). If subnet routes "don't work", an unapproved route or IP forwarding that's switched off is the usual cause.

You can't add your own records to MagicDNS, so [point Tailscale's DNS at your AdGuard Home](https://tailscale.com/kb/1054/dns). Use its tailnet IP, either as a global nameserver or as a split-DNS nameserver for your internal domain only. Before you turn on "Override DNS servers", make sure every device can actually reach that nameserver.

The trade-off: "no port forwards" now depends on Tailscale's hosted coordination. If that bothers you, [Headscale](https://raw.githubusercontent.com/juanfont/headscale/HEAD/README.md) replaces the coordination server and keeps the official clients.

## Step 4: Names and HTTPS with Caddy

**Why now:** by this point you're juggling several `host:port` addresses. I use Caddy as a reverse proxy to give each service a name and HTTPS. The minimal config from [Caddy's docs](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) is this:

```
example.com {
	reverse_proxy localhost:3001
}
```

The hard part is certificates, and there are [three main options](https://caddyserver.com/docs/automatic-https):

- **Public certificates over HTTP** need ports 80/443 reachable, which conflicts with having no port forwards.
- **Caddy's internal CA** works without open ports. Its root certificate must be trusted on every client, and when Caddy runs in a container it can't reliably install that root for you. If certificates "don't work" on your phones, this is usually why.
- **The DNS challenge** needs no open ports, but Caddy needs credentials for your DNS provider, and provider support is a community effort.

That example assumes Caddy runs on the same machine, outside Docker. For it to reach Uptime Kuma, change the address on that port line to `127.0.0.1`. The service then answers only through Caddy.

## Step 5: Uptime checks with Uptime Kuma

**Why now:** with several services running, you want to hear that one stopped answering before someone else on the network tells you. I use Uptime Kuma for this. It's already in the compose file above. Open `http://192.168.1.10:3001` and add a separate monitor for DNS and for each service.

Stay on the [2.x line](https://github.com/louislam/uptime-kuma/releases). 3.0 is still in beta. Keep its data on a local disk or volume, because [NFS isn't supported](https://github.com/louislam/uptime-kuma).

## What to skip for now

- **Kubernetes:** it schedules work across many machines, and one mini PC isn't many machines.
- **Clustering Proxmox nodes:** a cluster ties the nodes' updates and quorum together. [It goes read-only when quorum is lost, and two nodes need a QDevice](https://pve.proxmox.com/wiki/Cluster_Manager). At this scale, standalone nodes are simpler. I don't cluster mine.
- **A VPN mesh you wrote yourself:** you'd own key exchange, NAT traversal and DNS. Even people who self-host the control plane usually keep the Tailscale clients.
- **Auto-updaters:** they change running services with no review and no record. The best-known one, [Watchtower, was archived in December 2025](https://github.com/containrrr/watchtower). AdGuard's v1.0 and Uptime Kuma's v2 migration are the kind of changes to read about before they land. I take updates as pull requests instead.

The fair objection to all of this is that plumbing isn't fun, and some people say to start with one app you actually care about. If plumbing first would kill your motivation, that's a real cost. The case for these five is that everything else sits on names, DNS and remote access.
