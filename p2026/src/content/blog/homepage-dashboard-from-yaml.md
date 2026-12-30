---
title: "Homepage dashboard setup with YAML in Git"
description: "Set up Homepage from YAML in Git, without the Docker socket."
pubDate: 2026-11-14
tags: ["homepage", "self-hosting", "docker"]
project: "home-lab"
topic: "home-lab"
draft: false
---

I've built a home-lab dashboard with [Homepage](https://gethomepage.dev/) in Docker Compose. Its config is a few YAML files in Git, plus a script that copies them into place. That means I can review and diff every change, and rebuild the dashboard from the repo. Two things are left out on purpose: the Docker socket, and any secrets in the files.

This post explains those decisions and gives you an example to start from. The example adds a read-only config mount, which is a pattern from Homepage's source and other people's reports, not something I'm describing from my own setup.

All names and addresses below are placeholders (`example.com`, `192.168.1.10`). Swap in your own.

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
      - /srv/homepage/config:/app/config:ro
    environment:
      HOMEPAGE_ALLOWED_HOSTS: dash.example.com,192.168.1.10:3000
      LOG_TARGETS: stdout            # otherwise it tries to write /app/config/logs
      HOMEPAGE_VAR_ADGUARD_USER: ${HOMEPAGE_VAR_ADGUARD_USER:?missing}
      HOMEPAGE_VAR_ADGUARD_PASSWORD: ${HOMEPAGE_VAR_ADGUARD_PASSWORD:?missing}
    # No /var/run/docker.sock mount, and no socket proxy.
    #
    # What container status would cost:
    #   Option A: mount /var/run/docker.sock. Homepage must then run as root
    #     (or in the docker group). Homepage's docs call that "not the
    #     recommended method of integration".
    #   Option B: a socket proxy (e.g. tecnativa/docker-socket-proxy) with
    #     CONTAINERS=1, POST=0. That still allows GET on container inspect,
    #     whose response includes Config.Env: every container's environment
    #     variables, including other apps' secrets.
    #   Plus a docker.yaml entry and server:/container: keys on each service.
    #   Every tile here already gets status from the app's own API, so neither
    #   option buys anything.
```

`${VAR:?missing}` makes Compose [stop with an error](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) if the variable is unset or empty. The values come from your shell or from a `.env` file next to `compose.yaml`. Compose reads the whole `.env`, but only the two named variables reach the container. Keep `.env` out of Git.

`HOMEPAGE_ALLOWED_HOSTS` has been [required since v1.0](https://gethomepage.dev/installation/) for anything other than `localhost:3000`. The docs say it "may need port". If you get a host validation error, check the log for the exact host string and add that. Don't set it to `*`.

## Why no Docker socket or socket proxy

The Docker socket is the file programs use to control Docker on the host. Homepage can use it to show whether each container is running. A socket proxy sits in between and allows only some requests.

I tried a socket proxy and then removed it. No tile needed it. And the minimum permission for container status also allowed reading every container's environment. Homepage's [documented proxy setup](https://gethomepage.dev/configs/docker/) uses `CONTAINERS=1` and `POST=0`, so it can only read. But in the [Docker Engine API spec](https://raw.githubusercontent.com/moby/moby/master/api/swagger.yaml), the inspect response includes `Config.Env`. So read-only access still exposes everything I'd been careful to keep out of the YAML.

The trade-off is real. Container status is a big reason people choose Homepage, and I'm giving it up. For my tiles, the app's own API already says whether the app is up.

## Mounting the config read-only: three catches

These come from Homepage's source code and other people's reports, so test them on your own version.

1. **Every skeleton file must exist.** Skeleton files are Homepage's default configs. On load, it [copies in any that are missing](https://raw.githubusercontent.com/gethomepage/homepage/main/src/utils/config/config.js) and exits if the copy fails. On a `:ro` mount, that means an `EROFS` (read-only file system) error and a dead container. One fix users report is to commit empty stubs for `docker.yaml`, `kubernetes.yaml`, `proxmox.yaml`, `custom.css` and `custom.js`. Check the [skeleton directory](https://github.com/gethomepage/homepage/tree/main/src/skeleton) for the version you pin, in case the list has changed.
2. **Logs need another target.** By default, Homepage writes logs to `config/logs`. Hence `LOG_TARGETS: stdout`.
3. **PUID/PGID can trigger a `chown`.** These variables set the user the container runs as. The entrypoint runs as root by default and skips `chown`. If you set a non-zero PUID, `chown` the host directory to that user first so the entrypoint has nothing to change.

Mount the directory, not single files. Users report that a single-file bind mount keeps serving the old copy after the file is replaced.

## The script that copies config into place

Save this as `sync-homepage.sh` next to the `config` folder and make it executable:

```bash
#!/usr/bin/env bash
# sync-homepage.sh [--dry-run]: copy repo config to the host dir Homepage mounts
set -euo pipefail
src="$(dirname "$0")/config"; dst="/srv/homepage/config"
dry=""; [[ "${1:-}" == "--dry-run" ]] && dry="echo"
for f in settings services widgets bookmarks docker kubernetes proxmox; do
  $dry install -m 0644 "$src/$f.yaml" "$dst/$f.yaml"
done
for f in custom.css custom.js; do $dry install -m 0644 "$src/$f" "$dst/$f"; done
grep -rhoE '\{\{HOMEPAGE_(VAR|FILE)_[A-Z0-9_]+\}\}' "$src" | sort -u   # vars to supply
```

The last line prints every placeholder the YAML uses. Compare that list against `environment:` in Compose.

## Deploying it

From the repo directory, create the stubs once and commit them:

```bash
touch config/docker.yaml config/kubernetes.yaml config/proxmox.yaml config/custom.css config/custom.js
echo '# Intentionally empty. No Docker integration; see compose.yaml for why.' > config/docker.yaml
```

Then create the target directory, preview the sync, run it, and start the container:

```bash
sudo mkdir -p /srv/homepage/config
./sync-homepage.sh --dry-run
sudo ./sync-homepage.sh
docker compose up -d
```

Reports differ on whether YAML edits apply on a page refresh. Restarting the container after each sync is the safe default.

## Checking the mount is read-only

Open `http://192.168.1.10:3000`. Each tile should load its data, with the wiki tile as a plain link.

Then confirm the mount really is read-only. Docker's [bind-mount docs](https://docs.docker.com/engine/storage/bind-mounts/) say `:ro` is ignored when bind mounts are used "with services", so don't take it on trust:

```bash
docker inspect homepage
```

Under `Mounts`, the `/app/config` entry should show `"RW": false`.

## Before you expose it or turn on login

Homepage v2.0 added [optional built-in login](https://gethomepage.dev/installation/). The docs still say to put public deployments behind a reverse proxy, VPN or similar, and that there's no rate limiting on password attempts.

Two published security holes show why the version matters:

- The login was [bypassable from 2.0.0 to 2.5.0](https://github.com/gethomepage/homepage/security/advisories/GHSA-qxcr-4rv3-v23r). An unauthenticated user could use the widget proxy to query backends. It's fixed in 2.6.0.
- An [earlier advisory](https://github.com/gethomepage/homepage/security/advisories/GHSA-669x-4pg4-w24r) covered client-chosen requests sent upstream with the widget's stored credentials attached. It's fixed in 2.2.0.

Pin the version, and still read the [release notes](https://github.com/gethomepage/homepage/releases) and update.

Read the v2 [MCP endpoint](https://gethomepage.dev/configs/mcp/) docs before you turn it on.
