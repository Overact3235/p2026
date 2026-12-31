---
title: "Caddy redirect loop behind a proxy: the fix"
description: "Why Caddy redirects forever behind an HTTPS proxy, and how an http:// prefix fixes it."
pubDate: 2026-12-31
tags: ["caddy", "reverse-proxy", "self-hosting"]
project: "home-lab"
draft: false
---

If Caddy loops behind a proxy that already handles HTTPS, put `http://` in front of the domain in your Caddyfile and reload. Caddy then answers the proxy's plain HTTP requests instead of redirecting them.

Before, with the loop:

```caddy
demo.example.com {
	reverse_proxy app:80
}
```

After:

```caddy
http://demo.example.com {
	reverse_proxy app:80
}
```

This fix is for a proxy that reaches Caddy over a private network. If the proxy is Cloudflare, skip to [the Cloudflare section](#on-cloudflare-change-the-ssl-mode-instead), because there's a better one.

I hit this in November 2025, when I was testing Caddy behind a service in front that already handled HTTPS. On 2026-12-31 I reproduced it with Caddy 2.11.9 (the official `caddy:2` image) in throwaway containers: one Caddy in front doing HTTPS, one behind it on HTTP.

## Confirm it's this loop

Ask for the headers only:

```sh
curl -I https://demo.example.com/
```

The broken setup gave me this (other headers trimmed):

```text
HTTP/2 308
location: https://demo.example.com/
```

The `location` is the address I had just asked for. Follow the redirects with `curl -L` and curl eventually gives up:

```text
curl: (47) Maximum (50) redirects followed
```

A browser usually reports the same thing as "too many redirects".

## Why Caddy redirects to the same address

A bare domain in a Caddyfile turns on [automatic HTTPS](https://caddyserver.com/docs/automatic-https). Caddy manages a certificate for the name and redirects HTTP to HTTPS. That's what you want when visitors connect to Caddy directly.

Behind another proxy, it goes wrong:

```text
Visitor --HTTPS--> Front proxy --HTTP--> Caddy
   ^                                       |
   +---- 308: go to https://... <----------+
```

1. The visitor asks for the HTTPS address.
2. The front proxy handles the HTTPS part and passes the request to Caddy over plain HTTP.
3. Caddy sees HTTP and redirects to the HTTPS address.
4. The visitor is already there, so it all starts again.

The `http://` prefix is one of the [documented ways](https://caddyserver.com/docs/automatic-https#activation) to stop automatic HTTPS for a site. Your other sites keep it.

## Apply the fix and check it

After editing the Caddyfile, reload Caddy. With Docker Compose and a service named `caddy`, the [image's documentation](https://hub.docker.com/_/caddy) gives this command:

```sh
docker compose exec -w /etc/caddy caddy caddy reload
```

Then count the redirects:

```sh
curl -sS -o /dev/null -L -w '%{http_code}, %{num_redirects} redirects\n' https://demo.example.com/
```

After the fix, my test returned a 200 with 0 redirects. If curl works but your browser still loops, try a private window, since a 308 is a permanent redirect and browsers can cache it.

## Find out which hop is redirecting

If the loop is still there, skip the front proxy and ask Caddy directly. From a machine that can reach Caddy, replace `192.168.1.20` with Caddy's address:

```sh
curl -I --resolve demo.example.com:80:192.168.1.20 http://demo.example.com/
```

- **A 308 to the HTTPS address:** Caddy is still redirecting. That's what my broken setup returned here too. Check that the `http://` prefix is on the right site and that the reload succeeded.
- **A 200:** Caddy and the app are fine over HTTP. Look at the front proxy's own redirect rules.
- **Some other redirect, such as a 301 or 302:** this is probably the app. The next section covers a common reason.

Don't rely on the `Server` header alone. With Caddy in both places, it can't tell you which one answered.

## The app may still think the visitor used HTTP

The fix has a catch. In my test, the app behind Caddy received `X-Forwarded-Proto: http`, even though the visitor had used HTTPS.

That header tells an app how the visitor connected. By default, Caddy [ignores incoming `X-Forwarded-*` values](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#defaults) to prevent spoofing, then sets its own. Caddy was reached over HTTP, so it says `http`.

Many apps won't care. One that forces HTTPS itself may start a second loop. Django's documentation, for example, [warns about infinite redirects](https://docs.djangoproject.com/en/stable/ref/settings/#secure-ssl-redirect) when it can't tell which requests are secure behind a proxy.

The documented answer is to tell Caddy which proxy to trust, using [`trusted_proxies`](https://caddyserver.com/docs/caddyfile/options#trusted-proxies). It goes in the global options block at the very top of the Caddyfile:

```caddy
{
	servers {
		trusted_proxies static 192.0.2.0/24
	}
}

http://demo.example.com {
	reverse_proxy app:80
}
```

Replace `192.0.2.0/24` with the address or range your front proxy connects from. Keep it narrow, because anything in that range can tell Caddy who the visitor is and how they connected. The front proxy also has to send `X-Forwarded-Proto: https` in the first place.

I tested this too. With the front proxy's network listed there, the app received `X-Forwarded-Proto: https`.

## On Cloudflare, change the SSL mode instead

Cloudflare's "Flexible" SSL mode causes the same loop. It accepts HTTPS from visitors but [connects to your server over HTTP](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/flexible/), and Caddy redirects it.

Adding `http://` would stop the loop here too, but it's the wrong fix. Traffic between Cloudflare and your server would cross the internet unencrypted. Leave the bare domain in the Caddyfile and set the mode to **Full (strict)**, so Cloudflare connects over HTTPS and checks the certificate. [Cloudflare's troubleshooting page](https://developers.cloudflare.com/ssl/troubleshooting/too-many-redirects/) also recommends Full or higher.

Caddy needs a [valid certificate](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/) before you switch. If you get one through Cloudflare DNS and Caddy rejects the config, see [the "module not registered" fix](/blog/caddy-dns-module-not-registered/).

## Why not `auto_https disable_redirects`?

It looks like the obvious setting, but it doesn't do the job by itself. It turns off the redirect for every site in the Caddyfile, and a bare domain is still served over HTTPS only. [Caddy's documentation](https://caddyserver.com/docs/caddyfile/options#auto-https) says to use `http://` or `:80` if you want a site served over HTTP.

The prefix is the better tool. It changes one site, and you can see it right where the site is defined.

## Only use plain HTTP on a private network

With `http://`, nothing encrypts the traffic between the front proxy and Caddy. That's reasonable on the same machine or a private network you control. Anywhere else, keep HTTPS on Caddy and have the front proxy connect to it over HTTPS.

Also make sure visitors can't reach Caddy's HTTP port directly, or they can skip the HTTPS in front.

If you don't need two proxies, removing one also ends the loop. For help picking one, see [choosing a reverse proxy](/blog/choosing-a-reverse-proxy/).
