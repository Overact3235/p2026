---
title: "Caddy 'unrecognized directive': translating nginx config"
description: "Why Caddy rejects pasted nginx lines, how to find them, and what to write instead."
pubDate: 2026-12-31
tags: ["caddy", "nginx", "reverse-proxy"]
project: "home-lab"
draft: false
---

Caddy's `unrecognized directive` error usually means there's a line of nginx config in a file Caddy is reading. Open the file and line named in the error, not necessarily your Caddyfile, and replace that line with the Caddy version from the table below.

I did this to myself in November 2025. I pasted nginx-style real-IP lines into a file that my Caddyfile imported, and Caddy wouldn't start. I reproduced it on 2026-12-31 with Caddy 2.11.9, using the official `caddy:2` image in throwaway containers.

## Read the file name in the error first

Here is the error with an nginx line in an imported file:

```text
adapting config using caddyfile: /etc/caddy/proxy.conf:2: unrecognized directive: set_real_ip_from
```

It has three useful parts:

- **`/etc/caddy/proxy.conf`** is the file to fix. The Caddyfile that imports it can be perfectly fine.
- **`2`** is the line number in that file.
- **`set_real_ip_from`** is the word Caddy doesn't know.

With the nginx line in the Caddyfile itself, the error points there instead:

```text
adapting config using caddyfile: Caddyfile:2: unrecognized directive: proxy_pass
```

That one came from `proxy_pass http://app:80;`.

