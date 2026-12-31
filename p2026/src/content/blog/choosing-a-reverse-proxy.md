---
title: "Nginx Proxy Manager, Caddy, Traefik or nginx?"
description: "Which reverse proxy to pick for self-hosted services, based on how you like to work."
pubDate: 2026-11-09
tags: ["reverse-proxy", "networking", "self-hosting"]
project: "home-lab"
topic: "home-lab"
draft: false
---

You have a few self-hosted services on different ports and you want proper names and HTTPS. A reverse proxy does that: it takes every request and passes it to the right service. Any of the four popular ones can do the job. What differs is how you tell them what to do: fill in a form (Nginx Proxy Manager), edit a file (Caddy or plain nginx), or label your containers (Traefik).

This post helps you pick one, shows what setting up each style involves, and ends with a way to switch without breaking things.

## Which reverse proxy should you pick?

| If you... | Pick | You may regret it if... |
|---|---|---|
| want it working tonight and prefer forms | Nginx Proxy Manager | you want to review changes in Git |
| want one short, readable file in Git | Caddy | you need the DNS challenge and don't want a custom build |
| add and remove containers all the time | Traefik | your setup rarely changes |
| already know nginx, or need unusual rules | nginx | you expected built-in wildcard certificates |

I ran Nginx Proxy Manager (NPM) first and [replaced it with Caddy](/blog/left-nginx-proxy-manager-for-caddy/). I wanted the proxy configured as code in a repo, so I could automate changes and check them before they go live. I do miss the UI. Caddy now runs on a small VPS in front and on a home server. The Traefik and plain nginx parts come from their documentation.

The examples below are also assembled from the docs, and I haven't run these exact files. `example.com` and everything under it is a placeholder.

## First, do you need the DNS challenge?

