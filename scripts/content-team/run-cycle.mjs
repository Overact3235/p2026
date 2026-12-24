#!/usr/bin/env node
// Runs one cycle of the content team. See notes/content-team.md.
//
//   node scripts/content-team/run-cycle.mjs [--force] [--briefs N]
//   node scripts/content-team/run-cycle.mjs --write <slug>     write from a brief you put in briefs/<slug>.md
//   node scripts/content-team/run-cycle.mjs --recheck <slug>   review a held draft again after editing it
//
// Each role is a separate `claude -p` process in its own temporary folder, holding only the files
// that role may see. No role has both private notes and web access. Agents have no shell, so this
// script does all git work: it commits passing drafts to local branches and never pushes.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeDenylist } from './build-denylist.mjs';
import { contentHome, loadDenylist, scanText } from './privacy-scan.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '../..');
const home = (...parts) => join(contentHome, ...parts);
const read = (file) => readFileSync(file, 'utf8');
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const flag = (name) => process.argv.includes(name);
const option = (name, fallback) => (flag(name) ? Number(process.argv[process.argv.indexOf(name) + 1]) : fallback);

const config = { maxBriefs: 2, maxOpenDrafts: 8, parallel: 2, stageMinutes: 25, stageBudgetUsd: 5, ...JSON.parse(read(home('config.json'))) };
const log = [];
const note = (line) => { log.push(line); console.log(line); };
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// The role files in .claude/agents are the single source for prompts and tool lists.
function loadRole(name) {
  const [, header, body] = read(join(repo, '.claude/agents', `${name}.md`)).match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  return { body, tools: header.match(/^tools: (.*)$/m)[1].split(',').map((tool) => tool.trim()) };
}

