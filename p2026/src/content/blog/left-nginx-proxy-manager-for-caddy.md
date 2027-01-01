---
title: "I left Nginx Proxy Manager for a Caddyfile"
description: "Why I swapped a proxy UI for a text file, and what I miss."
pubDate: 2026-12-31
tags: ["caddy", "nginx-proxy-manager", "reverse-proxy"]
project: "home-lab"
draft: false
---

I moved from Nginx Proxy Manager (NPM) to Caddy because I wanted my reverse proxy configured as code, in a repo. That makes it faster to add a site, and it means the deployment can be automated and validated.

I miss the UI. I like UIs. But being able to format, check and deploy a text file wins for me. If you're happy filling in a form, you may not need to move at all.

## A new site is three lines

This is a complete Caddy site. The names are placeholders:

```caddyfile
whoami.example.com {
	reverse_proxy whoami:80
}
```

If the name is public and points at your server, with ports 80 and 443 reachable, Caddy [gets the certificate, renews it and redirects HTTP to HTTPS](https://caddyserver.com/docs/automatic-https). None of that needs another line.

For the same site, NPM's proxy host form asks for:

- **Domain Names:** `whoami.example.com`
- **Scheme:** `http`
- **Forward Hostname / IP:** `whoami`
- **Forward Port:** `80`
- **SSL Certificate:** request a new one
- **Force SSL:** on

That isn't a hard form. The difference is what you have afterwards. The three lines can sit in Git, show up in a diff and be copied for the next site.

What surprised me was how quick and easy this was to work with.

## Check the config before you deploy it

It feels like Terraform: you check the config before you deploy it. My routine is:

1. Keep a backup of the old Caddyfile.
2. Write the new one.
3. Format it.
4. Validate it.
5. Deploy it, and roll back if there are issues.

Here is that routine as commands. They're all in the [Caddy command docs](https://caddyserver.com/docs/command-line), and I ran the sequence, including the rollback, on a test site. It assumes a Compose service called `caddy`, with a local `conf` folder mounted at `/etc/caddy`.

Back up the file, then make your edit:

```bash
cp conf/Caddyfile conf/Caddyfile.bak
```

Format and validate it:

```bash
docker compose exec -w /etc/caddy caddy caddy fmt --overwrite
docker compose exec -w /etc/caddy caddy caddy validate
```

If `validate` reports an error, stop and fix it. Otherwise load the new config and check the site:

```bash
docker compose exec -w /etc/caddy caddy caddy reload
curl -I https://whoami.example.com/
```

To roll back, restore the old file and reload:

```bash
cp conf/Caddyfile.bak conf/Caddyfile
docker compose exec -w /etc/caddy caddy caddy reload
```

`validate` does more than look for typos. It loads and sets up the modules as if Caddy were starting. It can't tell you that you typed the wrong port for a service, though, so still check the site.

Today my changes go through a pull request and an automated deploy. I wrote up [how to validate and roll back a Caddy deploy](/blog/caddy-deploy-validate-rollback/) separately.

## What broke on the way

In November 2025 I ran Caddy next to the old proxy as a test, until it behaved the same. These are some of the things that went wrong.

**A test stopped a live container.** Two Compose setups had a service with the same name, and starting one stopped the other. See [why the same service name can stop a container](/blog/docker-compose-same-service-name/).

**One redirect never ended.** A service in front already handled HTTPS, and Caddy was redirecting to HTTPS as well. See [how to fix a Caddy redirect loop](/blog/caddy-redirect-loop/).

**I pasted nginx syntax into Caddy.** The two formats look similar enough to tempt you, but Caddy doesn't read nginx directives. See [what to write instead](/blog/nginx-to-caddy-unrecognized-directive/).

**The standard image couldn't use my DNS provider.** Getting certificates through DNS needs a provider module, and the standard image doesn't include one. See [how to add the missing module](/blog/caddy-dns-module-not-registered/).

The fixes in those posts were tested on 31 December 2026 with Caddy 2.11.9, using the official `caddy:2` image in throwaway containers.

## What Nginx Proxy Manager still does better

NPM's [stated goal](https://github.com/NginxProxyManager/nginx-proxy-manager) is to be as simple as possible, and its [feature list](https://nginxproxymanager.com/guide/) covers things a plain Caddyfile makes you work for:

- **A form for everything.** You can set up a site without learning a config format. For a first proxy, I think it's the easiest start.
- **Access lists.** You can create a list of users or allowed addresses in the UI and attach it to a site. Caddy can do both, but you write the rules yourself.
- **Streams.** NPM can forward raw TCP and UDP ports from the same UI. Standard Caddy is for HTTP. The [layer 4 plugin](https://github.com/mholt/caddy-l4) adds TCP and UDP, but you need a custom build, and its README calls it experimental and warns of breaking changes.
- **User accounts.** It has permissions and an audit log. With Caddy, I'd look to Git history for the record of who changed what.

## Who should stay on NPM

Stay if your sites rarely change, you rely on streams, or someone else needs to manage the proxy without touching a text file. Stay too if you have no interest in keeping config in Git, because that was my main reason to leave.

Move if you want to review changes, automate them, or rebuild the proxy from a repo.

## Can you have a UI that edits the Caddyfile?

My ideal is both: a UI that edits the config file, so you can click something and see the code it wrote. That would be a good way to learn.

Caddy doesn't come with that. It has an [admin API](https://caddyserver.com/docs/api), but that changes the running config, not your Caddyfile. Caddy's docs also [advise against mixing the API and config files](https://caddyserver.com/docs/getting-started), because it's best to have one source of truth.

Some community projects do edit the file. I checked these on 31 December 2026 from their documentation only, and haven't run any of them:

- **[caddy/ui](https://github.com/zackwag/caddy-ui)** is the closest match. It keeps the Caddyfile as the source of truth and has a route manager, an editor with validation, and version history with rollback. Its latest release was the day before I checked. It's also a young project, started in March 2026, and its setup makes Caddy's admin API reachable from other containers.
- **[Cadditor](https://caddy.community/t/cadditor-a-minimal-web-editor-for-caddyfile/34050)** is a small browser editor. It only replaces the real Caddyfile once Caddy has accepted the new version. It's an editor, not a form, and its first release was in November 2026.
- **[caddyfile-editor](https://github.com/fl8s/caddyfile-editor)** is a plugin with live validation, so it needs a custom Caddy build. Its own README warns that the endpoint may be unauthenticated and can override the whole config.

So the idea exists, and on paper caddy/ui fits it best. The catch is that anything able to rewrite your proxy config needs to be locked down as carefully as the proxy itself. A UI that saves straight to the live file would also skip my pull request.

For now I'm staying with the text file.
