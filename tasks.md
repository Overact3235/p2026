# Tasks

This file tracks active work. Use `roadmap.md` for direction and `backlog/` for ideas that are not scheduled yet.

## Epic 1: Publishing Workflow

- Create a clear path from project update to blog draft, including metadata, slug, and review state.
- Decide which content source is authoritative for new work: `projects`, `blog`, or both with one as the trigger.
- Prefer `projects` as the publishing trigger and treat blog posts as derived draft artifacts.
- Define a seed-note format for each project so bullet points, links, and angle notes can be turned into a post later.
- Add a scaffold or generator command that reads project metadata plus seed notes and writes a `draft: true` blog post file.
- Add or update project detail pages so a project can have a stable home.
- Keep RSS/feed and metadata basics wired into the homepage and footer.
- Keep human review in the loop so automation drafts content without auto-publishing it.

## Epic 2: CMS Evaluation and Authoring UX

- Keep the repo and Markdown content collections as the source of truth.
- Compare the lightest authoring options first: plain file workflow, Front Matter CMS, and Pages CMS.
- Add Keystatic to the comparison only if a richer in-repo admin layer becomes necessary.
- Evaluate EmDash as part of the Astro 7 sub-epic (Phase 5 in `notes/remediation-roadmap.md`).
- Treat a browser CMS as an authoring layer, not a separate content platform or database.
- If a CMS is added, make sure its output still lands in Git so the existing build flow remains the publish trigger.
- Prefer draft-first writing and review over direct production publishing.

## Epic 3: Content Model and Docs Cleanup

- Reconcile `/timeline` with the current project/blog structure.
- Update README and AGENTS content to match the live Astro app and planning workflow.
- Review frontmatter schemas for blog and projects so they are aligned with the publishing workflow.
- Align blog writing guidance across `AGENTS.md`, `README.md`, and `prompts/blog_prompt.md`, especially target length and required frontmatter.
- Confirm whether project `slug` should remain a reserved content-entry slug or be documented and validated differently.
- Document how `roadmap.md`, `tasks.md`, and `backlog/` are meant to work together.
- Make sure any new automation writes draft content first, not production-ready posts.

## Epic 4: Preview Environments and Branch Flow

- Keep `main` as the public production branch and integration branch unless the project complexity proves otherwise.
- Add a disposable `preview` branch for selective Netlify deploys when a stable test URL is useful.
- Decide when Netlify PR previews are enough versus when the `preview` branch should be updated manually.
- Define a safe workflow for syncing a chosen `feature/*` branch onto `preview` without muddying production history.
- Document when a true `develop` branch would be worth introducing later.
- Use the preview environment for SEO, plugin, and build checks before changes reach `main`.

## Epic 5: Site Quality

- Add a lightweight SEO skill for title, description, canonical, and social metadata checks.
- Add a lightweight performance skill for static output, bundle size awareness, and Lighthouse-oriented checks.
- Use those checks to validate the homepage, blog index, project pages, and preview builds after each change.
- Keep validation steps repeatable so they can be run without extra setup.

## Epic 6: CSS Maintainability

- Audit `src/styles/global.css` and group repeated rules into clearer sections.
- Split the stylesheet only if the file is becoming hard to navigate, not just because it is large.
- Prefer structure, naming, and comment boundaries before introducing new CSS files.
- Keep the existing visual system intact while improving readability for future edits.

## Epic 7: Automation and Release Content

- Draft a blog post about GitHub Actions and semantic versioning using the current repo workflows as source material.
- Keep the post human and practical, focused on what the workflow does and why it exists.
- Leave n8n as a future wrapper around a local draft-generation workflow until the content loop is stable enough to support it.
- If open-source or VPS tooling comes up again, evaluate it separately so it does not distract from the publishing path.

## Epic 8: Lightweight Interactions

- Add small JS enhancements that improve usability without turning the site into an app.
- Prefer plain scripts and Astro page/layout scripts over framework islands.
- Start with status filters, heading copy-links, or other interactions that help readers navigate content.
- Keep every interaction optional, fast, and respectful of the existing static-first approach.

## Epic 9: Kubernetes Lab

Learn to run a small cluster and keep it running. Done so far: rehearsals in containers only. Everything below is planned. Ranking, sources, and size definitions for Epics 9 to 11 are in `notes/research/2026-12-learning-plan.md`.

