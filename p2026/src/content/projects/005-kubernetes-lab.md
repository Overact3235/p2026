---
slug: "kubernetes-lab"
name: "Kubernetes lab"
description: "Practising cluster failures in containers before building a three-server cluster."
date: 2026-12-06
status: "building"
draft: false
stack: ["k3s", "k3d", "Docker", "Kustomize"]
---

A small Kubernetes cluster, tested by breaking it first.

**Done so far**

- Stopped servers one at a time in three- and four-server test clusters. Both survived one failure, and both lost the API at two.
- Rehearsed the k3s install in containers. When the server holding the shared address stopped, the address moved to another in 2 to 6 seconds.
- Ran a small app under the restricted security level, with a limit that stops maintenance from taking too many copies down.

**Next:** the real three-server cluster, then Flux to run it from Git. Neither is built yet.
