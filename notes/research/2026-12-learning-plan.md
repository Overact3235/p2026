# Learning Plan: Kubernetes, Local AI, Cloud, and Reusable Proof

- Date: 2026-12-29
- Stories: Epics 9 to 11 in [`tasks.md`](../../tasks.md), and Cloud and Certifications in [`backlog/epics.md`](../../backlog/epics.md)

This is a public learning plan. It ranks 26 small projects by how much skill a reader can see in the result, compared with the effort. Short version: **start with locked workflow actions (P3), the repeatable benchmark (L1), and decision records (P1).** They score well and wait on nothing. Deploying to a cloud without stored keys (C3) has the best score, but two smaller cloud stories come first.

## Where things stand

- Kubernetes: rehearsals in containers only.
- Local AI: processor-only benchmarks on two machines.
- Cloud and certifications: not started. No certification is claimed.
- Reusable proof: the site has a decision log and one published benchmark method. The Epic 11 stories are not started.

## How the ranking works

**Score = visible skill divided by effort.** Both are judgement calls, not measurements.

- Visible skill, 1 to 5: 5 means a reader can check a hard result for themselves. 1 means they have to take it on trust.
- Effort: S = 1 (a few sittings), M = 2 (one to two weeks of spare time), L = 3 (longer, or likely to grow).
- Ties go to the story that directly unlocks more stories, then the one with fewer stories ahead of it, then ID order.
- The score covers the story alone. "Needs first" lists all the stories that have to come before it.

## Top ten

| Rank | Story | Skill | Size | Score | Needs first | Why it ranks here |
|---|---|---|---|---|---|---|
| 1 | C3: Deploy without stored keys | 5 | S | 5.0 | C1, C2 | A denied run from the wrong branch is clear proof. |
| 2 | P3: Locked workflow actions | 4 | S | 4.0 | none | Useful on this repo right away. |
| 3 | L1: Repeatable benchmark | 3 | S | 3.0 | none | Three other stories build on it. |
| 4 | P1: Lab decision records | 3 | S | 3.0 | none | Shows reasoning, not just results. |
| 5 | L2: Integrated graphics test | 3 | S | 3.0 | L1 | One clear question, useful either way it goes. |
| 6 | C4: Teardown drill | 3 | S | 3.0 | C1, C2 | Proves the code is complete and limits cost. |
| 7 | K2: GitOps with Flux | 5 | M | 2.5 | K1 | Opens up most of the Kubernetes work. |
| 8 | L5: Model serving on Kubernetes | 5 | M | 2.5 | K1, K2, L1 | Joins the Kubernetes and AI work. |
| 9 | L3: Evaluation set with an answer key | 5 | M | 2.5 | none | Makes every later accuracy claim checkable. |
| 10 | P4: SBOM and signed provenance | 5 | M | 2.5 | P3 | Readers can run the verification themselves. |

## The rest

| Rank | Story | Skill | Size | Score | Needs first |
|---|---|---|---|---|---|
| 11 | K5: Rolling upgrade | 5 | M | 2.5 | K1, K2, K4 |
| 12 | K6: Failure drills | 5 | M | 2.5 | K1, K2, K4 |
| 13 | C2: Static site with Terraform | 4 | M | 2.0 | C1 |
| 14 | C1: Account guardrails and budget alert | 2 | S | 2.0 | none |
| 15 | K1: Cluster as code | 4 | M | 2.0 | none |
| 16 | P2: Benchmark template | 2 | S | 2.0 | L1 |
| 17 | C6: Study map | 2 | S | 2.0 | none |
| 18 | P5: Accessibility and performance budgets in CI | 4 | M | 2.0 | none |
| 19 | P6: Small upstream contribution | 4 | M | 2.0 | none |
| 20 | L4: Small model for sorting requests | 4 | M | 2.0 | L3 |
| 21 | P7: Small open source MCP server | 4 | M | 2.0 | L1, P2 |
| 22 | L6: Tracing and cost | 4 | M | 2.0 | K1, K2, L1, L5 |
| 23 | K4: Monitoring that answers questions | 3 | M | 1.5 | K1, K2 |
| 24 | K3: Gateway API and certificates | 3 | M | 1.5 | K1, K2 |
| 25 | C5: Small API | 4 | L | 1.3 | C1, C2, C3 |
| 26 | L7: Do we need an inference platform? | 4 | L | 1.3 | K1, K2, L1, L5, P1 |

"None" means no other story. P5 also waits on step 2.1 of the remediation roadmap, and P6 waits on finding a real problem to fix. K5 and K6 tie with the top ten on score. They rank lower only because more has to exist first.