// Runs one role. `inputs` maps workspace paths to source paths or { text }.
// `outputs` are workspace paths that must exist afterwards. Returns the workspace path.
async function runRole(name, { task, inputs, outputs = [], isPrivate = false }) {
  const role = loadRole(name);
  const web = role.tools.filter((tool) => tool.startsWith('Web'));
  if (isPrivate && web.length) throw new Error(`${name} would have private files and web access`);

  const workspace = mkdtempSync(join(tmpdir(), `p2026-${name}-`));
  for (const [target, source] of Object.entries(inputs)) {
    const path = join(workspace, target);
    mkdirSync(dirname(path), { recursive: true });
    if (typeof source === 'string') cpSync(source, path, { recursive: true });
    else writeFileSync(path, source.text);
  }

  const args = ['-p', '--restricted', '--strict-mcp-config', '--no-session-persistence', '--permission-mode', 'acceptEdits',
    '--max-budget-usd', String(config.stageBudgetUsd), '--append-system-prompt', role.body, '--tools', role.tools.join(',')];
  if (web.length) args.push('--allowedTools', web.join(','));
  if (config.model) args.push('--model', config.model);

  await new Promise((resolve, reject) => {
    const child = spawn('claude', args, { cwd: workspace, stdio: ['pipe', 'pipe', 'pipe'], timeout: config.stageMinutes * 60_000 });
    let output = '';
    child.stdout.on('data', (data) => { output += data; });
    child.stderr.on('data', (data) => { output += data; });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${name} exited ${code}: ${output.slice(-300)}`))));
    child.stdin.end(`${task}\n\nWork only in the current folder. Paths above are relative to it.`);
  });
  const missing = outputs.filter((path) => !existsSync(join(workspace, path)));
  if (missing.length) throw new Error(`${name} did not write ${missing.join(', ')}`);
  return workspace;
}

function scan(label, text) {
  const findings = scanText(text, loadDenylist());
  if (findings.length) note(`- scan stopped ${label}: ${findings.map((f) => `line ${f.line} ${f.rule} "${f.match}"`).join('; ')}`);
  return findings;
}

function publishedPosts() {
  const dir = 'p2026/src/content/blog';
  return git(repo, 'ls-tree', '--name-only', 'origin/main', `${dir}/`).split('\n').filter((path) => /\.mdx?$/.test(path)).map((path) => {
    const text = git(repo, 'show', `origin/main:${path}`);
    const field = (name) => text.match(new RegExp(`^${name}: *"?(.*?)"?$`, 'm'))?.[1] ?? '';
    return { slug: basename(path).replace(/\.mdx?$/, ''), title: field('title'), description: field('description'), tags: field('tags'), draft: field('draft') === 'true', text };
  });
}

function draftBranches() {
  const names = git(repo, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/feature/blog-*').split('\n').filter(Boolean);
  return names.map((name) => name.replace('feature/blog-', ''));
}

function checkFrontmatter(text) {
  const header = text.match(/^---\n([\s\S]*?)\n---\n/)?.[1];
  if (!header) return 'no frontmatter';
  for (const name of ['title', 'description', 'pubDate']) if (!new RegExp(`^${name}: *\\S`, 'm').test(header)) return `missing ${name}`;
  return /^draft: true$/m.test(header) ? null : 'draft is not true';
}

function commitDraft(slug, text) {
  const branch = `feature/blog-${slug}`;
  const tree = mkdtempSync(join(tmpdir(), 'p2026-commit-'));
  git(repo, 'worktree', 'add', '-q', '--no-track', '-b', branch, tree, 'origin/main');
  try {
    const path = `p2026/src/content/blog/${slug}.md`;
    writeFileSync(join(tree, path), text);
    git(tree, 'add', path);
    git(tree, 'commit', '-q', '-m', `feat: draft post on ${slug.replaceAll('-', ' ')}`);
  } finally {
    git(repo, 'worktree', 'remove', '--force', tree);
  }
  return branch;
}

async function produceArticle(slug, context) {
  const live = context.posts.filter((post) => !post.draft);
  const postList = live.map((post) => `- /blog/${post.slug} | ${post.title} | ${post.description} | ${post.tags}`).join('\n');
  const today = new Date().toISOString().slice(0, 10);
  const brief = home('briefs', `${slug}.md`);
  const keep = (workspace, file, target) => { cpSync(join(workspace, file), target); rmSync(workspace, { recursive: true }); };

  keep(await runRole('journalist', {
    task: `Read brief.md. Today is ${today}. Research it and write the research pack to research.md.`,
    inputs: { 'brief.md': brief }, outputs: ['research.md'],
  }), 'research.md', home('research', `${slug}.md`));

  const voice = live.find((post) => post.slug === 'vps-cloud-init-bootstrap') ?? live.at(-1);
  const authorInputs = { 'brief.md': brief, 'research.md': home('research', `${slug}.md`), 'blog_prompt.md': join(repo, 'prompts/blog_prompt.md'), 'voice-sample.md': { text: voice.text } };
  const draft = home('drafts', `${slug}.md`);
  keep(await runRole('author', {
    task: `Read brief.md, research.md, blog_prompt.md and voice-sample.md (a published post, for tone and depth). Write the full article to draft.md with pubDate ${today} and draft: true. Add the topic value from the brief to the frontmatter if it gives one.`,
    inputs: authorInputs, outputs: ['draft.md'],
  }), 'draft.md', draft);

  keep(await runRole('seo-editor', {
    task: 'Edit draft.md in place. published.md lists the published posts you may link to. brief.md says what the article is for.',
    inputs: { 'draft.md': draft, 'brief.md': brief, 'published.md': { text: postList } }, outputs: ['draft.md'],
  }), 'draft.md', draft);

  await reviewAndCommit(slug, context, async (problems) => {
    keep(await runRole('author', {
      task: 'draft.md was held by review. Fix every point in review.json by removing or generalizing the text; do not explain what was removed. Edit draft.md in place.',
      inputs: { ...authorInputs, 'draft.md': draft, 'review.json': { text: JSON.stringify(problems, null, 2) } }, outputs: ['draft.md'],
    }), 'draft.md', draft);
  });
}

// Scans and reviews a draft, and commits it only if both pass. `fix` gets one chance to repair it.
async function reviewAndCommit(slug, { posts, exportDir }, fix) {
  const draft = home('drafts', `${slug}.md`);
  let problems = [];
  for (let round = 1; round <= (fix ? 2 : 1); round += 1) {
    if (round === 2) await fix(problems);
    const text = read(draft);
    const badHeader = checkFrontmatter(text);
    problems = scan(slug, text).map((f) => `line ${f.line}: remove "${f.match}"`);
    if (badHeader) problems.push(`frontmatter: ${badHeader}`);
    if (problems.length) continue;

    const workspace = await runRole('privacy-reviewer', {
      isPrivate: true,
      task: 'Review draft.md against guardrails.md, the private notes in export/ and the published posts in published/. direction.md is the owner\'s own statement, content-team.md is the public description of the agents that draft this site, and evidence.md records what was really done or tested. All three count as support for claims. Write verdict.json: {"verdict": "pass" or "fail", "summary": "one sentence", "findings": ["..."]}.',
      inputs: { 'draft.md': draft, 'guardrails.md': home('guardrails.md'), 'direction.md': home('direction.md'), 'evidence.md': home('evidence.md'), 'content-team.md': join(repo, 'notes/content-team.md'), export: exportDir,
        ...Object.fromEntries(posts.filter((post) => !post.draft).map((post) => [`published/${post.slug}.md`, { text: post.text }])) },
      outputs: ['verdict.json'],
    });
    cpSync(join(workspace, 'verdict.json'), home('reviews', `${slug}.json`));
    rmSync(workspace, { recursive: true });
    const verdict = JSON.parse(read(home('reviews', `${slug}.json`)));
    if (verdict.verdict === 'pass') {
      note(`- **${slug}**: passed in round ${round}, committed to local branch \`${commitDraft(slug, text)}\`. ${verdict.summary}`);
      return;
    }
    problems = verdict.findings?.length ? verdict.findings : [verdict.summary ?? 'failed without a reason'];
  }
  note(`- **${slug}**: held, not committed. ${problems.join(' | ')}`);
}

