---
title: "One possible path through cloud certifications"
description: "A possible order for cloud and Kubernetes exams, with costs and a project each."
pubDate: 2026-12-29
tags: ["certifications", "kubernetes", "cloud"]
draft: false
---

A certification path is only a suggestion. Everyone's certification journey is different, and the right first exam depends on what you already know and use.

Here's one possible path for someone who already runs containers, CI and a few small servers:

1. Certified Kubernetes Administrator (CKA)
2. AWS Solutions Architect Associate (SAA-C03)
3. Terraform Associate (004)

I'm comparing exams here, not reporting on ones I've taken. The three cost $665.50 before tax. Prices are in US dollars, checked on December 29, 2026.

## Pick a different start if...

- You already use Azure or Google Cloud at work. Start with that provider's exam, AZ-104 or Associate Cloud Engineer, and skip the AWS one. One cloud is enough to begin with.
- You're new to containers. KCNA is a gentler way in than the CKA. It's multiple choice, and it costs $250 instead of $445.
- You want the cheapest first step. That's Terraform at $70.50, though a failed attempt means paying again.
- You want Linux or networking basics first. Start there and leave these exams for later. A small server of your own is enough to practise on.
- You don't need a certificate at all. Skip the exams and build one of the projects below.

If you were planning on Microsoft's AZ-400, note that it [retires on February 1, 2027](https://learn.microsoft.com/en-us/credentials/certifications/devops-engineer/).

## The comparison

| Exam | Cost | Format | Valid for | Renewal |
|---|---|---|---|---|
| [KCNA](https://training.linuxfoundation.org/certification/kubernetes-cloud-native-associate/) | $250, one retake included | 90 min, multiple choice | 2 years | [Pass it again](https://docs.linuxfoundation.org/tc-docs/certification/lf-handbook2/certificates-and-certification) before it expires |
| [CKA](https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/) | $445, one retake included | 2 hours, hands-on tasks | 2 years | [Pass it again](https://docs.linuxfoundation.org/tc-docs/certification/faq-cka-ckad-cks) before it expires |
| [AWS SAA-C03](https://aws.amazon.com/certification/certified-solutions-architect-associate/) | $150 | 130 min, 65 questions | 3 years | Pass the current version, or earn the Professional level |
| [Azure AZ-104](https://learn.microsoft.com/en-us/credentials/certifications/azure-administrator/) | Varies by region | 100 min, proctored | 12 months | [Free online assessment](https://learn.microsoft.com/en-us/credentials/certifications/renew-your-microsoft-certification), open book |
| [Google Associate Cloud Engineer](https://cloud.google.com/learn/certification/cloud-engineer) | $125 | 2 hours, 50-60 questions | 3 years | $75, one-hour exam |
| [Terraform Associate](https://developer.hashicorp.com/certifications/terraform-associate) | [$70.50](https://www.ibm.com/support/pages/node/7272557), no free retake | 1 hour, multiple choice | 2 years | Pass it again, or pass a higher-level Terraform exam |

## Why this order could make sense

The CKA is the only exam here made up of hands-on tasks. If you already work with containers, it's a close next step, and you can practise on your own hardware without a cloud bill. Troubleshooting is the largest section, at 30%. The exam currently runs Kubernetes v1.37, and the version usually moves four to eight weeks after each Kubernetes release, so check it again before you book. You get 12 months to take the exam after buying it, so you can also study first and pay later.

AWS could come second because SAA-C03 is about choosing between designs. It covers things a small server doesn't teach, such as identity policies, private networks and managed databases. Some third-party sites sell guides for an "SAA-C04", but [AWS's own exam guide](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/solutions-architect-associate-03.html) still says C03.

Terraform fits third if you build the AWS project with it, because much of the practice is then already done. The exam tests Terraform 1.12, so read the docs for that version.

## One project for each

You can build any of these without booking the exam. Each project should end with a README, a teardown step and a list of what broke.

| Exam | Project to publish |
|---|---|
| KCNA | One small app on a local [kind](https://kind.sigs.k8s.io/docs/user/quick-start/) cluster, with a diagram of what each Kubernetes object does |
| CKA | A cluster built with [kubeadm](https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/create-cluster-kubeadm/) on local virtual machines, then broken on purpose, with a written fix for each fault |
| AWS SAA-C03 | A static site and a small API, defined in code, with a cost estimate and a note on each design choice |
| Azure AZ-104 | A private network with one VM, role assignments and alerts, written in Bicep |
| Google ACE | A container on Cloud Run with a least-privilege service account and a budget alert |
| Terraform | A reusable module, tested in CI, that deploys the AWS project using [short-lived credentials instead of stored keys](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws) |

For the CKA project, good faults to practise are a stopped kubelet, a Service whose selector matches nothing, and a volume claim that never binds. Allow at least 2 GiB of RAM per machine and 2 CPUs for the control plane.

## Don't let the lab cost more than the exam

New accounts come with free credits, but read how they end. On AWS, you get [$100 and can earn $100 more](https://aws.amazon.com/free/), and the free plan closes after six months or when the credits run out. Azure gives you [$200 to use within 30 days](https://azure.microsoft.com/en-us/pricing/purchase-options/azure-account). Open the account when you're ready to study, not before.

The usual trap is something small that bills by the hour. A managed Kubernetes control plane on AWS is [$0.10 an hour](https://aws.amazon.com/eks/pricing/), about $73 a month before you run anything on it. A NAT gateway, at the [$0.045 an hour in AWS's example](https://aws.amazon.com/vpc/pricing/), is about $33 a month plus data. Destroy the lab at the end of every session.

Set a budget alert before you create anything else, but don't count on it to stop the spending. AWS updates budget data [up to three times a day](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html), so a mistake can run for hours before the email arrives.
