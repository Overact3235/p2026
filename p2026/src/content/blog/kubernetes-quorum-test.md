---
title: "Three Kubernetes servers, not four: a quorum test"
description: "I stopped Kubernetes servers one by one to see what a fourth adds."
pubDate: 2026-12-29
tags: ["kubernetes", "k3s", "self-hosting"]
project: "kubernetes-lab"
draft: false
---

If you want a small Kubernetes cluster that survives losing a server, run three servers. A fourth doesn't let you lose any more of them. In my test, three servers and four servers both kept working with one down, and both lost the API with two down.

I ran this in early December 2026 with k3s in Docker, using [k3d](https://k3d.io/stable/). Below are the results, a mistake worth avoiding, and a version you can run yourself.

## Why four is no better than three

By "server" I mean a k3s node that runs the control plane. With embedded etcd, each server also holds a copy of the cluster's data.

etcd only accepts a change when a majority of its members agree. That majority is the quorum: half the members, rounded down, plus one.

| Servers | Majority needed | Can lose |
|---|---|---|
| 1 | 1 | 0 |
| 2 | 2 | 0 |
| 3 | 2 | 1 |
| 4 | 3 | 1 |
| 5 | 3 | 2 |

The fourth server raises the majority from two to three, so you can still lose only one. The [etcd FAQ](https://etcd.io/docs/v3.6/faq/) goes further and calls the even size worse: the same number of failures breaks it, and there are more machines that can fail. The [k3s docs](https://docs.k3s.io/datastore/ha-embedded) also ask for an odd number of servers.

Two servers have the same problem. They need both, so losing either one stops the cluster.

## What happened when I stopped them

I ran each size once and waited 25 seconds after each stop.

| Servers | One down | Two down | Writes back after restarting |
|---|---|---|---|
| 3 (plus 2 agents) | Reads and writes OK | API down | 15 s |
| 4 | OK | API down | 10 s |
| 5 | Not tested | Not tested | Not tested |

Don't read anything into 10 seconds against 15. That's one run each.

Losing quorum was less dramatic than it sounds. The API was gone, but the pods that were already running kept running. When the servers came back, the cluster recovered by itself and no data was lost. What you lose in the meantime is control: you can't deploy, scale or change anything.

There's a catch, and I only found it when I reran the test on December 29 without agents. After the second stop, k3s on the last server exited and its container restarted. That took the test pod down with it, and the pod didn't come back until quorum did. In k3d a node is a container, so when k3s stops, everything on that node stops. On a normal install, [containers keep running when the k3s service stops](https://docs.k3s.io/upgrades/killall). I haven't tested quorum loss there yet.

I never got a five-server result. The servers didn't all become Ready within five minutes. The most likely cause is the host's `fs.inotify.max_user_instances` limit, which was 128. Containers share the host's kernel, so they share its limits too. On the December 29 rerun, with other containers running on the same host, even three servers plus one agent failed to start. With two agents, the log said `too many open files`. The kind project, which also runs Kubernetes in Docker, [documents the same limit](https://kind.sigs.k8s.io/docs/user/known-issues/) as too low for clusters with many nodes.

## The mistake: restarting in the wrong order

At one point I had two servers stopped and restarted them in the wrong order. Docker gave each one the other's IP address. etcd refused both with an "ID mismatch" error, and the cluster sat at one server of three for over three minutes.

I restarted them in the order they were created, and the cluster recovered in 18 seconds.

The [k3d docs](https://k3d.io/stable/usage/multiserver/) warn that a node's IP can change on restart and stop it from rejoining. They offer an experimental fix, `--subnet auto`, which gives the nodes static addresses. I haven't tested it.

For real servers, the takeaway is to give each one a fixed address.

## Try it yourself

You need Docker, `kubectl` and [k3d](https://k3d.io/stable/#installation). The k3d docs suggest at least 2 cores and 4 GiB of RAM for multi-server clusters. I ran these steps from top to bottom on December 29, 2026, with k3d 5.9.0.

**1. Check the limit, then create three servers.** k3d also points `kubectl` at the new cluster.

```bash
sysctl fs.inotify.max_user_instances
k3d cluster create quorum --servers 3
kubectl config current-context
kubectl wait --for=condition=Ready nodes --all --timeout=300s
```

Three servers started for me with the limit at 128. If yours fail, or you want more nodes, raise it until the next reboot with `sudo sysctl fs.inotify.max_user_instances=1024`.

The context should be `k3d-quorum`. If it isn't, run `kubectl config use-context k3d-quorum` before going on, or the next commands will hit a different cluster.

**2. Start a pod on the server that will stay up, and make a first write.**

```bash
kubectl run web --image=nginx \
  --overrides='{"apiVersion":"v1","spec":{"nodeName":"k3d-quorum-server-0"}}'
kubectl wait --for=condition=Ready pod/web --timeout=120s
kubectl create configmap all-up
```

**3. Stop one server.** Reads and writes should still work.

```bash
k3d node stop k3d-quorum-server-2
sleep 25
kubectl --request-timeout=10s get nodes
kubectl --request-timeout=10s create configmap one-down
```

The stopped server may still say `Ready`, as mine did. Kubernetes takes a little while to notice.

**4. Stop a second server.** This write should fail. Mine said `apiserver not ready`.

```bash
k3d node stop k3d-quorum-server-1
sleep 25
kubectl --request-timeout=10s create configmap two-down
```

Now look for the pod without going through the API, by asking the last server's container runtime:

```bash
docker exec k3d-quorum-server-0 crictl ps --name web
docker inspect -f '{{.RestartCount}}' k3d-quorum-server-0
```

The list was empty for me and the restart count was 1. That's the catch described above.

**5. Start them again, in creation order.** That means server 1 before server 2.

```bash
k3d node start k3d-quorum-server-1
k3d node start k3d-quorum-server-2
until kubectl --request-timeout=5s get --raw /readyz; do sleep 2; done
kubectl create configmap recovered
kubectl get configmaps
kubectl get pod web
```

You should see `all-up`, `one-down` and `recovered`, and the pod running again with one restart. The API was ready after 19 seconds for me. Errors in the loop are normal until then. If it's still going after a few minutes, look at `docker logs k3d-quorum-server-1`.

**6. Clean up.**

```bash
k3d cluster delete quorum
k3d cluster list
```

To see that a fourth server doesn't help, repeat everything with `--servers 4`. Raise the inotify limit first.

## Two more things I rehearsed

Quorum keeps the API alive, but two other pieces matter when a server goes away. I tried each in its own rehearsal.

**The API needs an address that moves.** If `kubectl` points at one server and that server dies, quorum doesn't help you. [kube-vip](https://kube-vip.io/docs/about/architecture/) gives the servers a shared virtual address, and in its ARP mode an elected leader holds it. I ran the k3s install in three containers running systemd and stopped the server holding the address. In two runs, it moved to another server in 2 to 6 seconds.

**Planned maintenance needs a limit.** A PodDisruptionBudget sets how many pods of an app must stay up while you empty nodes, and [`kubectl drain` respects it](https://kubernetes.io/docs/tasks/administer-cluster/safely-drain-node/). On a three-server k3d cluster, mine let the first node drain and blocked the second. It covers evictions like a drain, not a server that crashes.

## What this doesn't prove

- **It's one run per size,** plus the three-server rerun. The pass or fail results match etcd's maths. The recovery times are single measurements.
- **Everything shared one kernel.** Stopping a container is a clean failure. I didn't test slow disks, a network split or a host losing power.
- **It says nothing about five servers.** The table says five can lose two. I haven't seen it happen.
- **Quorum isn't a backup.** Every server holds the same data, so a bad delete reaches all of them.

I haven't built the real cluster yet. The plan is three VMs, all on one physical machine. That should cover losing a VM, but not losing the machine, because all three servers would go down with it. Surviving that takes servers on separate hardware.

So the plan stays at three. If you need to survive losing two servers at once, the next useful number is five.