// A clean export of selected committed files, so untracked files such as .env can never be read.
function exportPrivateDocs() {
  const dir = mkdtempSync(join(tmpdir(), 'p2026-export-'));
  const archive = execFileSync('git', ['-C', config.privateRepo, 'archive', config.privateRef, '--', ...config.exportPaths], { maxBuffer: 1 << 29 });
  execFileSync('tar', ['-x', '-C', dir], { input: archive });
  return dir;
}

async function main() {
  const state = JSON.parse(read(home('state.json')));
  git(config.privateRepo, 'fetch', '-q', 'origin');
  git(repo, 'fetch', '-q', 'origin');
  const sha = git(config.privateRepo, 'rev-parse', config.privateRef);
  note(`# Content cycle, ${new Date().toISOString()}\n`);
  const mode = ['--recheck', '--write'].find(flag);
  if (mode) {
    const slug = process.argv[process.argv.indexOf(mode) + 1] ?? '';
    const source = home(mode === '--write' ? 'briefs' : 'drafts', `${slug}.md`);
    if (!SLUG.test(slug) || !existsSync(source)) throw new Error(`${source} does not exist`);
    if (draftBranches().includes(slug)) throw new Error(`feature/blog-${slug} already exists`);
    writeDenylist(config.privateRepo, config.privateRef);
    const dir = exportPrivateDocs();
    try {
      const context = { posts: publishedPosts(), exportDir: dir };
      if (mode === '--recheck') return await reviewAndCommit(slug, context);
      if (scan(`brief ${slug}`, read(source)).length) return;
      return await produceArticle(slug, context);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  if (state.lastSha === sha && !flag('--force')) return note('No changes in the private repo since the last run. Use --force to run anyway.');

  const branches = draftBranches();
  const room = Math.max(0, config.maxOpenDrafts - branches.length);
  const wanted = Math.min(option('--briefs', config.maxBriefs), room);
  if (!wanted) note(`${branches.length} draft branches are waiting for review, so this run only updates the roadmap.`);
  note(`Denylist: ${writeDenylist(config.privateRepo, config.privateRef)} entries.`);

  const exportDir = exportPrivateDocs();
  try {
    const range = state.lastSha ? [`${state.lastSha}..${sha}`] : ['-40', sha];
    const changes = git(config.privateRepo, 'log', '--stat=120', '--no-merges', ...range).slice(0, 60_000);
    const posts = publishedPosts();
    const taken = [...new Set([...posts.map((post) => post.slug), ...branches, ...readdirSync(home('briefs')).map((file) => file.replace(/\.md$/, ''))])];

    const radar = existsSync(home('radar.md')) ? home('radar.md') : { text: 'No radar yet.' };
    const workspace = await runRole('architect', {
      isPrivate: true,
      task: `Read guardrails.md, direction.md and evidence.md (what was really done or tested) first. export/ holds the private notes, changes.md what changed recently, roadmap.md your internal roadmap, and radar.md the journalist's last technology scan.
1. Update roadmap.md. Sections: Now, Next, Later, Technologies to explore, Not doing, Site and content. Keep it under 200 lines.
2. Write ${wanted} briefs to briefs/<slug>.md (lowercase words joined by hyphens)${wanted ? '' : ' - that is, none'}. Each has: angle, reader and their question, facts marked done, planned or general, what a working example should show, and an optional project value (only "remote-server", "home-lab" or "p2026"), and a topic value ("home-lab", "servers", "ai" or "web"). Topics already covered or waiting: ${taken.join(', ')}.
3. Write planned.md: 5 to 8 technologies the public "planned" page could list. For each: name, one sentence on why it is interesting, and a status of exploring, planned, trying or adopted. Public wording.
4. Write questions.md: up to 5 general technology questions for the journalist to scan the news for. Public wording.`,
      inputs: { 'guardrails.md': home('guardrails.md'), 'direction.md': home('direction.md'), 'evidence.md': home('evidence.md'), 'roadmap.md': home('roadmap.md'), 'radar.md': radar, 'changes.md': { text: changes }, export: exportDir },
      outputs: ['roadmap.md', 'planned.md', 'questions.md'],
    });
    cpSync(join(workspace, 'roadmap.md'), home('roadmap.md'));
    note('Internal roadmap updated.');

    // Everything below leaves the private side, so it is scanned before a web-connected role sees it.
    const briefDir = join(workspace, 'briefs');
    const briefs = existsSync(briefDir) ? readdirSync(briefDir).filter((file) => file.endsWith('.md')).slice(0, wanted) : [];
    const slugs = [];
    for (const file of briefs) {
      const slug = file.replace(/\.md$/, '');
      if (!SLUG.test(slug) || taken.includes(slug)) note(`- skipped brief with unusable name: ${file}`);
      else if (!scan(`brief ${slug}`, read(join(briefDir, file))).length) {
        cpSync(join(briefDir, file), home('briefs', file));
        slugs.push(slug);
      }
    }
    if (!scan('planned.md', read(join(workspace, 'planned.md'))).length) cpSync(join(workspace, 'planned.md'), home('planned.md'));
    const questions = read(join(workspace, 'questions.md'));
    rmSync(workspace, { recursive: true });

    note(`Briefs: ${slugs.join(', ') || 'none'}\n\n## Results\n`);
    const jobs = slugs.map((slug) => () => produceArticle(slug, { posts, exportDir }).catch((error) => note(`- **${slug}**: failed. ${error.message}`)));
    if (!scan('questions.md', questions).length) {
      jobs.push(async () => {
        try {
          const scout = await runRole('journalist', { task: 'Read questions.md. Research each question and write radar.md: what is new and mature enough to try on small home hardware, with sources and dates. Keep it under 150 lines.', inputs: { 'questions.md': { text: questions } }, outputs: ['radar.md'] });
          cpSync(join(scout, 'radar.md'), home('radar.md'));
          rmSync(scout, { recursive: true });
          note('- Technology radar updated.');
        } catch (error) {
          note(`- radar failed. ${error.message}`);
        }
      });
    }
    await Promise.all(Array.from({ length: config.parallel }, async () => { while (jobs.length) await jobs.shift()(); }));
    writeFileSync(home('state.json'), `${JSON.stringify({ lastSha: sha, lastRun: new Date().toISOString() }, null, 2)}\n`);
  } finally {
    rmSync(exportDir, { recursive: true, force: true });
  }
}

process.umask(0o077);
const lock = home('lock');
try {
  mkdirSync(lock);
} catch {
  console.error(`Another cycle is running, or one crashed. If none is running, delete ${lock}`);
  process.exit(1);
}
try {
  await main();
} catch (error) {
  note(`Run stopped: ${error.message}`);
  process.exitCode = 1;
} finally {
  writeFileSync(home('last-run.md'), `${log.join('\n')}\n`);
  rmSync(lock, { recursive: true });
}
