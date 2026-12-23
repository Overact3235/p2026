# AGENTS.md - P2026 Project Context

Use this file as the quick operating context for the repo. For deeper planning, check `roadmap.md`, `tasks.md`, and `backlog/`.
For a generated repo tree snapshot, check `notes/repo-structure.md`.

## Project

P2026 is a personal tech hub and build log for 2026 at **p2026.xyz**.

Goals:

- document projects, launches, and experiments as they happen
- build in public without exposing unnecessary infrastructure detail
- learn web development hands-on with a fast, readable, low-dependency site

Working with the author:

- the author is learning web development, so explain changes rather than just making them

## Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Astro 7 | Zero JS by default, component model, content collections |
| Content | Markdown / MDX | Simple, portable, no CMS |
| Styling | Custom CSS | Global styles plus page-scoped Astro styles where it improves readability |
| Fonts | Local bundled fonts via `@fontsource` | No external requests, privacy, fast static delivery |
| Production hosting | GitHub Pages | Free, fast, simple |
| Preview hosting | Netlify | Branch deploys and preview URLs |
| CI/CD | GitHub Actions plus Netlify builds | GitHub Pages deploys on `main`; Netlify handles preview deploys; semantic-release cuts releases |
| Domain | p2026.xyz (Spaceship) | Apex domain, DNS via Spaceship |

## Key paths

- `p2026/src/content/blog/` for blog posts
- `p2026/src/content/projects/` for project entries
- `p2026/src/content.config.ts` for content collections (glob loaders and schemas)
- `p2026/src/pages/` for routes including `blog`, `projects`, `timeline`, `resources`, and `about`
- `p2026/src/styles/global.css` for global styling
- `prompts/blog_prompt.md` for blog drafting
- `notes/repo-structure.md` for the generated repo tree snapshot
- `roadmap.md`, `tasks.md`, and `backlog/` for planning

## Content model

Blog posts:

- required fields: `title`, `description`, `pubDate`
- common fields: `tags`, `project`, `draft`
- `description` should stay to one sentence and roughly 15 words max
- `project` links a post to a project slug when relevant

Projects:

- required fields: `name`, `description`, `date`, `status`
- common fields: `draft`, `featured`, `link`, `repo`, `stack`
- `status` is `shipped`, `building`, or `archived`

Publishing notes:

- projects are the primary publishing anchor
- blog posts can link back to projects by slug
- `/timeline` is generated from project dates plus blog post dates
- prefer draft-first workflows and human review over direct auto-publishing

## Design and content tone

- aesthetic: terminal-editorial dark with amber accent
- dark mode is the default; light mode follows `prefers-color-scheme`
- fonts: JetBrains Mono for headings and UI, Lora for body copy
- fonts are Latin subset only and load locally through `p2026/src/styles/fonts.css`, never from Google Fonts
- keep the site lightweight and avoid unnecessary dependencies or heavy third-party scripts
- content should sound like a person, not a content generator
- when making writing-related changes, favor clarity over polish-for-polish's-sake

## Current state

- local font migration is complete and should be preserved
- the site already has project pages, blog pages, RSS, and generated timeline support
- `astro.config.mjs` has no `base` set because the site runs at the apex domain
- if the site ever returns to `github.io`, re-evaluate whether `base: '/p2026'` should be restored

## Deployment

- pushing to `main` triggers the Pages deploy workflow
- build command: `pnpm run build` from `./p2026`
- output directory: `./p2026/dist`
- Node version: 24
- Netlify is preview infrastructure, not the public production host

## Git workflow

- use `feature/` for new work and `fix/` for bug fixes
- keep branches short-lived and descriptive
- `main` is both the integration and production branch for now
- `preview` is the disposable Netlify branch when a stable preview URL is useful
- prefer small, feature-scoped commits because PRs are squash-merged
- tool-specific branch prefixes are not part of the repo convention
- PR descriptions start from `.github/pull_request_template.md`. `.github/workflows/pr-notes.yml` rewrites only the section between the `pr-summary` markers, built from the PR's commit subjects, so write clear conventional commit subjects. Anything outside the markers is kept, and release notes are built from the same summary
- no AI attribution: never add `Co-Authored-By:` trailers naming an AI tool (Claude, Codex, etc.) or "Generated with ..." lines to commit messages or PR descriptions, whichever agent you are. Commits are authored by the repo owner. `.claude/settings.json` enforces this for Claude Code (`attribution` set to empty). For Codex and other tools, this rule is what covers it

## Privacy and decision guardrails

- the site is intentionally anonymous
- do not suggest linking personal social profiles, real names, or easy bridges to a professional identity
- if professional linkage is being considered, treat that as a privacy checkpoint before adding more cross-links or public repo references
- if the repo ever becomes private for privacy separation, prefer a static production setup that does not depend on a public GitHub Pages workflow

## Content team

- a team of agents drafts articles from the private infrastructure repo. Roles are in `.claude/agents/`, the runner is `scripts/content-team/run-cycle.mjs`, and `notes/content-team.md` explains it
- it writes `draft: true` articles to local `feature/blog-*` branches. Never push one, open a PR for it or publish it unless the owner names it
- a pushed branch is public. Run `node scripts/content-team/privacy-scan.mjs <files>` on content before pushing
- the internal roadmap, guardrails and denylist live outside the repo. Never copy from them into a file, commit or PR here

## Related tools

- `n8n` is the future automation layer for content pipelines and workflow automation
- Lighthouse CI is available through `lighthouse.yml` for manual live-site audits