This question can overrule the table. To get a certificate, you prove you control the name. The usual methods need port 80 or 443 reachable from the internet. The [DNS challenge](https://letsencrypt.org/docs/challenge-types/) uses a DNS record instead, so nothing has to be opened.

It's also the only way to get a wildcard from Let's Encrypt: one certificate for `*.example.com`, which covers names like `photos.example.com`. That matters because every certificate name goes into [public certificate logs](https://letsencrypt.org/docs/ct-logs/), even for a service that only answers at home. A wildcard avoids listing each name. The trade-off is that your proxy now holds credentials that can edit your DNS.

Support varies:

- **Caddy** needs a build that includes your DNS provider's module.
- **NPM** has it in the form, but its [recent release notes](https://github.com/NginxProxyManager/nginx-proxy-manager/releases) warn that DNS plugins may not work as expected after upgrading.
- **Traefik** configures it through [provider settings](https://doc.traefik.io/traefik/reference/install-configuration/tls/certificate-resolvers/acme/).
- **nginx** needs a separate tool for it.

## Caddy: one short file

Here are two services: `whoami`, which echoes the request it receives, and a static page. Both names must resolve to your host, with ports 80 and 443 reachable from the internet.

Create a shared network once:

```bash
docker network create proxy
```

In a new folder, save this as `compose.yaml`:

```yaml
name: caddy-proxy

services:
  caddy:
    image: caddy:2
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
      - "443:443/udp"
    volumes:
      - ./conf:/etc/caddy
      - ./site:/srv
      - caddy_data:/data
      - caddy_config:/config
    networks: [proxy]

  whoami:
    image: traefik/whoami
    networks: [proxy]

volumes:
  caddy_data:
  caddy_config:

networks:
  proxy:
    external: true
```

Put an `index.html` in `site/`, and save this as `conf/Caddyfile`:

```caddyfile
whoami.example.com {
	reverse_proxy whoami:80
}

static.example.com {
	root /srv
	file_server
}
```

Start it and check both names:

```bash
docker compose up -d
curl -sS https://whoami.example.com/
curl -sS https://static.example.com/
```

The first should print the request details, the second your page. Caddy [gets and renews the certificates](https://caddyserver.com/docs/automatic-https) by itself, and keeps them in `/data`, so don't delete that volume. It also serves the static page directly. I do the same, with no extra web server container.

### Use the DNS challenge for names only reachable at home

Build Caddy with your provider's module. Cloudflare is just the example here. Save this as `Dockerfile` next to `compose.yaml`:

```dockerfile
FROM caddy:2-builder AS builder
RUN xcaddy build \
    --with github.com/caddy-dns/cloudflare

FROM caddy:2
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
```

In `compose.yaml`, replace Caddy's `image:` line with:

```yaml
    build: .
    environment:
      CF_API_TOKEN: ${CF_API_TOKEN}
```

Put the token in a `.env` file beside it, and keep that file out of Git. It needs [`Zone.Zone:Read` and `Zone.DNS:Edit`](https://github.com/caddy-dns/cloudflare). Then add this block above the two sites in the Caddyfile:

```caddyfile
*.example.com {
	tls {
		dns cloudflare {env.CF_API_TOKEN}
	}
	abort
}
```

Both sites reuse the wildcard certificate, and any other name gets its connection dropped. If Caddy says `module not registered`, it's still running the standard image. Here's [the full fix](/blog/caddy-dns-module-not-registered/).

### Or skip public certificates at home

If a name never leaves your house, Caddy can sign its own certificate:

```caddyfile
grafana.home.arpa {
	tls internal
	reverse_proxy grafana:3000
}
```

There's no DNS token and nothing in the public logs. The catch is that every device has to [trust Caddy's root certificate](https://caddyserver.com/docs/automatic-https#local-https), or browsers show a warning. That's fine for two laptops and tedious for a house full of phones and TVs. Your own DNS also has to answer for the name.

### Validate the Caddyfile, then reload

My Caddy config lives in Git and is validated before it's loaded. With the setup above, that looks like this:

```bash
docker compose exec -w /etc/caddy caddy caddy validate
docker compose exec -w /etc/caddy caddy caddy reload
```

Back up the `/data` volume as well as the config. It holds your certificates and, if you use `tls internal`, the root certificate your devices trust.

Reload, don't restart. If the new config fails to load, [the old one stays active](https://caddyserver.com/docs/command-line). The same docs say `validate` can occasionally reject a good config next to a running instance, because some modules need exclusive access to a resource. Reload is the final word.

## Traefik: containers describe themselves

The same two routes, with each one declared on its container:

```yaml
name: traefik-proxy

services:
  traefik:
    image: traefik:v3.8
    restart: unless-stopped
    command:
      - "--providers.docker=true"
      - "--providers.docker.exposedbydefault=false"
      - "--providers.docker.network=proxy"
      - "--entrypoints.web.address=:80"
      - "--entrypoints.web.http.redirections.entrypoint.to=websecure"
      - "--entrypoints.web.http.redirections.entrypoint.scheme=https"
      - "--entrypoints.websecure.address=:443"
      - "--certificatesresolvers.le.acme.email=admin@example.com"
      - "--certificatesresolvers.le.acme.storage=/letsencrypt/acme.json"
      - "--certificatesresolvers.le.acme.httpchallenge.entrypoint=web"
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - ./letsencrypt:/letsencrypt
    networks: [proxy]

  whoami:
    image: traefik/whoami
    networks: [proxy]
    labels:
      - "traefik.enable=true"
      - "traefik.http.routers.whoami.rule=Host(`whoami.example.com`)"
      - "traefik.http.routers.whoami.entrypoints=websecure"
      - "traefik.http.routers.whoami.tls.certresolver=le"
      - "traefik.http.services.whoami.loadbalancer.server.port=80"

  static:
    image: nginx:stable
    volumes:
      - ./site:/usr/share/nginx/html:ro
    networks: [proxy]
    labels:
      - "traefik.enable=true"
      - "traefik.http.routers.static.rule=Host(`static.example.com`)"
      - "traefik.http.routers.static.entrypoints=websecure"
      - "traefik.http.routers.static.tls.certresolver=le"
      - "traefik.http.services.static.loadbalancer.server.port=80"

networks:
  proxy:
    external: true
```

It uses the same ports as the Caddy example, so run one or the other. The same two `curl` commands check it.

For two services, that's a lot of text. It pays off when containers come and go, because a new service brings its own route. The cost is that Traefik needs the Docker API, and [its Docker provider docs](https://doc.traefik.io/traefik/reference/install-configuration/providers/docker/) call unrestricted access a security concern: someone who breaks into Traefik might reach the host.

I evaluated a tool that sets up public routes from container labels and didn't adopt it. My names rarely change, so it would add parts without saving work.

These styles are defaults, not walls. Traefik can also read routes from files, and a [third-party plugin](https://github.com/lucaslorentz/caddy-docker-proxy) gives Caddy labels.

## Nginx Proxy Manager: fill in a form

For `whoami`, add a proxy host with:

- **Domain Names:** `whoami.example.com`
- **Scheme:** `http`
- **Forward Hostname / IP:** `whoami`
- **Forward Port:** `80`, the container's own port
- **SSL Certificate:** Request a new Certificate
- **Force SSL:** on
- **Use DNS Challenge:** on, if the name isn't reachable from the internet

NPM must [share a Docker network](https://nginxproxymanager.com/advanced-config/) with the service. The static page needs its own web server container and a second proxy host.

NPM also does two things that take more work in Caddy: [access lists and TCP/UDP streams](https://nginxproxymanager.com/guide/), both set up in the same UI. Standard Caddy only handles HTTP, so forwarding something like a game server needs a plugin.

I think this is the easiest start of the four. The settings live in a database, though, which makes changes harder to review or copy than a text file.

Run 2.17.0 or later and keep the admin page on port 81 private. Several security holes were published in 2026, including [unlimited login attempts](https://cveawg.mitre.org/api/cve/CVE-2026-102334) in versions up to 2.16.0. If yours is updated, private and working, I see no need to move.

## Plain nginx: full control

nginx has extensive documentation and fine control. Older comparisons say it can't get certificates itself, but there is now an [official ACME module](https://nginx.org/en/docs/http/ngx_http_acme_module.html), available as a separate package. (ACME is the protocol for requesting certificates automatically.) It doesn't cover wildcards or the DNS challenge. I'd pick nginx if I already knew it well.

## Switch reverse proxies without breaking things

I ran Caddy next to the old proxy and compared the two until they behaved the same. Several things went wrong. Three are worth knowing about:

- **Services with the same name in two Compose files clashed**, and [the wrong container was stopped](/blog/docker-compose-same-service-name/). Give each file its own `name:`.
- **Pages redirected forever**, because something in front of Caddy already handled HTTPS. [An `http://` prefix fixes it](/blog/caddy-redirect-loop/).
- **The test proxy couldn't be reached** until it joined the right Docker network.

To do the same with the Caddy setup above:

1. Change its ports to `"8080:80"` and `"8443:443"`, and remove the UDP line.
2. If you aren't using the DNS challenge, put this at the top of the Caddyfile, for the test only. It makes Caddy sign its own certificates:

   ```caddyfile
   {
   	local_certs
   }
   ```

3. Start it, then compare a page the old proxy already serves:

   ```bash
   curl -sS -o old.txt https://static.example.com/
   curl -sS -k -o new.txt \
     --connect-to static.example.com:443:127.0.0.1:8443 \
     https://static.example.com/
   diff old.txt new.txt
   ```

   No output from `diff` means the pages match. `-k` skips the certificate check, so drop it if you use the DNS challenge. Don't diff `whoami`, since its output differs between proxies.

4. Test logins, uploads and WebSockets by hand.
5. Remove `local_certs`, stop the old proxy, restore the original ports and run `docker compose up -d`.
6. Repeat the checks without `-k` or `--connect-to`. Keep the old proxy's data until you're sure.

## Will you regret it in a year?

Probably not because of the interface. With a handful of services, that's easy to change. Certificates are the likelier problem: Let's Encrypt's default lifetime drops from 90 to [64 days on 10 February 2027](https://letsencrypt.org/2025/12/02/from-90-to-45), then to 45 days in 2028. It also [no longer emails you](https://letsencrypt.org/upcoming-features/) before one expires.

So whichever you pick, let it renew automatically, and set up an alert for when that fails.
