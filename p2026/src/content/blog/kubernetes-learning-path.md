---
title: "Learning Kubernetes when you already run Compose"
description: "Seven hands-on stages from Docker Compose to a three-node cluster, each with a finish line."
pubDate: 2026-12-29
tags: ["kubernetes", "k3s", "self-hosting"]
project: "kubernetes-lab"
draft: false
---

If you already run Docker Compose, start with a throwaway cluster on your own machine. Deploy one small app, break it on purpose, and only then build something you intend to keep.

I'm partway through this path. I've run a three-server k3d cluster and deployed a small hello app to it. I've also rehearsed a k3s install script in containers and written a Git folder layout for Flux. Flux isn't running yet, and the three-VM cluster is still a plan. My production services stay on Compose.

I've matched the stages to the [Certified Kubernetes Administrator (CKA) exam domains](https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/), because they make a good checklist even if you never sit the exam. As of December 29, 2026, the exam runs on Kubernetes v1.37.

| CKA domain | Weight | Stages |
|---|---|---|
| Troubleshooting | 30% | 2, then all of them |
| Cluster Architecture, Installation & Configuration | 25% | 5, 6, 7 |
| Services & Networking | 20% | 3 |
| Workloads & Scheduling | 15% | 1 |
| Storage | 10% | 4 |

## Stage 1: Run one app on three nodes

**Goal:** learn what replaces a Compose service. A Deployment keeps copies of your container running, and a Service gives them one stable name.

