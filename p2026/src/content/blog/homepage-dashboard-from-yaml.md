---
title: "Homepage dashboard setup with YAML in Git"
description: "Set up Homepage from YAML in Git, without the Docker socket."
pubDate: 2026-11-14
tags: ["homepage", "self-hosting", "docker"]
project: "home-lab"
topic: "home-lab"
draft: false
---

I've built a home-lab dashboard with [Homepage](https://gethomepage.dev/) in Docker Compose. The config is a few YAML files in Git, and a script copies them into place. I tried adding a Docker socket proxy and took it out again, because no tile needed it.

All names and addresses below are placeholders (`example.com`, `192.168.1.10`). Swap in your own.

## Why no Docker socket or socket proxy

The Docker socket is the file programs use to control Docker on the host. Homepage can use it to show whether each container is running. A socket proxy sits in between and allows only some requests.

The minimum permission for container status also allowed reading every container's environment. Homepage's [documented proxy setup](https://gethomepage.dev/configs/docker/) uses `CONTAINERS=1` and `POST=0`, so it can only read. But in the [Docker Engine API spec](https://raw.githubusercontent.com/moby/moby/master/api/swagger.yaml), the inspect response includes `Config.Env`: every container's environment variables, including other apps' secrets.

So I don't get container status, which is a big reason people choose Homepage. For my tiles, the app's own API already says whether the app is up.

## The Homepage config folder

Homepage reads its config from `/app/config` inside the container. I wrote `settings.yaml`, `services.yaml`, `widgets.yaml` and `bookmarks.yaml`, and checked every widget field name against the docs before using it. Below is a trimmed example with two services, one info widget and one bookmark group. It's an illustration, not a copy of my files.

`config/settings.yaml`:

```yaml
title: Lab
theme: dark
hideErrors: false
```

`config/services.yaml`:

```yaml
- Network:
    - AdGuard Home:
        href: http://dns.example.com
        description: DNS filtering
        widget:
          type: adguard
          url: http://dns.example.com
          # Credentials are referenced, never written here.
          username: "{{HOMEPAGE_VAR_ADGUARD_USER}}"
          password: "{{HOMEPAGE_VAR_ADGUARD_PASSWORD}}"
          fields: ["queries", "blocked"]

- Docs:
    - Wiki:
        href: http://wiki.example.com
        description: House notes
        # Left as a link on purpose: Homepage has no wiki widget, and a
        # Custom API tile would need another token for a page count.
```

`config/widgets.yaml`:

```yaml
- datetime:
    text_size: xl
    format:
      timeStyle: short
```

`config/bookmarks.yaml`:

```yaml
- Reference:
    - Homepage docs:
        - abbr: HP
          href: https://gethomepage.dev/
```

A few notes on these files:

- **Some tiles are plain links, on purpose.** A tile with only `href` is a link, and the reason is written in the file next to it. The wiki above shows the pattern: Homepage has [no dedicated wiki widget](https://gethomepage.dev/widgets/), and a Custom API tile would mean one more token on the dashboard for a number I don't need.
- **`datetime` needs no extra mounts.** The [`resources`](https://gethomepage.dev/widgets/info/resources/) widget reports the *container's* CPU and memory, not the host's.
- **Quote secrets.** The [Homepage configuration docs](https://gethomepage.dev/configs/) say quoting strings with special characters is "especially important for API keys".

## Keeping secrets out of the YAML

Secrets appear in my YAML only as `{{HOMEPAGE_VAR_*}}` placeholders. Homepage [replaces each one](https://gethomepage.dev/installation/docker/) with the environment variable of the same name. I pass each variable to the container by name rather than loading a whole env file into it.

The AdGuard widget, for example, needs a username and password, because AdGuard Home's API uses [Basic auth with web-user credentials](https://github.com/AdguardTeam/AdGuardHome/blob/master/openapi/README.md).

## The Docker Compose file

```yaml
services:
  homepage:
    image: ghcr.io/gethomepage/homepage:v2.11.0   # pinned; bump deliberately
    container_name: homepage
    ports:
      - "192.168.1.10:3000:3000"      # bind to the LAN address only
    volumes:
      - /srv/homepage/config:/app/config
    environment:
      HOMEPAGE_ALLOWED_HOSTS: dash.example.com,192.168.1.10:3000
      HOMEPAGE_VAR_ADGUARD_USER: ${HOMEPAGE_VAR_ADGUARD_USER:?missing}
      HOMEPAGE_VAR_ADGUARD_PASSWORD: ${HOMEPAGE_VAR_ADGUARD_PASSWORD:?missing}
```

`${VAR:?missing}` makes Compose [stop with an error](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) if the variable is unset or empty. The values come from your shell or from a `.env` file next to `compose.yaml`. Compose reads the whole `.env`, but only the two named variables reach the container. Keep `.env` out of Git.

`HOMEPAGE_ALLOWED_HOSTS` has been [required since v1.0](https://gethomepage.dev/installation/) for anything other than `localhost:3000`. The docs say it "may need port". If you get a host validation error, check the log for the exact host string and add that. Don't set it to `*`.

## The script that copies config into place

Save this as `sync-homepage.sh` next to the `config` folder and make it executable:

```bash
#!/usr/bin/env bash
# sync-homepage.sh [--dry-run]: copy repo config to the host dir Homepage mounts
set -euo pipefail
src="$(dirname "$0")/config"; dst="/srv/homepage/config"
dry=""; [[ "${1:-}" == "--dry-run" ]] && dry="echo"
for f in settings services widgets bookmarks; do
  $dry install -m 0644 "$src/$f.yaml" "$dst/$f.yaml"
done
grep -rhoE '\{\{HOMEPAGE_(VAR|FILE)_[A-Z0-9_]+\}\}' "$src" | sort -u   # vars to supply
```

The last line prints every placeholder the YAML uses. Compare that list against `environment:` in Compose.

## Deploying it

From the repo directory, create the target directory, preview the sync, run it, and start the container:

```bash
sudo mkdir -p /srv/homepage/config
./sync-homepage.sh --dry-run
sudo ./sync-homepage.sh
docker compose up -d
```

Open `http://192.168.1.10:3000`. Each tile should load its data, with the wiki tile as a plain link.

You'll find extra files in `/srv/homepage/config` afterwards. Homepage [copies in a default](https://raw.githubusercontent.com/gethomepage/homepage/main/src/utils/config/config.js) for any config file that's missing, and writes its logs there too, so the folder has to stay writable.

Reports differ on whether YAML edits apply on a page refresh. Restarting the container after each sync is the safe default.

## Before you expose it or turn on login

Homepage v2.0 added [optional built-in login](https://gethomepage.dev/installation/). The docs still say to put public deployments behind a reverse proxy, VPN or similar, and that there's no rate limiting on password attempts.

Two published security holes show why the version matters:

- The login was [bypassable from 2.0.0 to 2.5.0](https://github.com/gethomepage/homepage/security/advisories/GHSA-qxcr-4rv3-v23r). An unauthenticated user could use the widget proxy to query backends. It's fixed in 2.6.0.
- An [earlier advisory](https://github.com/gethomepage/homepage/security/advisories/GHSA-669x-4pg4-w24r) covered client-chosen requests sent upstream with the widget's stored credentials attached. It's fixed in 2.2.0.

Pin the version, and still read the [release notes](https://github.com/gethomepage/homepage/releases) and update.
