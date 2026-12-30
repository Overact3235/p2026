---
title: "Upgrading a Minecraft server without losing the world"
description: "Java container first, then a cold backup, then Paper: moving from 1.21.11 to 26.3."
pubDate: 2026-11-17
tags: ["minecraft", "docker", "self-hosting"]
project: "mc-server"
topic: "servers"
draft: false
---

In November I moved my [private Minecraft server](/blog/mc-server-launch) from Paper 1.21.11 to 26.2, and to 26.3 a day later. The world came through both times, with about five minutes of downtime each. This guide gives the steps, the checks after each one, and the way back if it goes wrong.

The order is what made it calm: update the container image first, take a cold backup (one made with the server stopped), then change the game version. A new world format can't be undone, so everything that can go wrong separately should go wrong before that step.

The paths and image tags below are placeholders. The setup is [`itzg/minecraft-server`](https://github.com/itzg/docker-minecraft-server) in Docker Compose, with the server's data in `./minecraft`.

## Two versions, two separate changes

A containerized server has two versions to manage:

```yaml
services:
  mc:
    image: itzg/minecraft-server:YYYY.M.P-java25   # Java and startup scripts
    environment:
      EULA: "TRUE"
      TYPE: "PAPER"
      VERSION: "1.21.11"                           # the game itself
    volumes:
      - ./minecraft:/data
```

| Change | What it touches | Can you go back? |
|---|---|---|
| `image` | Java and the startup scripts | Usually. Put the old tag back. |
| `VERSION` | The server and your world files | Only by restoring a backup |

Change both at once and a failed start could be either one.

## Before you start: check the target version

Ask Paper's API whether the version is still supported, and which Java it needs:

```bash
curl -s https://fill.papermc.io/v3/projects/paper/versions/26.3 \
  | jq '.version.support, .version.java.version'
```

Then confirm your container image can install it, without touching your world. `SETUP_ONLY` makes a throwaway container [download the server and stop](https://docker-minecraft-server.readthedocs.io/en/latest/configuration/misc-options/). Replace `YYYY.M.P` with the [image release](https://github.com/itzg/docker-minecraft-server/releases) you plan to run:

```bash
docker run --rm -e EULA=TRUE -e TYPE=PAPER -e VERSION=26.3 \
  -e SETUP_ONLY=true itzg/minecraft-server:YYYY.M.P-java25
```

I also searched Paper's open issues for world corruption or data loss in the new version. One is worth knowing about: the storage migration [fails if the world folder is on a different filesystem](https://github.com/PaperMC/Paper/issues/14059) from the rest of the server. With a single `./minecraft` mount and no symlinked world folders, that doesn't apply.

## Step 1: Update the Java container

Paper lists Java 21 as the minimum for 1.21.11, and Java 25 for 26.1 and later. The [image tag](https://docker-minecraft-server.readthedocs.io/en/latest/versions/java/) ends in the Java version, so check that before anything else. Mine was already on Java 25, so this step was only a newer release of the same image.

Change the `image` line, leave `VERSION` alone, and start it:

```bash
docker compose pull mc
docker compose up -d mc
docker compose exec mc java -version
docker compose logs --tail 50 mc
```

Wait for the `Done` line and join once. My old game version ran on the newer image before I touched the world, so I knew the container wasn't a problem.

## Step 2: Sort out the plugins

Check every plugin against the new version while the old one is still running. I removed ProtocolLib because it had no stable release for 26.2. Only TCPShield had used it, and TCPShield can use Paper's own handshake support instead.

Here's where mine stood:

| Plugin | 26.2 | 26.3 |
|---|---|---|
| Chunky | Listed as supported | Listed as supported |
| VeinMiner | Listed as supported | Not listed, but it loads |
| TCPShield | Not listed, but it loads | Not listed, but it loads |
| ProtocolLib | No stable release, removed | Removed |

"It loads" isn't the same as "it's supported". I accepted that for two small plugins, with a backup ready.

Keep a copy of any plugin file you remove, then restart on the old version. If something breaks now, you'll know why. Mine was back up in about 15 seconds.

## Step 3: Take a cold backup

Copying a world while the server is writing to it can give you a backup that doesn't load. Stop the server first, and give it time to save:

```bash
docker compose exec mc rcon-cli list      # is anyone online?
docker compose stop -t 90 mc

mkdir -p backups
cp compose.yaml backups/compose.before-upgrade.yaml
sudo tar -czf backups/before-upgrade.tar.gz minecraft
```

Then check the archive before you rely on it:

```bash
sudo gzip -t backups/before-upgrade.tar.gz && echo "archive OK"
sudo tar -tzf backups/before-upgrade.tar.gz | grep 'level.dat$'
sha256sum backups/before-upgrade.tar.gz > backups/before-upgrade.tar.gz.sha256
```

You want `archive OK` and at least one `level.dat`. Then check that nothing was left out. With the server still stopped, these two numbers should match:

```bash
sudo tar -tzf backups/before-upgrade.tar.gz | wc -l
sudo find minecraft | wc -l
```

Mine matched, and so did the total size in bytes. Copy the archive to another machine too. If you rotate old backups automatically, give this one a name the cleanup won't match.

Before you move on, run the `.mca` count from step 5 and write the number down. Those files hold the world's chunks, and you'll compare the count after the upgrade.

## Step 4: Change the game version

Now change one line:

```yaml
      VERSION: "26.2"
```

```bash
docker compose up -d mc
docker compose logs -f mc
```

`VERSION` pins the game version, not the Paper build. Each restart can still pick up a newer 26.2 build, which is how you get fixes. Set `PAPER_BUILD` too if you want it [fixed exactly](https://docker-minecraft-server.readthedocs.io/en/latest/types-and-platforms/server-types/paper/).

Don't use `LATEST` here. With it, [a restart can upgrade the server](https://docker-minecraft-server.readthedocs.io/en/latest/versions/minecraft/), and that means converting your world with no fresh backup.

If you deploy from Git, commit the new version right away. Otherwise the next deploy could start the old version on a converted world.

### What the first start looks like

Coming from 1.21, Paper stops and shows this once:

```text
[WorldFolderMigration] World storage migration is required during startup.
[WorldFolderMigration] If you do not have a backup: interrupt the server now.
[WorldFolderMigration] Continuing in 30 seconds...
```

That's expected, and it's your last chance to back out. [Paper 26.1 changed the folder layout](https://papermc.io/news/26-1/), so the Nether and the End move inside the main world folder:

```text
Before                After
world/                world/dimensions/minecraft/overworld/
world_nether/         world/dimensions/minecraft/the_nether/
world_the_end/        world/dimensions/minecraft/the_end/
```

My first start on 26.2 took about 45 seconds, including that wait. There were no errors. These warnings looked worrying but had been there on 1.21.11 too:

- `sun.misc.Unsafe::arrayBaseOffset will be removed in a future release`: a Java 25 notice about a logging library.
- `Advanced terminal features are not available in this environment`: normal in a container.

## Step 5: Check the world

```bash
ls minecraft/world/dimensions/minecraft/
docker compose exec mc rcon-cli plugins
sudo find minecraft -name '*.mca' | wc -l
```

Compare the `.mca` count with the one from step 3. My totals matched before and after. Then join, visit something you built, and go through a portal. Players need a client that matches the new version.

New terrain only appears in chunks nobody has generated yet. If you pre-generated a large area, as I did, you have to travel past it.

## Where the time went

| | To 26.2 | To 26.3 |
|---|---|---|
| Stop, back up and check | about 3 min 20 s | about 3 min 25 s |
| New version up and ready | about 1 min 20 s | about 1 min |
| Folder migration | Yes | No |

The backup and its checks took most of the downtime. The plugin restart before the first upgrade added about 45 seconds.

## Why I upgraded twice

I had picked 26.2 in September, when 26.3 was still in alpha. By the time I ran the upgrade in November, 26.2 had just gone out of support. The server said so itself on its first start: "you are 2 releases behind the latest stable release". I finished the move I'd planned and checked, then repeated the steps for 26.3 the next day with a new backup.

The second one was easier, with a first start of about 19 seconds. That's why the support check now comes first in this guide: run it on the day, not only when you write the plan.

## If you need to go back

Paper says it plainly for [26.3](https://papermc.io/news/26-3/): once upgraded, a world can't be downgraded. Going back means restoring the archive, and losing anything built since:

```bash
docker compose stop -t 90 mc
sudo mv minecraft minecraft.failed
sha256sum -c backups/before-upgrade.tar.gz.sha256
sudo tar -xzf backups/before-upgrade.tar.gz
cp backups/compose.before-upgrade.yaml compose.yaml
docker compose up -d mc
```

I didn't need this. Keep `minecraft.failed` until you've joined the restored world and looked around.