You need Docker, [kubectl](https://kubernetes.io/docs/tasks/tools/) and [k3d](https://k3d.io/stable/), which runs k3s nodes as containers. Create the cluster and a folder:

```bash
k3d cluster create learn --servers 3 \
  --image rancher/k3s:v1.37.4-k3s1 \
  -p "8080:80@loadbalancer"
kubectl get nodes
mkdir hello
```

You should see three nodes, all `Ready`. If one fails to start with `too many open files`, raise the host's limit with `sudo sysctl fs.inotify.max_user_instances=1024` and create the cluster again.

Now create four files. This is a generic example with the same shape as my hello app.

`hello/namespace.yaml`:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: hello
  labels:
    pod-security.kubernetes.io/enforce: restricted
```

`hello/deployment.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: hello
spec:
  replicas: 3
  selector:
    matchLabels:
      app: hello
  strategy:
    rollingUpdate:
      maxSurge: 0
      maxUnavailable: 1
  template:
    metadata:
      labels:
        app: hello
    spec:
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 65532
        seccompProfile:
          type: RuntimeDefault
      affinity:
        podAntiAffinity:
          requiredDuringSchedulingIgnoredDuringExecution:
            - labelSelector:
                matchLabels:
                  app: hello
              topologyKey: kubernetes.io/hostname
      containers:
        - name: hello
          image: traefik/whoami:v1.12.0
          args: ["--port=8080"]
          ports:
            - name: http
              containerPort: 8080
          readinessProbe:
            httpGet:
              path: /health
              port: http
          lifecycle:
            preStop:
              sleep:
                seconds: 5  # let traffic move away before the pod stops
          resources:
            requests:
              cpu: 10m
              memory: 16Mi
            limits:
              memory: 64Mi
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
```

`hello/service.yaml`, which also holds the disruption budget:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: hello
spec:
  selector:
    app: hello
  ports:
    - name: http
      port: 80
      targetPort: http
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: hello
spec:
  minAvailable: 2
  selector:
    matchLabels:
      app: hello
```

`hello/kustomization.yaml`:

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: hello
resources:
  - namespace.yaml
  - deployment.yaml
  - service.yaml
```

Apply it, then send ten requests from inside the cluster:

```bash
kubectl apply -k hello
kubectl -n hello rollout status deployment/hello
kubectl -n hello get pods -o wide
kubectl run curl --rm -i --restart=Never \
  --image=curlimages/curl:8.17.0 --command -- \
  sh -c 'for i in $(seq 10); do curl -s http://hello.hello/ | grep Hostname; done'
```

Two parts of this are easy to get wrong:

- **Security.** The [restricted pod security level](https://kubernetes.io/docs/concepts/security/pod-security-standards/) requires a non-root user, a seccomp profile, no privilege escalation and all capabilities dropped. Leave one out and Kubernetes rejects the pods.
- **Placement.** The anti-affinity rule allows one replica per node. With three nodes, a fourth pod has nowhere to go, so `maxSurge: 0` makes an update remove an old pod before adding a new one.

**You're done when** the pods sit on three different nodes and the requests return more than one hostname.

**Docs:** [Managing objects with Kustomize](https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/)

## Stage 2: Break it

**Goal:** learn to read a failure before you have a real one.

Start by taking nodes out of service:

```bash
kubectl drain k3d-learn-server-1 --ignore-daemonsets --delete-emptydir-data
kubectl -n hello get pods,pdb
kubectl drain k3d-learn-server-2 --ignore-daemonsets --delete-emptydir-data --timeout=60s
```

I ran stages 1 and 2 on December 29, 2026. The first drain should work and leave one pod `Pending`. The second should time out, because evicting another pod would break the budget. Put both nodes back:

```bash
kubectl uncordon k3d-learn-server-1 k3d-learn-server-2
```

Next, change the image tag to one that doesn't exist, then the Service selector to one that matches nothing. Diagnose each with `kubectl describe`, `kubectl logs`, `kubectl get events` and `kubectl get endpointslices`. Run `kubectl apply -k hello` to put things right.

**You're done when** you can explain each failure from the command output alone.

**Docs:** [Debug applications](https://kubernetes.io/docs/tasks/debug/debug-application/)

## Stage 3: Let traffic in

**Goal:** route a hostname to the app, and block traffic you didn't ask for.

Many older tutorials start with ingress-nginx. Skip those: the project [announced its retirement for March 2026](https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/), and its [repository](https://github.com/kubernetes/ingress-nginx) is now archived. The Ingress API itself isn't going away, but it's frozen, and the [Kubernetes docs recommend Gateway API](https://kubernetes.io/docs/concepts/services-networking/ingress/) instead. The CKA covers both.

k3s bundles Traefik, which handles Ingress by default. Its Gateway API support [has to be switched on](https://docs.k3s.io/networking/networking-services).

**Project:** expose the app with an Ingress, then replace that with an HTTPRoute. Add a [NetworkPolicy](https://kubernetes.io/docs/concepts/services-networking/network-policies/) that only lets Traefik reach it.

**You're done when** `curl -H "Host: hello.example.com" http://localhost:8080` works, and the curl pod from stage 1 can no longer connect.

**Docs:** [Gateway API](https://gateway-api.sigs.k8s.io/)

## Stage 4: Keep some data

**Goal:** understand what replaces a Compose volume.

**Project:** run a small database as a StatefulSet with a PersistentVolumeClaim. k3s includes a [local storage provisioner](https://docs.k3s.io/storage), so claims work without extra setup. The data lives on one node's disk, though, so the pod can't follow it to another node.

**You're done when** you delete the pod and your data is still there, and you can say what would happen if that node died.

**Docs:** [Persistent volumes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/)

## Stage 5: Build a cluster you intend to keep

**Goal:** install Kubernetes on real machines. This is my next step.

**Project:** three VMs, each a k3s server with embedded etcd. Three is the minimum for high availability, because etcd needs a majority of servers to agree. k3s asks for at least [2 cores and 2 GB of RAM per server](https://docs.k3s.io/installation/requirements), before your own apps.

**You're done when** you power off one VM and `kubectl` still works through another.

**Docs:** [High availability embedded etcd](https://docs.k3s.io/datastore/ha-embedded)

If you want the CKA, also build a cluster with [kubeadm](https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/create-cluster-kubeadm/). The exam lists it by name, and k3s won't teach it to you.

## Stage 6: Let Git run it

**Goal:** stop applying things by hand.

**Project:** bootstrap Flux, then add cert-manager and monitoring through Git. My layout has two layers: platform first, then the apps that depend on it.

**You're done when** you delete the hello Deployment and Flux puts it back.

**Docs:** [Get started with Flux](https://fluxcd.io/flux/get-started/) and [repository structure](https://fluxcd.io/flux/guides/repository-structure/)

## Stage 7: Upgrade without downtime

**Goal:** make upgrades routine.

**Project:** drain a node, upgrade k3s, uncordon it, and move to the next. Don't skip minor versions.

**You're done when** all three nodes run the new version and a loop of requests to the app never failed.

**Docs:** [k3s manual upgrades](https://docs.k3s.io/upgrades/manual)

## When Kubernetes is the wrong choice

Stay on Compose if you have one server, or if a short restart during updates bothers nobody. One-node Kubernetes still goes down with its node, and you've added a control plane to look after. If your app is a single database on a single disk, a cluster won't make that disk redundant either.

Learning is a good enough reason to run a cluster. It isn't a reason to move services that already work, so mine are staying put.

When you're finished with the practice cluster, delete it:

```bash
k3d cluster delete learn
```