An import makes this easy to misread. Caddy [replaces the `import` line with the file's contents](https://caddyserver.com/docs/caddyfile/directives/import), so the file must contain Caddy syntax, even if it's called `proxy.conf`.

## Translate the nginx directives

I tested the rows marked "Tested". The rest come from the Caddy docs, and I haven't run them.

| nginx | Caddy | Checked |
|---|---|---|
| `proxy_pass http://app:80;` | `reverse_proxy app:80` | Tested |
| `set_real_ip_from 192.0.2.0/24;` | `trusted_proxies static 192.0.2.0/24`, in the global options | Tested |
| `server_name example.com;` | `example.com { ... }`, the site address | Tested |
| `listen 443 ssl;` and `ssl_certificate` | Nothing. [HTTPS is automatic](https://caddyserver.com/docs/automatic-https) for a public name | Docs |
| `return 301 https://example.com$request_uri;` | [`redir https://example.com{uri} permanent`](https://caddyserver.com/docs/caddyfile/directives/redir) | Tested |
| `root /srv;` with `try_files $uri /index.html;` | `root /srv`, `try_files {path} /index.html` and `file_server`, on three lines | Tested |
| `location /api/`, prefix kept | `handle /api/* { ... }` | Tested |
| `location /api/`, prefix stripped | [`handle_path /api/* { ... }`](https://caddyserver.com/docs/caddyfile/directives/handle_path) | Tested |
| `add_header X-Frame-Options DENY;` | [`header X-Frame-Options DENY`](https://caddyserver.com/docs/caddyfile/directives/header) | Tested |
| `client_max_body_size 10m;` | [`request_body { max_size 10MiB }`](https://caddyserver.com/docs/caddyfile/directives/request_body), on three lines | Tested |
| `auth_basic` and `auth_basic_user_file` | [`basic_auth { user hash }`](https://caddyserver.com/docs/caddyfile/directives/basic_auth), on three lines | Tested |
| `gzip on;` | [`encode`](https://caddyserver.com/docs/caddyfile/directives/encode), which enables zstd and gzip | Docs |
| `proxy_set_header Host $host;` | Nothing for a plain HTTP backend | Tested |
| `proxy_set_header X-Forwarded-For ...;` | Nothing. Caddy sets it | Tested |
| `Upgrade` and `Connection` headers for WebSockets | Nothing. `reverse_proxy` handles them | Docs |

The "Nothing" rows are the best part of moving. Caddy's [proxy defaults](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#defaults) pass `Host` through and set `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host`. Delete those lines instead of looking for a translation.

If you have an nginx block that only redirects HTTP to HTTPS, delete that too. Caddy does it for sites with automatic HTTPS.

### Check the trailing slash before choosing handle or handle_path

In nginx, [the end of `proxy_pass`](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass) decides what happens to the prefix. Inside `location /api/`:

- `proxy_pass http://app:80;` keeps `/api/`, so use `handle`.
- `proxy_pass http://app:80/;` replaces `/api/` with `/`, so use `handle_path`.

## Put real-IP settings in the global block

This is the one I got wrong. It isn't a one-line swap, because Caddy's setting goes in the global options block at the top of the Caddyfile, not inside a site.

This version validates:

```caddyfile
{
	servers {
		trusted_proxies static 192.0.2.0/24
		trusted_proxies_strict
	}
}

example.com {
	@blocked not client_ip 198.51.100.0/24
	respond @blocked 403
	reverse_proxy app:80
}
```

`192.0.2.0/24` stands for the proxy in front of Caddy. Caddy will believe that proxy when it reports a visitor's address. `198.51.100.0/24` stands for the visitors you want to allow, and everyone else gets a 403. If your nginx config had no `allow` and `deny` rules, leave out the two `@blocked` lines.

Two details from the [options docs](https://caddyserver.com/docs/caddyfile/options#trusted-proxies):

- Caddy reads the address from `X-Forwarded-For` by default. If your nginx config had `real_ip_header` set to something else, look at `client_ip_headers`.
- Keep `trusted_proxies_strict` if the proxy in front appends to `X-Forwarded-For`. It's off by default, and without it Caddy believes the leftmost address, which a visitor can fake. In my test, a faked address got past the `@blocked` rule without that line and got a 403 with it.

## Unlearn three nginx habits

**Drop the semicolons.** A new line ends a Caddy directive, so a semicolon isn't punctuation there. Don't rely on Caddy to catch a leftover one: `respond "hi";` passed `caddy validate` in my test.

**Watch the braces.** The [Caddyfile rules](https://caddyserver.com/docs/caddyfile/concepts#blocks) want `{` at the end of its line with a space before it, and `}` on its own line. That's why some table rows say "on three lines".

**Don't rely on the order you wrote things in.** Caddy sorts most directives into a [fixed order](https://caddyserver.com/docs/caddyfile/directives#directive-order). In the example above, `respond` runs before `reverse_proxy` because of that list, not because it comes first in the file. If you need your own order, put the directives in a `route` block.

## Check the config before starting Caddy

If Caddy is installed directly, run these from the folder with your Caddyfile:

```bash
caddy adapt --config Caddyfile --pretty
caddy validate --config Caddyfile
```

[`adapt`](https://caddyserver.com/docs/command-line#caddy-adapt) converts the file to Caddy's JSON and prints it, which is enough to catch an unknown directive. [`validate`](https://caddyserver.com/docs/command-line#caddy-validate) goes further and loads the modules without starting the server. Use it as the final check.

With Docker, `docker compose exec` won't help if the container can't start. Use a temporary one instead. It assumes your Caddyfile and imported files are in `./conf`:

```bash
docker run --rm -v "$PWD/conf:/etc/caddy:ro" -w /etc/caddy \
  caddy:2 caddy validate --config Caddyfile
```

If you use a custom Caddy build, put your image name in place of `caddy:2`. The error names one directive, so fix it and run the check again until it passes. I'd make this a step in every deploy, [with a rollback](/blog/caddy-deploy-validate-rollback/).

## If the line isn't from nginx

The docs point to a few other causes. I haven't reproduced these:

- **A typo**, or a directive from a plugin your build doesn't include.
- **The right word in the wrong place.** `header_up` belongs inside `reverse_proxy`, and the global `trusted_proxies` belongs under `servers`.
- **An older Caddy.** `basic_auth` was called `basicauth` before 2.8.0, so check `caddy version`.

If the file now loads but the browser loops between redirects, that's [a different problem](/blog/caddy-redirect-loop/). And if you're still deciding whether to move at all, I compared [four reverse proxies](/blog/choosing-a-reverse-proxy/) separately.