- **K1: Cluster as code.** A three-server cluster can be rebuilt from files in a repo.
  - Check: following only the written steps, empty machines become three `Ready` control-plane nodes.
  - Check: all three etcd members report healthy.
  - Check: a second rebuild from scratch works without undocumented fixes.
  - Size: M. Depends on: nothing for the container version, three machines for the final one. Article: `three-server-kubernetes-cluster`.
- **K2: GitOps with Flux.** Git decides what runs on the cluster, and Flux puts it back when it drifts.
  - Check: `flux check` passes and every Flux resource is `Ready`.
  - Check: a Deployment deleted by hand comes back without a manual apply.
  - Check: a `git revert` rolls back a bad change.
  - Check: no plaintext secret is in the repo or its history.
  - Size: M. Depends on: K1. Article: `gitops-with-flux-first-week`.
- **K3: Gateway API and certificates.** A test app is served over HTTPS through Gateway API, with certificates that renew themselves.
  - Check: an `HTTPRoute` serves the app, with no `Ingress` resource in the repo.
  - Check: cert-manager issues the certificate, and a forced renewal succeeds.
  - Check: published manifests use placeholder names only.
  - Size: M. Depends on: K2. Article: `gateway-api-instead-of-ingress`.
- **K4: Monitoring that answers questions.** One dashboard and one alert show whether the cluster and the test app are healthy.
  - Check: node, etcd, and app metrics are visible, and the dashboards are stored in Git.
  - Check: the alert fires when its fault is caused on purpose, and clears after the fix.
  - Check: each alert links to a short note on what to do.
  - Size: M. Depends on: K2. Article: `kubernetes-monitoring-one-useful-alert`.
- **K5: Rolling upgrade.** The cluster moves up one Kubernetes minor version while a probe measures what users would notice.
  - Check: all nodes report the new version, upgraded one at a time.
  - Check: the probe log gives total and failed requests, including if some failed.
  - Check: the target version is on Flux's supported list before starting.
  - Size: M. Depends on: K4. Article: `kubernetes-rolling-upgrade-measured`.
- **K6: Failure drills.** Planned failures show what the cluster survives and how long recovery takes.
  - Check: losing one server, losing two servers, and restoring etcd from a snapshot each get a written prediction before the run.
  - Check: each drill records detection time, recovery time, and what the prediction got wrong.
  - Check: another person could repeat each drill from its steps.
  - Size: M. Depends on: K4. Article: `kubernetes-failure-drills`, a follow-up to `kubernetes-quorum-test`.

## Epic 10: Local AI Inference

Find out what small models can do on ordinary hardware, with numbers that can be checked. Done so far: processor-only benchmarks on two machines. Everything below is planned.

- **L1: Repeatable benchmark.** One command produces a result that can be compared with a run from another day or machine.
  - Check: each result records the model file hash, quantization, llama.cpp build, and settings.
  - Check: output has raw runs as JSONL plus the median and spread of at least five runs.
  - Check: two sessions on the same machine agree within the reported spread, or the write-up says why not.
  - Size: S. Depends on: nothing. Article: `repeatable-llm-benchmark`.
- **L2: Integrated graphics test.** A side-by-side run shows whether integrated graphics beats the processor for the same model.
  - Check: model file, prompt size, and output size are identical in both runs.
  - Check: the log proves the graphics device did the work.
  - Check: prompt processing and text generation are reported separately, even if graphics loses.
  - Size: S. Depends on: L1. Article: `llm-on-integrated-graphics`.
- **L3: Evaluation set with an answer key.** Models are scored against known right answers, not against each other.
  - Check: at least 100 made-up requests are labelled before any model sees them.
  - Check: the labelling rules are written down, and part of the set is held back from prompt tuning.
  - Check: the report gives accuracy overall and per category, with an uncertainty range. Agreement between models is never called accuracy.
  - Size: M. Depends on: nothing. Article: `llm-accuracy-needs-an-answer-key`.
- **L4: Small model for sorting requests.** A small local model sorts requests into fixed categories, and the result is compared with simple rules.
  - Check: every output is valid against a JSON schema.
  - Check: held-out accuracy is compared with keyword rules and with always picking the most common category.
  - Check: "not sure" is an allowed answer with a defined next step.
  - Size: M. Depends on: L3. Article: `small-model-vs-keyword-rules`.
