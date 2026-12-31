---
title: "Docker Compose stopped my live container"
description: "Two Compose files in one folder share a project, so matching service names collide."
pubDate: 2026-12-31
tags: ["docker-compose", "docker", "self-hosting"]
project: "home-lab"
draft: false
---

If starting one Docker Compose file stopped a container from another, both files are probably in the same project and use the same service name. Put a different `name:` at the top of the test file and Compose will treat it as a separate stack.

I hit this in November 2025. I started a test stack, and it stopped a live monitoring container that had the same service name. Giving the containers different names doesn't prevent it.

## Reproduce it with two small files

I reproduced it on 2026-12-31 with throwaway containers (the `caddy:2` image was Caddy 2.11.9). Both files sit in the same folder. This is `live.yml`:

```yaml
services:
  web:
    image: traefik/whoami
    container_name: demo-live
```

And this is `test.yml`:

```yaml
services:
  web:
    image: caddy:2
    container_name: demo-test
```

Start one, then the other:

```sh
docker compose -f live.yml up -d
docker compose -f test.yml up -d
```

The second command prints this:

```text
Container demo-live Recreate
Container demo-live Recreated
Container demo-test Starting
Container demo-test Started
```

`Recreate`, next to the name of the live container, is the only warning you get. There is no prompt. Now list everything, including stopped containers:

```sh
docker ps -a
```

Only `demo-test` is there. `demo-live` isn't stopped, it's gone. Running `docker compose -f test.yml down` after that also removed the network the two files shared.

## A different container_name doesn't protect you

Compose tracks containers by project and service, not by `container_name`. When a file has no `name:`, the project name [comes from the folder](https://docs.docker.com/compose/how-tos/project-name/) the file is in. The filename doesn't count.

So both files describe service `web` in the same project. To Compose, the second `up` isn't a new stack. It's a new version of `web`, with a new image and a new container name, and it replaces the old one.

## Give each stack its own project name

Add one line to the top of each file:

```yaml
# live.yml
name: live
services:
  web:
    image: traefik/whoami
    container_name: demo-live
```

```yaml
# test.yml
name: test
services:
  web:
    image: caddy:2
    container_name: demo-test
```

I retested with those names. Both containers ran side by side, `docker compose ls` listed two projects, and `down` on the test file left the live one running.

You can use `docker compose -p test -f test.yml up -d` instead, but then every later command needs the same `-p`, including `down`. `name:` is the better default because it lives in the file and nobody has to remember it. One catch: `-p` and the `COMPOSE_PROJECT_NAME` variable [both override it](https://docs.docker.com/compose/how-tos/project-name/#set-a-project-name).

### Don't rename a live stack that has data

If the live stack is already running, change only the test file. Named volumes [get the project name as a prefix](https://docs.docker.com/reference/compose-file/volumes/#external) by default, so `data` becomes something like `myfolder_data`. Rename the project and Compose looks for `live_data`, doesn't find it, and creates an empty one. The old data still exists, but the app no longer sees it.

To pin the live stack safely, find its current project name with `docker compose ls` and use exactly that as its `name:`.

## Check before you run up

These three checks take a few seconds. I ran them against the broken setup above (Compose 5.7.0).

See which projects exist, including stopped ones:

```sh
docker compose ls -a
```

Then see which project your file belongs to. [`config`](https://docs.docker.com/reference/cli/docker/compose/config/) prints the file as Compose understands it, with the project name in the `name:` line:

```sh
docker compose -f test.yml config
```

If that name is already in the list and this is meant to be a new stack, stop there. Otherwise, do a [dry run](https://docs.docker.com/reference/cli/docker/compose/#use-dry-run-mode-to-test-your-command), which shows the steps without making changes:

```sh
docker compose --dry-run -f test.yml up -d
```

For a new stack, you want to see containers being created. The broken setup printed this instead, and left the live container alone:

```text
Container demo-live Recreate
Container demo-live Recreated
Container demo-test Starting
Container demo-test Started
```

If you see `Recreate` or the name of a container you care about, don't run the real command.

## "Found orphan containers" is the same mistake

If the two files share a project but use different service names, nothing gets replaced. Instead, Compose starts the new one and warns you:

```text
Found orphan containers (demo-live) for this project.
```

An orphan is a container in this project that isn't in the file you gave it.

The warning suggests `--remove-orphans`. Here, that's the wrong move. The flag [removes containers for services not defined in the file](https://docs.docker.com/reference/cli/docker/compose/up/), and from the test file's point of view that includes your live stack. Only use it when you know the orphans are leftovers, such as a service you deleted from the file. Otherwise, fix the project name.

## Named volumes survive, unless you add -v

The first point I tested. The rest is from the docs:

- **Named volumes** stay when a container is recreated, and after a plain `down`. My live stack's volume survived being replaced.
- **`down -v`** [deletes the named volumes declared in the file](https://docs.docker.com/reference/cli/docker/compose/down/). If both files share a project and both declare a volume called `data`, that's the same volume. Cleaning up the test would delete the live data.
- **Bind mounts** are folders on the host, so Compose doesn't delete them.
- **Files written only inside the container** are lost when it's removed.

There's a quieter risk. If both files mount that shared `data` volume, the test app may already have written to it. Check it before you trust it.

## Get the live container back

I ran this sequence on the test setup, and the live container came back with its data volume attached. Don't run `down` first, and never `down -v`.

1. Add `name: test` to `test.yml`. Leave `live.yml` alone.
2. Bring the live stack back from the same folder:

   ```sh
   docker compose -f live.yml up -d
   ```

   Both containers still belong to the old project, so this replaces `demo-test` with `demo-live` and reattaches the live stack's named volumes.
3. Check it's running, then check the app and its data:

   ```sh
   docker compose -f live.yml ps
   ```

4. Start the test again, now in its own project:

   ```sh
   docker compose -f test.yml up -d
   docker compose ls
   ```

You should see two projects. If the test fails to start because a port is in use, give it a different host port. Separate projects still share the same machine.

Give every new Compose file a `name:`, even when it's alone in its folder. If you're testing a new proxy next to a live one, as in [moving from Nginx Proxy Manager to Caddy](/blog/left-nginx-proxy-manager-for-caddy/), do it before the first `up`.