## Suggested order

1. **No new infrastructure needed:** P3, L1, P1, L2, L3, P4.
2. **Cluster:** K1, K2, K4, K6, K5. Drills come before the upgrade, so recovery has been practised first.
3. **AI on the cluster:** L5, then L6. L7 waits until the plain setup shows a real limit.
4. **Cloud, once an account and spending limit are chosen:** C1, C2, C3, C4. Keep them close together, since new-account credits expire.
5. **Fit in between:** P2, L4, P5, P6, P7, K3, C6, C5.

## What was checked, and what it changes

All checked on 2026-12-29. Versions will age, so check again before starting a story.

### Kubernetes

- **Start on 1.36, then upgrade to 1.37.** Kubernetes maintains 1.38, 1.37, and 1.36, and 1.38.0 came out on 2026-12-16 ([releases][k8s]). The [Flux 2.10 announcement][flux] lists 1.35 to 1.37 as supported, though the [install page][flux-install] says "v1.37 and later". Going from 1.36 to 1.37 stays inside both. kubeadm does not support [skipping minor versions][kubeadm].
- **Use Gateway API, not ingress-nginx.** The ingress-nginx [retirement notice][nginx] ended releases and security fixes after March 2026, and its [repository][nginx-repo] is archived. The older Ingress API still works but is [frozen, and Kubernetes recommends Gateway instead][ingress]. ingress-nginx was one controller for that API, so these are two separate facts.
- **Turn on Gateway support in cert-manager.** It has to be [enabled in the configuration][certm], and the page still labels the feature beta.
- **Three members survive one loss.** etcd needs a [majority to agree on changes][etcd], so the two-server drill in K6 should lose quorum. That is the prediction to test.

### Local AI

- **llama.cpp covers L1 and L2.** `llama-bench` [repeats each test five times by default and can write JSONL][bench]. The project documents [Vulkan and SYCL builds][build], and SYCL covers Intel integrated graphics. Which one to use depends on the graphics chip.
- **It also covers L4 and L5.** Its server can [limit output to a JSON schema and expose Prometheus metrics][server]. A valid format does not make the answer correct, which is why L3 comes first.
- **KServe and llm-d overlap.** KServe's [LLMInferenceService][kserve] is built on llm-d, which joined the CNCF as a [Sandbox project in March 2026][llmd]. L7 should compare a plain Deployment with that stack, not treat the two as rivals.
- **Inference routing is moving.** The Gateway API Inference Extension project says its endpoint picker [moved to llm-d, and its InferencePool API is moving to the main Gateway API repo][gaie]. Older tutorials may point to the wrong place.
- **Note the version when tracing.** OpenTelemetry's GenAI conventions [moved to their own repository][otel], where the first standalone release is [v0.1.0][otel-rel]. Names may still change.

### Cloud

- **OIDC replaces stored cloud keys.** GitHub issues a token for the workflow, and the cloud [exchanges it for short-lived access][oidc]. The cloud side must have [at least one condition][oidc-aws], or untrusted repos could ask for access.
- **Check the subject format first.** Repos created after 2026-07-15 use a [new format that includes owner and repo IDs][oidc-ref]. A new demo repo will not match trust rules copied from older guides.
- **Budget alerts are late.** AWS updates budget data [up to three times a day][budget], and charges can arrive before the warning. Teardown is the real cost control.
- **The free period is short.** New AWS customers can get up to $200 in credits, and the free plan ends [after 6 months or when credits run out][aws-free]. Open the account when C1 is ready to start, not before.
- **Terraform state locking changed.** The S3 backend locks with `use_lockfile`, and [DynamoDB locking is deprecated][tf-s3].
- **Exams as study maps:**

| Exam | Format and price | Stories that practise it |
|---|---|---|
| [CKA][cka] | 2-hour hands-on test, $445 with one free retake; troubleshooting is 30% | K1 to K6 |
| [Terraform Associate][tf-cert] | One-hour multiple choice, tests Terraform 1.12, [$70.50][tf-price] | C1 to C4 |
| [AWS Solutions Architect Associate][saa] | 65 questions in 130 minutes, $150 | C1 to C5, only part of the exam |

### Reusable proof

