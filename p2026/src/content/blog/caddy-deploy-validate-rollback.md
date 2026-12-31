---
title: "Deploy a Caddyfile like Terraform: check, then apply"
description: "A tested script that formats, validates and reloads a Caddyfile, then rolls back on failure."
pubDate: 2026-12-31
tags: ["caddy", "docker", "deployment"]
project: "home-lab"
draft: false
---

To deploy a Caddyfile safely, run `caddy fmt`, then `caddy validate`, back up the live file, run `caddy reload`, and request a real page. If the reload or the page fails, put the backup back and reload again.

Don't skip the page request. `caddy validate` can't catch a config that is valid but wrong.

I love these commands. `caddy fmt` and `caddy validate` give a web server config the same habit Terraform gives infrastructure: check first, then apply. My own config changes go through a pull request, then an automated deploy that formats, validates, backs up, reloads, and restores the backup if the reload fails.

Below is a small script that does the same job and also tests a page. I tested it on 2026-12-31 with Caddy 2.11.9, from the official `caddy:2` image, in throwaway containers.

## How the Caddy steps compare to Terraform

| Terraform | Caddy | Where the comparison breaks |
|---|---|---|
| `terraform fmt` | `caddy fmt --overwrite` | Nearly the same job |
| `terraform validate` | `caddy validate` | Caddy goes further: it loads and sets up the modules, without starting the config |
| `terraform plan` | `diff` of the old and new files | Caddy has no real plan. You see changed text, not changed behavior |
| `terraform apply` | `caddy reload` | Caddy has no state file. It swaps the whole config |

