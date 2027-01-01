---
title: "Updating pinned Docker Compose images with Dependabot"
description: "Pin Compose image tags and let Dependabot open pull requests you review and deploy."
pubDate: 2026-11-12
tags: ["dependabot", "docker-compose", "self-hosting"]
project: "home-lab"
topic: "servers"
draft: false
---

I keep my Docker Compose files in Git and set up Dependabot to check them on a schedule. When a pinned image has a newer tag, it opens a pull request (PR). Nothing on the server changes until you merge it and deploy.

The repository names, paths and image tags below are placeholders.

## Why Dependabot instead of Watchtower or Renovate

I ruled out two kinds of tool. A hosted third-party update app would need write access to the repository. Tools that update running containers skip the repository entirely, so Git stops being the record of what's running. The best-known one, Watchtower, was [archived in December 2025](https://github.com/containrrr/watchtower/discussions/1993), though community forks carry it on.

Dependabot is built into GitHub, needs no extra app and only opens PRs. That's why I picked it. The trade-off is that it only runs on GitHub.

[Renovate](https://docs.renovatebot.com/docker/) does more: digest pinning, a dependency dashboard, finer rules, and it runs on Gitea, Forgejo and GitLab. Self-hosting it avoids the write-access problem, but then it's one more service to run.

## Example repository with pinned Compose images

```
.
├── .github/
│   └── dependabot.yml
└── stacks/
    ├── web/
    │   └── compose.yaml
    └── db/
        └── compose.yaml
```

`stacks/web/compose.yaml`:

```yaml
services:
  proxy:
    image: caddy:X.Y.Z-alpine
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data

volumes:
  caddy_data:
```

`stacks/db/compose.yaml`:

```yaml
services:
  postgres:
    image: postgres:18.7
    restart: unless-stopped
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/pg_password
    secrets:
      - pg_password
    volumes:
      # 18+ images: mount the parent directory, not .../data
      - pg_data:/var/lib/postgresql

secrets:
  pg_password:
    file: ./pg_password.txt

volumes:
  pg_data:
```

Replace `X.Y.Z` with a current Caddy release tag from Docker Hub, and check the Postgres tag there too before you copy. Keep `pg_password.txt` out of Git.

Name the files `compose.yaml`. Dependabot only scans file names it recognises, and [reports differ on which `docker-compose-*.yml` variants match](https://github.com/dependabot/dependabot-core/issues/12134). Write each tag literally in the file. One public report says images pulled in through Compose `include:` are missed.

After a deploy, I run a script that checks what's running against the versions in the Compose files. It reads them from the files themselves, so a bump is a one-line change and there's no second list to drift.

## The dependabot.yml for Docker Compose

`.github/dependabot.yml`:

```yaml
version: 2
updates:
  # Container images in every stack
  - package-ecosystem: "docker-compose"
    directories:
      - "/stacks/*"
    schedule:
      interval: "weekly"
      time: "06:00"
      timezone: "UTC"
    cooldown:
      default-days: 3          # Compose supports default-days only
    groups:
      minor-and-patch:
        applies-to: version-updates
        patterns:
          - "*"
        update-types:
          - "minor"
          - "patch"
    ignore:
      # Major PostgreSQL versions need a dump/restore or pg_upgrade: do those by hand
      - dependency-name: "postgres"
        update-types: ["version-update:semver-major"]

  # The GitHub Actions your workflows use
  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "monthly"
    cooldown:
      default-days: 3
    groups:
      actions:
        patterns:
          - "*"
```

A few details from the [options reference](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference):

- **The ecosystem is `docker-compose`, not `docker`.** The `docker` ecosystem reads Dockerfiles and Kubernetes YAML. Pointed at a folder with only Compose files, it finds nothing.
- **`directories` (plural) accepts globs, meaning wildcards like `*`. `directory` doesn't.** Pointing at `/` won't scan the subfolders.
- **Cooldown is the wait between a release and its PR.** Since July 2026, Dependabot [waits three days by default](https://blog.github.com/security/supply-chain-security/the-case-for-a-cooldown-why-dependabot-now-waits-before-issuing-version-updates/). I set three explicitly. For Compose only `default-days` is supported. The `semver-major-days`-style keys are not, so majors are handled with `ignore`. For ghcr.io images, publication dates aren't available, so [the cooldown may not apply at all](https://raw.githubusercontent.com/dependabot/dependabot-core/main/docker/README.md).
- **Grouping is optional.** With this config, minor and patch bumps arrive together as one PR. Majors still come one PR each, and Postgres majors don't come at all. Without grouping, each image bump is its own PR. That's easier to try as a single change, but you review more PRs. By default Dependabot keeps at most five version-update PRs open per entry.
- **The second entry covers the actions in your workflows.** If you pin to a commit SHA, it [updates the version comment on the same line](https://blog.github.com/changelog/2022-10-31-dependabot-now-updates-comments-in-github-actions-workflows-referencing-action-versions/): `uses: actions/checkout@<full-commit-sha> # v7.0.1`.

## Check which Compose files Dependabot found

Commit the file, then go to **Insights → Dependency graph → Dependabot**. Open the ⋯ menu next to the package manager to see [which files it monitors](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/manage-your-dependency-security/list-configured-dependencies). Both `compose.yaml` files should be listed. I haven't confirmed that the `/stacks/*` glob expands for `docker-compose` in particular, so this check matters. If a file is missing, list each stack directory explicitly.

Also check that `postgres` matches the official image in the ignore rule. On any Dependabot PR, comment:

```
@dependabot show postgres ignore conditions
```

## What Dependabot won't open PRs for

- **Floating tags.** `latest` or `stable` never changes, so there's nothing to bump. [Chainguard's guide](https://www.chainguard.dev/docs/chainguard/containers/security-and-compliance/updating-containers/dependabot) says this directly. I couldn't find a GitHub page that does.
- **Rebuilds under the same tag.** A pinned tag can still change. Official images rebuild existing tags, so `docker compose pull` can fetch different bits with no change to the file. A digest (`tag@sha256:…`) names one exact build instead. Dependabot maintains a digest if one is already there, but it won't add one. Adding them would surface rebuilds as changes too, at the cost of more PRs to review.
- **Security updates.** Compose [isn't supported for Dependabot security updates](https://docs.github.com/en/code-security/dependabot/ecosystems-supported-by-dependabot/supported-ecosystems-and-repositories).

Two tag quirks are also worth knowing. Suffixes must match, so `-alpine` only moves to `-alpine`. If a tag carries a build hash, Dependabot doesn't compare the hash, so check that one by hand.

## Review, test and deploy one PR

1. Read the release notes for every version between old and new. Look for breaking changes, migrations, and renamed env vars or volume paths.
2. If it's a major version or a database, stop. Take a backup and plan the migration separately. Postgres majors change the [on-disk format](https://www.postgresql.org/docs/current/upgrading.html). The official image also moved its volume path in 18, so a 17→18 bump is not one line.
3. Try it on a copy. Use a test host, or a throwaway Compose project with a copy of the volume:

   ```bash
   docker compose pull
   docker compose up -d
   ```

   Check the logs and the app.
4. Merge and deploy. Merging alone doesn't change the server. If you deploy by hand, run this on the server in the stack directory:

   ```bash
   git pull
   docker compose pull
   docker compose up -d
   ```

To roll back, revert the commit and redeploy. A revert won't undo a database migration, so for that you need the backup.