- **Lockfiles now beat pinning by hand.** GitHub made workflow lockfiles [generally available on 2026-10-28, including on Free plans][lock-ga], and says they [supersede SHA pinning][secure-use] for repos that adopt them. Dependabot updates the lock in the same pull request. They cover actions only, [not reusable workflows, runner images, or other build inputs][lock].
- **Use `actions/attest`.** The older `attest-build-provenance` action is [now a wrapper around it][attest-old]. The newer one handles [both provenance and SBOMs][attest].
- **Claim the right level.** GitHub says attestations alone give [SLSA v1.0 Build Level 2][gh-att]. The current approved spec is [v1.2][slsa]. No GitHub page mapping its attestations to v1.2 turned up, so P4 should say "v1.0 Build Level 2". Provenance shows where a build came from, not that it is safe.
- **Attestations are public and permanent.** For public repos they go into a [public transparency log][gh-att]. Check what identity details they include before turning this on.
- **Tools find only some accessibility problems.** W3C says [no tool alone can decide][wai] whether a site meets the standards. Lighthouse CI can [fail a build on category scores][lhci], but P5 still needs a manual pass.
- **Build for the current MCP version.** The [2026-07-28 specification][mcp] made the protocol stateless, removed the opening handshake, and deprecated Roots, Sampling, and Logging. Older tutorials will be out of date.

## Rules for publishing

- Publish failed runs and wrong predictions too.
- Use made-up data in the evaluation set, never real messages.
- Use placeholder names and addresses. Remove account IDs, hostnames, and tokens from manifests, plans, traces, and screenshots.
- Treat exam results, upstream contributions, and package publishing as privacy checkpoints. They can tie the site to a person.
- Say "planned" until a story's checks have passed.

## Articles

Six are already being written: `kubernetes-quorum-test`, `kubernetes-learning-path`, `local-llm-on-a-small-vps`, `local-llm-setting-test`, `cloud-certifications-plan`, and `proof-over-badges`. The article named in each story is new and should link back to these instead of repeating them. Names are working titles.

## Open choices

- When three separate machines are available for the final version of K1.
- Which cloud to use, and the most to spend on it.
- Whether upstream work and published packages use this project's identity.

[k8s]: https://kubernetes.io/releases/
[flux]: https://fluxcd.io/blog/2026/10/flux-v2.10.0/
[flux-install]: https://fluxcd.io/flux/installation/
[kubeadm]: https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-upgrade/
[nginx]: https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/
[nginx-repo]: https://github.com/kubernetes/ingress-nginx
[ingress]: https://kubernetes.io/docs/concepts/services-networking/ingress/
[certm]: https://cert-manager.io/docs/usage/gateway/
[etcd]: https://etcd.io/docs/v3.6/faq/
[bench]: https://github.com/ggml-org/llama.cpp/blob/master/tools/llama-bench/README.md
[build]: https://github.com/ggml-org/llama.cpp/blob/master/docs/build.md
[server]: https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md
[kserve]: https://kserve.github.io/website/docs/model-serving/generative-inference/llmisvc/llmisvc-overview
[llmd]: https://www.cncf.io/projects/llm-d/
[gaie]: https://github.com/kubernetes-sigs/gateway-api-inference-extension
[otel]: https://opentelemetry.io/docs/specs/semconv/gen-ai/
[otel-rel]: https://github.com/open-telemetry/semantic-conventions-genai/releases/tag/v0.1.0
[oidc]: https://docs.github.com/en/actions/concepts/security/openid-connect
[oidc-aws]: https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws
[oidc-ref]: https://docs.github.com/en/actions/reference/security/oidc
[budget]: https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html
[aws-free]: https://aws.amazon.com/free/
[tf-s3]: https://developer.hashicorp.com/terraform/language/backend/s3
[cka]: https://www.cncf.io/training/certification/cka/
[tf-cert]: https://developer.hashicorp.com/certifications/infrastructure-automation
[tf-price]: https://www.ibm.com/support/pages/node/7272557
[saa]: https://aws.amazon.com/certification/certified-solutions-architect-associate/
[lock-ga]: https://github.blog/changelog/2026-10-28-github-actions-workflow-lockfiles-are-generally-available
[secure-use]: https://docs.github.com/en/actions/reference/security/secure-use
[lock]: https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles
[attest-old]: https://github.com/actions/attest-build-provenance
[attest]: https://github.com/actions/attest
[gh-att]: https://docs.github.com/en/actions/concepts/security/artifact-attestations
[slsa]: https://slsa.dev/spec/v1.2/
[wai]: https://www.w3.org/WAI/test-evaluate/
[lhci]: https://github.com/GoogleChrome/lighthouse-ci/blob/main/docs/configuration.md
[mcp]: https://modelcontextprotocol.io/specification/2026-07-28/changelog