- **L5: Model serving on Kubernetes.** The cluster runs a model server like any other app, with limits, health checks, and measured load.
  - Check: Flux deploys it, and it takes traffic only after the model has loaded.
  - Check: a load test reports median and 95th percentile latency at several concurrency levels.
  - Check: a model or version change is rolled out while a probe counts failed requests.
  - Size: M. Depends on: K2, L1. Article: `serving-a-small-llm-on-kubernetes`.
- **L6: Tracing and cost.** Each request can be followed from start to finish and given an estimated cost.
  - Check: a trace shows model, token counts, and duration, using OpenTelemetry GenAI names with the version noted.
  - Check: prompt and response text are left out of traces by default.
  - Check: cost per 1,000 requests is published in US dollars with its formula and assumptions.
  - Size: M. Depends on: L5. Article: `what-a-local-llm-request-costs`.
- **L7: Do we need an inference platform?** A decision record says whether KServe or llm-d earns its place over a plain Deployment.
  - Check: requirements are written before the trial.
  - Check: one platform is installed on a test cluster, or the exact requirement that rules it out is documented.
  - Check: the record compares moving parts, idle resource use, and features actually used.
  - Size: L. Depends on: L5, P1. Article: `kserve-llm-d-or-a-deployment`.

## Epic 11: Reusable Proof

Turn finished work into things a reader can check or reuse. Everything below is planned.

- **P1: Lab decision records.** Each big lab choice has a short record of the options, the reason, and what would change it.
  - Check: a template follows the format in `decisions.md`.
  - Check: three records exist, each with at least one rejected option.
  - Check: each article about a choice links to its record.
  - Size: S. Depends on: nothing. Article: `decision-records-for-a-home-lab`.
- **P2: Benchmark template.** Anyone can copy one folder and publish a benchmark with the same rules.
  - Check: it covers question, setup, method, raw data, median, spread, and limits.
  - Check: one existing benchmark is redone with it.
  - Check: a script rebuilds the summary table from the raw data.
  - Size: S. Depends on: L1. Article: `benchmark-template`.
- **P3: Locked workflow actions.** Every action this repo runs resolves to a reviewed commit.
  - Check: every workflow is covered by `.github/workflows/actions.lock`, or by full commit SHAs if the lockfile does not fit.
  - Check: Dependabot opens an update that includes the matching lock change.
  - Check: deploy, release, and PR notes workflows still pass.
  - Size: S. Depends on: nothing; coordinate with step 2.2 in `notes/remediation-roadmap.md`. Article: `github-actions-lockfile`.
- **P4: SBOM and signed provenance.** A reader can verify which commit and workflow built a copy of the site.
  - Check: the build creates an SBOM and signed attestations for the site archive.
  - Check: `gh attestation verify` passes on the real archive and fails on a changed copy.
  - Check: the write-up names the SLSA level claimed and what it does not prove.
  - Size: M. Depends on: P3. Article: `signed-provenance-for-a-static-site`.
- **P5: Accessibility and performance budgets in CI.** A pull request fails when it makes the site clearly slower or less accessible.
  - Check: checks run against the built pages, not the live site.
  - Check: a deliberate accessibility error and an oversized page each fail the build.
  - Check: a keyboard and screen reader pass is recorded separately, because tools cannot catch everything.
  - Size: M. Depends on: step 2.1 in `notes/remediation-roadmap.md`. Article: `accessibility-budget-in-ci`.
- **P6: Small upstream contribution.** One fix or docs improvement found during the lab goes back to an open source project.
  - Check: the problem is reproduced on a current version, and existing issues are searched first.
  - Check: the change follows the project's contribution guide and is submitted. Being merged is not required.
  - Check: the account and commit identity pass the privacy checkpoint in `AGENTS.md`.
  - Size: M. Depends on: a real problem found in Epic 9 or 10. Article: `first-upstream-fix`.
- **P7: Small open source MCP server.** A read-only tool lets an AI assistant query the published benchmark results.
  - Check: it targets a named MCP specification version and avoids deprecated features.
  - Check: it reads only the published data, with tests for bad input.
  - Check: a fresh install works from the README, and the repo has a license and a tagged release.
  - Size: M. Depends on: P2. Article: `small-mcp-server-for-benchmarks`.