The third row is the weak one. [`terraform plan`](https://developer.hashicorp.com/terraform/cli/commands/plan) reads the real infrastructure and proposes actions. A `diff` only compares two files, so you have to work out what the change will do. That's one more reason to test a page afterwards.

## Set up a safe place to try it

You need Docker, Bash and curl. In an empty folder, create a tiny site and start Caddy:

```bash
mkdir live
cat > live/Caddyfile <<'EOF'
http://demo.example.com {
	respond "version 1"
}
EOF
docker run -d --name caddy -p 127.0.0.1:18080:80 -v "$PWD/live:/etc/caddy" caddy:2
curl -H "Host: demo.example.com" http://127.0.0.1:18080
```

The last command should print `version 1`. If you already have a container named `caddy`, use another name here and in the script.

Mount the **folder**, not the single file. The [official image's page](https://hub.docker.com/_/caddy) warns against mounting the Caddyfile directly: some editors replace a file instead of changing it, and the container keeps seeing the old one.

## The deploy script

Save this as `deploy.sh`, next to the `live` folder:

```bash
#!/usr/bin/env bash
# deploy.sh NEW_CADDYFILE URL
set -euo pipefail
new=$1 url=$2 conf=./live/Caddyfile name=caddy
run() { docker exec -w /etc/caddy "$name" caddy "$@"; }

cp "$new" "$conf.new"
run fmt --overwrite Caddyfile.new
run validate --adapter caddyfile --config Caddyfile.new
diff -u "$conf" "$conf.new" || true

backup="$conf.$(date +%Y%m%d-%H%M%S).bak"
cp "$conf" "$backup"
cat "$conf.new" > "$conf"
rm "$conf.new"

if run reload --config Caddyfile && sleep 1 && curl -fsS --max-time 10 -H "Host: demo.example.com" "$url"; then
  echo; echo "deployed, backup: $backup"
else
  cat "$backup" > "$conf"
  run reload --config Caddyfile
  echo "check failed, rolled back to $backup"
  exit 1
fi
```

A few lines need explaining:

- **`set -euo pipefail`** stops the script at the first error. If `validate` fails, the live file is never touched.
- **`run`** uses the Caddy inside the container, so the new file is checked by the same version and modules that will serve it.
- **`|| true`** is there because `diff` returns an error code when files differ, which is what you expect here.
- **`cat ... > "$conf"`** changes the contents of the existing file instead of replacing the file.
- **`curl -f`** turns an HTTP error, such as a 404 or 500, into a failed command. That triggers the rollback.

The container name, the `Host` header and the URL are examples. Change them for your site.

## Deploy a good change

```bash
cat > Caddyfile.next <<'EOF'
http://demo.example.com {
	respond "version 2"
}
EOF
bash deploy.sh Caddyfile.next http://127.0.0.1:18080
```

In my test this showed the diff, then `version 2`, then:

```text
deployed, backup: ./live/Caddyfile.<time>.bak
```

## Break it on purpose, twice

A rollback you've never seen work is a hope, so I broke it in two ways.

**A typo.** I wrote `respnd` instead of `respond`. Validation stopped the script:

```text
Caddyfile.new:2: unrecognized directive: respnd
```

The live page still said `version 2`. If you get this error for a directive you believe is real, see [unrecognized directive when moving from nginx](/blog/nginx-to-caddy-unrecognized-directive/).

**A valid config that returns a 500.** You can try it with this:

```bash
cat > Caddyfile.next <<'EOF'
http://demo.example.com {
	respond "broken" 500
}
EOF
bash deploy.sh Caddyfile.next http://127.0.0.1:18080
```

Validation passed and the reload worked, because nothing was wrong with the syntax. Only the page request noticed:

```text
curl: (22) The requested URL returned error: 500
check failed, rolled back to ./live/Caddyfile.<time>.bak
```

The live page said `version 2` again.

This is the main lesson. `validate` answers "can Caddy load this?" It doesn't answer "does my site work?" A wrong upstream name or port can be perfectly valid.

## Pick a check that can fail

`curl -f` only fails on status codes of 400 and up. A redirect passes. If your site uses HTTPS and you test it over plain HTTP, you may only be testing Caddy's redirect to HTTPS.

For an HTTPS site, replace the `curl` command in the script with one that uses the real name. I haven't run this variant:

```bash
curl -fsS --max-time 10 --resolve demo.example.com:443:127.0.0.1 "$url"
```

Then pass `https://demo.example.com/` as the URL. [`--resolve`](https://curl.se/docs/manpage.html#--resolve) sends the request to the address you give while keeping the name, so the certificate is checked too. Choose a page that depends on the service behind Caddy, not a static one.

## Check the Caddyfile on every pull request

Catch the typo before the deploy starts. I ran the two Docker commands in this job on their own, but not the full GitHub Actions file. It expects a file named `Caddyfile` at the root of the repository. Save it as `.github/workflows/caddy.yml`:

```yaml
name: Check Caddyfile
on: pull_request

permissions:
  contents: read

jobs:
  caddy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - name: Check formatting
        run: docker run --rm -v "$PWD:/etc/caddy:ro" -w /etc/caddy caddy:2 caddy fmt --diff Caddyfile
      - name: Validate
        run: docker run --rm -v "$PWD:/etc/caddy:ro" -w /etc/caddy caddy:2 caddy validate --config Caddyfile
```

[`caddy fmt`](https://caddyserver.com/docs/command-line#caddy-fmt) exits with code 1 when the formatting differs, so an untidy file fails the job. `--diff` prints what would change. To fix it, run `caddy fmt --overwrite Caddyfile` and commit the result.

If you use a custom Caddy build, use that image here too. The standard one will reject directives it doesn't include, and a missing DNS provider gives you the [module not registered error](/blog/caddy-dns-module-not-registered/).

## Know what this doesn't cover

- **It's all or nothing.** There is one reload and no canary, meaning no small share of visitors tries the new config first. Everyone gets a bad config until the check fails.
- **It tests one page.** Ten sites need ten checks, or at least the ones you care about.
- **Validation isn't always possible beside a running Caddy.** The [docs](https://caddyserver.com/docs/command-line#caddy-validate) give `acme_server` as an example: its database can only be opened by one process, so `validate` fails even if the config is fine.
- **Secrets need their own path.** Keep them in environment variables, not in the Caddyfile, or they end up in Git, the diff and the backups. In the pull request job, use dummy values.
- **Backups pile up.** The script never deletes them.

Finally, keep Git as the source of truth. The `.bak` file gets the site working again, but after a rollback your main branch still holds the bad config. Revert or fix it there, or the next deploy will bring the problem back.
