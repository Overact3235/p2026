# Parked Epics

## CMS and Authoring

- Explore file-first authoring improvements before committing to a browser CMS.
- If a CMS is added, keep it Git-backed and avoid adding a separate content database.

## Preview and Staging Infrastructure

- Decide whether a disposable `preview` branch is enough or whether a true `develop` branch is eventually needed.
- Keep preview infrastructure useful for review and validation without creating release confusion.

## Information Architecture

- Revisit the long-term role of `/timeline`, project detail pages, and durable permalinks.
- Keep the site easy to navigate without adding a lot of sections too early.

## Cloud and Certifications

Learn one cloud by building small public projects, and use exam objectives as a study map. Nothing here has started, and no certification is claimed. This moves to `tasks.md` once a cloud, a spending limit, and a separate project account are chosen. AWS is the worked example below, not a final choice. Sources and ranking are in `notes/research/2026-12-learning-plan.md`.

- **C1: Account guardrails and budget alert.** A new cloud account has a spending warning before it has anything else.
  - Check: Terraform creates the budget and its alerts.
  - Check: a test with a very low threshold delivers an alert.
  - Check: the notes say that an alert is delayed and does not stop spending.
  - Size: S. Depends on: the choices above. Article: `cloud-budget-alert-first`.
- **C2: Static site with Terraform.** A small demo site runs on the cloud, and every resource is in code.
  - Check: a second `terraform plan` shows no changes.
  - Check: the site works over HTTPS, and its storage is not directly public.
  - Check: state is stored remotely with locking and is never committed.
  - Size: M. Depends on: C1. Article: `static-site-with-terraform`.
- **C3: Deploy without stored keys.** GitHub Actions gets short-lived cloud access through OIDC.
  - Check: a deploy succeeds with no cloud access key in GitHub.
  - Check: a run from a branch that is not allowed is denied.
  - Check: planning and applying use separate roles with only the permissions they need.
  - Size: S. Depends on: C2. Article: `github-actions-oidc-no-stored-keys`.
- **C4: Teardown drill.** The whole project can be deleted and rebuilt on demand.
  - Check: after `terraform destroy`, a search by project tag finds nothing unexpected.
  - Check: a rebuild from the repo works, with the time recorded.
  - Check: billing is checked again a few days later, once delayed charges have shown up.
  - Size: S. Depends on: C2. Article: `cloud-teardown-drill`.
- **C5: Small API.** A small public API adds permissions, logs, limits, and tests to the same setup.
  - Check: it deploys through the C3 workflow after its tests pass.
  - Check: request limits are set and shown working.
  - Check: logs and one alert can explain a failure caused on purpose.
  - Size: L. Depends on: C3. Article: `small-cloud-api-with-limits`.
- **C6: Study map.** Each exam objective points to public work that practises it, or is marked as a gap.
  - Check: objectives come from the current official exam guide, with the date checked.
  - Check: every row links to an artifact or says "not yet".
  - Check: no badge, certificate number, or name is published.
  - Size: S. Depends on: nothing. Article: `exam-objectives-to-projects`, a follow-up to `cloud-certifications-plan`.
