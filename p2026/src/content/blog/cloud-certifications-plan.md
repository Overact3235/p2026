---
title: "First cloud and Kubernetes certifications: a plan"
description: "Comparing entry cloud and Kubernetes exams by cost and format, with a project for each."
pubDate: 2026-12-29
tags: ["certifications", "kubernetes", "cloud"]
draft: false
---

If you already run containers, CI and a few small servers, I'd take these in this order:

1. **Certified Kubernetes Administrator (CKA)**
2. **AWS Solutions Architect Associate (SAA-C03)**
3. **Terraform Associate (004)**

The three exams cost $665.50 before tax. This is a comparison and a study plan, not an exam report. All prices are in US dollars, checked on December 29, 2026.

## The comparison

| Exam | Cost | Format | Valid for | Renewal |
|---|---|---|---|---|
| [KCNA](https://training.linuxfoundation.org/certification/kubernetes-cloud-native-associate/) | $250, one retake included | 90 min, multiple choice | 2 years | [Pass it again](https://docs.linuxfoundation.org/tc-docs/certification/lf-handbook2/certificates-and-certification) before it expires |
| [CKA](https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/) | $445, one retake included | 2 hours, hands-on tasks | 2 years | [Pass it again](https://docs.linuxfoundation.org/tc-docs/certification/faq-cka-ckad-cks) before it expires |
| [AWS SAA-C03](https://aws.amazon.com/certification/certified-solutions-architect-associate/) | $150 | 130 min, 65 questions | 3 years | Pass the current version, or earn the Professional level |
| [Azure AZ-104](https://learn.microsoft.com/en-us/credentials/certifications/azure-administrator/) | Varies by region | 100 min, proctored | 12 months | [Free online assessment](https://learn.microsoft.com/en-us/credentials/certifications/renew-your-microsoft-certification), open book |
| [Google Associate Cloud Engineer](https://cloud.google.com/learn/certification/cloud-engineer) | $125 | 2 hours, 50-60 questions | 3 years | $75, one-hour exam |
| [Terraform Associate](https://developer.hashicorp.com/certifications/terraform-associate) | [$70.50](https://www.ibm.com/support/pages/node/7272557), no free retake | 1 hour, multiple choice | 2 years | Pass it again, or pass a higher-level Terraform exam |

Microsoft's exam page only says the AZ-104 price depends on where you take it, so look it up before you budget.

## Why this order

**CKA first.** It's the only exam here made up of hands-on tasks. If you already work with containers, it's the closest next step, and you can practise on your own hardware without a cloud bill. Troubleshooting is the largest section at 30%. The exam currently runs Kubernetes v1.37, and the version usually moves four to eight weeks after each Kubernetes release, so check it again before you book.

You get 12 months to take the exam after buying it. I'd still study first and pay later.

**AWS second.** SAA-C03 is about choosing between designs: security, resilience, performance and cost. That fills in what a small server doesn't teach, such as identity policies, private networks and managed databases. I found no announced successor. AWS's [September 2026 update](https://aws.amazon.com/blogs/training-and-certification/september-2026-new-offerings/) covers three other exams. Some third-party sites sell guides for an "SAA-C04", but [AWS's own exam guide](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/solutions-architect-associate-03.html) still says C03.

**Terraform third.** It's the cheapest and shortest. If you build the AWS project in Terraform, much of the practice is already done. The exam tests Terraform 1.12, so read the docs for that version.

## When to choose differently

- **You're new to containers.** Consider KCNA first. Otherwise I'd skip it, because $250 is more than half the price of the CKA.
- **You already use Azure or Google Cloud.** Take that provider's exam instead of the AWS one. One cloud is enough to start.
- **Money is tight.** Start with Terraform, then decide.
- **You want a DevOps title from Microsoft.** Don't start AZ-400. It [retires on February 1, 2027](https://learn.microsoft.com/en-us/credentials/certifications/devops-engineer/). Its replacement is [AZ-401, for the Agentic DevOps Engineer Expert certification](https://techcommunity.microsoft.com/blog/skills-hub-blog/new-microsoft-certified-agentic-devops-engineer-expert/4528356), which also requires AZ-104 or the GitHub Copilot certification. It launched in beta, and I couldn't confirm that the final version is out.

## One project for each

A certificate says you passed. A public repo shows what you can do. Each of these should end with a README, a teardown step and an honest list of what broke.

| Exam | Project to publish |
|---|---|
| KCNA | One small app on a local [kind](https://kind.sigs.k8s.io/docs/user/quick-start/) cluster, with a diagram of what each Kubernetes object does |
| CKA | A cluster built with [kubeadm](https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/create-cluster-kubeadm/) on local virtual machines, then broken on purpose, with a written fix for each fault |
| AWS SAA-C03 | A static site and a small API, defined in code, with a cost estimate and a note on each design choice |
| Azure AZ-104 | A private network with one VM, role assignments and alerts, written in Bicep |
| Google ACE | A container on Cloud Run with a least-privilege service account and a budget alert |
| Terraform | A reusable module, tested in CI, that deploys the AWS project using [short-lived credentials instead of stored keys](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws) |

I'd start with the CKA one. Good faults to practise are a stopped kubelet, a Service whose selector matches nothing, and a volume claim that never binds. For kubeadm, allow at least 2 GiB of RAM per machine and 2 CPUs for the control plane.

## What about AI infrastructure?

If you care about inference, meaning running models rather than training them, I'd look at NVIDIA's [AI Model and Application Development associate exam](https://www.nvidia.com/en-us/learn/certification/ai-model-application-development-associate/). It costs $125, takes an hour and lasts two years. Its topics include batching, KV caching, quantization and time to first token. But inference concepts are only 15% of the exam, and there's no hands-on lab.

NVIDIA's [AI Infrastructure and Operations associate](https://www.nvidia.com/en-us/learn/certification/ai-infrastructure-operations-associate/) is also $125, but leans towards data centers: GPUs, power, cooling and networking. AWS's [Generative AI Developer Professional](https://aws.amazon.com/certification/certified-generative-ai-developer-professional/) is $300 and aimed at people with two or more years of experience, so it isn't a first exam.

I'd treat all three as optional. A better first step is a project: serve a small open model with [vLLM](https://docs.vllm.ai/en/latest/usage/metrics.html), collect its built-in metrics, and publish latency and throughput as you add concurrent requests. If you still want the exam after that, the NVIDIA one brings the total to $790.50.

## The full cost

| Item | Cost |
|---|---|
| CKA | $445.00 |
| AWS SAA-C03 | $150.00 |
| Terraform Associate | $70.50 |
| **Three exams** | **$665.50** |
| One failed AWS attempt | +$150.00 |
| One failed Terraform attempt | +$70.50 |

Tax, courses and cloud usage are extra. The CKA price already includes two practice exam sessions. CKA and Terraform also expire after two years, so this isn't a one-time cost.

## Don't let the lab cost more than the exam

Free offers help, but read how each one ends:

- **AWS:** new accounts get [$100 in credits and can earn $100 more](https://aws.amazon.com/free/). The free plan closes after six months or when the credits run out. Open the account when you're ready to study AWS, not before.
- **Azure:** [$200 to use within 30 days](https://azure.microsoft.com/en-us/pricing/purchase-options/azure-account), plus limited free services.
- **Google Cloud:** [$300 in credits](https://cloud.google.com/learn/certification/cloud-engineer) for new customers.

The usual trap is something small that bills by the hour. A managed Kubernetes control plane on AWS is [$0.10 an hour](https://aws.amazon.com/eks/pricing/), about $73 a month before you run anything on it. A NAT gateway, at the [$0.045 an hour in AWS's example](https://aws.amazon.com/vpc/pricing/), is about $33 a month plus data. Destroy the lab at the end of every session.

Set a budget alert before you create anything else. This one emails you when AWS spending passes 80% of $10. It needs the AWS CLI, signed in with permission to manage budgets. Replace the email address first:

```bash
cat > budget.json <<'EOF'
{
  "BudgetName": "study-lab",
  "BudgetLimit": { "Amount": "10", "Unit": "USD" },
  "BudgetType": "COST",
  "TimeUnit": "MONTHLY",
  "CostTypes": { "IncludeCredit": false }
}
EOF

cat > alerts.json <<'EOF'
[
  {
    "Notification": {
      "NotificationType": "ACTUAL",
      "ComparisonOperator": "GREATER_THAN",
      "Threshold": 80,
      "ThresholdType": "PERCENTAGE"
    },
    "Subscribers": [
      { "SubscriptionType": "EMAIL", "Address": "you@example.com" }
    ]
  }
]
EOF

ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)

aws budgets create-budget \
  --account-id "$ACCOUNT_ID" \
  --budget file://budget.json \
  --notifications-with-subscribers file://alerts.json
```

Then check that it exists:

```bash
aws budgets describe-budgets --account-id "$ACCOUNT_ID" \
  --query "Budgets[].BudgetName" --output text
```

The output should include `study-lab`. `IncludeCredit` is `false` so that free credits don't hide what you're using.

This is an alert, not a limit. AWS updates budget data [up to three times a day](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html), so a mistake can run for hours before the email arrives. Google's [alerts-only budgets](https://cloud.google.com/billing/docs/how-to/budgets) don't cap spending either. Deleting what you built is still the only reliable off switch.
