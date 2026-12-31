---
title: "Caddy 'module not registered: dns.providers' fixed"
description: "Standard Caddy has no DNS provider modules. Build an image that includes yours."
pubDate: 2026-12-31
tags: ["caddy", "docker", "dns"]
project: "home-lab"
draft: false
---

The standard Caddy build has no DNS provider modules, so `dns cloudflare` in your Caddyfile points at code that isn't there. Build Caddy with your provider's module, or remove the `dns` line if you don't need the DNS challenge.

This is the full error:

```text
adapting config using caddyfile: parsing caddyfile tokens for 'tls': getting module named 'dns.providers.cloudflare': module not registered: dns.providers.cloudflare, at Caddyfile:3
```

I hit it in November 2025 with the standard image. On 2026-12-31 I reproduced it and tested the fix with Caddy 2.11.9, from the official `caddy:2` image, in throwaway containers.

## Build an image with the module

Save this as `Dockerfile`:

```dockerfile
FROM caddy:2-builder AS builder
RUN xcaddy build --with github.com/caddy-dns/cloudflare

FROM caddy:2
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
```

The first stage compiles Caddy with the module. The second puts that binary into the normal image. Build it:

```bash
docker build -t caddy-dns .
```

Mine took about a minute on 4 cores. Now check that the module is there:

```bash
docker run --rm caddy-dns caddy list-modules | grep dns.providers
```

It should print:

```text
dns.providers.cloudflare
```

On the standard image, `caddy list-modules | grep -c dns.providers` prints `0`. With the new build, the Caddyfile that failed now validates. I didn't request a real certificate in this test, so it proves the module loads, not that your token works.

Not on Cloudflare? Find your provider in the [caddy-dns repositories](https://github.com/caddy-dns) and swap the module path. The options after the provider name vary, so check its README.

## Ask first whether you need the DNS challenge

I didn't. HTTPS was already handled in front of Caddy, so plain HTTP behind it was simpler, and I had no use for the module.

You need the DNS challenge in two common cases:

- **You want a wildcard certificate**, such as `*.example.com`. [Let's Encrypt requires the DNS challenge](https://caddyserver.com/docs/automatic-https#wildcard-certificates) for those.
- **The internet can't reach your Caddy.** The [DNS challenge needs no open ports](https://caddyserver.com/docs/automatic-https#dns-challenge), because the proof is a DNS record.

If Caddy is public on ports 80 and 443 and you only need ordinary names, delete the `dns` line. Caddy gets those certificates without a plugin. If you're still deciding on the whole setup, I compared the options in [choosing a reverse proxy](/blog/choosing-a-reverse-proxy/).

## Give Caddy a small token, outside Git

For Cloudflare, create an API token, not a global API key. The [module's README](https://github.com/caddy-dns/cloudflare) asks for two permissions, on the domains Caddy manages:

- `Zone.Zone:Read`
- `Zone.DNS:Edit`

Put the token in a file called `caddy.env`:

```bash
CF_API_TOKEN=replace-with-your-token
```

Keep that file out of Git:

```bash
echo "caddy.env" >> .gitignore
chmod 600 caddy.env
```

Then use the variable in `conf/Caddyfile`:

```caddyfile
*.example.com {
	tls {
		dns cloudflare {env.CF_API_TOKEN}
	}
	respond "It works"
}
```

And save this as `compose.yaml`:

```yaml
services:
  caddy:
    build: .
    restart: unless-stopped
    env_file: caddy.env
    ports:
      - "80:80"
      - "443:443"
      - "443:443/udp"
    volumes:
      - ./conf:/etc/caddy
      - caddy_data:/data
      - caddy_config:/config

volumes:
  caddy_data:
  caddy_config:
```

I built this setup and validated it with a made-up token of the right length. I didn't start it or request a certificate. Build it, then validate before you start it:

```bash
docker compose build
docker compose run --rm caddy caddy validate --config /etc/caddy/Caddyfile
docker compose up -d
docker compose logs -f caddy
```

The logs show whether the certificate request succeeds.

## The next error is usually the token

Once the module loads, Caddy starts reading your token. I triggered the first message myself. The others come from the module's source and README:

- **`missing API token`**: the `dns cloudflare` line has no value. This also happens if you write `{$CF_API_TOKEN}` and the variable is empty, because [that form is replaced before the file is parsed](https://caddyserver.com/docs/caddyfile/concepts#environment-variables).
- **`API token '' appears invalid`**: the `{env.CF_API_TOKEN}` form found nothing. Check that the container gets the env file.
- **`API token '...' appears invalid`** with a value inside: the format is wrong, often from stray quotes or braces. The message prints the value, so remove it before you paste logs into a forum.
- **`expected 1 zone, got 0`**: Caddy looked up your domain through a local DNS server or hosts file. The README suggests adding `resolvers 1.1.1.1` inside the `tls` block.

The first three checks only look at whether a token is there and has the right shape. A well-formed token with the wrong permissions fails later, when Caddy asks for the certificate.

## Pin versions, because you own the updates now

A custom image doesn't update when `caddy:2` does. You have to rebuild it. I'd pin all three versions, so that a rebuild only changes what you meant to change:

```dockerfile
FROM caddy:2.11.9-builder AS builder
RUN xcaddy build --with github.com/caddy-dns/cloudflare@v0.2.4

FROM caddy:2.11.9
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
```

Those were the current releases on 2026-12-31, and this build worked in my test. Keep the two Caddy versions the same. To update, change the numbers and run:

```bash
docker compose build --pull
docker compose up -d
docker compose exec caddy caddy version
```

If you leave the module unpinned, Docker can reuse the cached build step and keep the old module. `docker compose build --no-cache --pull` forces a fresh one.

## Without Docker, you have other options

- **The [download page](https://caddyserver.com/download)** gives you a binary with the modules you tick. It says it comes with no guarantees or SLAs.
- **[`caddy add-package`](https://caddyserver.com/docs/command-line#caddy-add-package)** replaces the installed binary with one that includes the module. It's marked experimental, and it also moves you to the latest Caddy. Restart Caddy afterwards. Avoid it in a container: the change is lost when the container is recreated.
- **Distro packages** don't solve it alone. The [official packages](https://caddyserver.com/docs/install) contain only the standard modules. On Debian and Ubuntu, the docs show how to [keep the package's service files with a custom binary](https://caddyserver.com/docs/build#package-support-files-for-custom-builds-for-debianubunturaspbian).

## Still not registered? Check which Caddy is running

If you built the image and the error stays, the old binary is probably still in use. Look for these:

- `compose.yaml` still says `image: caddy:2` instead of `build: .`
- you rebuilt the image but didn't run `docker compose up -d`
- the provider name in the Caddyfile doesn't match the module you built
- outside Docker, the service runs a different `caddy` from the one in your shell

Ask the Compose image directly:

```bash
docker compose run --rm caddy caddy list-modules | grep dns.providers
```

If that prints nothing, the problem is the build. If it prints your provider, recreate the container and check the name in your Caddyfile.
