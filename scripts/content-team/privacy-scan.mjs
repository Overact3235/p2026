#!/usr/bin/env node
// Checks text files for infrastructure identifiers before they enter this public repo.
//
//   node scripts/content-team/privacy-scan.mjs [--generic-only] <file...>
//
// Two layers: generic patterns (below, safe to publish) and a private denylist of real
// identifiers that lives outside the repo. Without the denylist the scan fails, unless
// --generic-only is given (CI has no denylist). Exit codes: 0 clean, 1 findings, 2 cannot scan.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const contentHome = process.env.P2026_CONTENT_HOME ?? join(homedir(), '.local/share/p2026-content');

// Documentation ranges, loopback, public resolvers and the one LAN range used as a placeholder.
const SAFE_IP = /^(127\.|0\.0\.0\.0$|10\.0\.0\.0$|172\.16\.0\.0$|192\.168\.0\.0$|255\.|192\.168\.1\.|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.|1\.1\.1\.1$|1\.0\.0\.1$|8\.8\.8\.8$|8\.8\.4\.4$|9\.9\.9\.9$)/;
// Already published on purpose.
const PUBLISHED = new Set(['www.p2026.xyz', 'mc.p2026.xyz', 'contact@p2026.xyz']);
const SAFE_EMAIL = /@(example\.(com|org|net)|users\.noreply\.github\.com)$/i;

const PATTERNS = [
  ['ip-address', /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.]*\d)/g, (m) => !SAFE_IP.test(m)],
  ['tailnet-name', /\b[\w-]+(?:\.[\w-]+)*\.ts\.net\b/gi, (m) => !/^(your-|example)/i.test(m)],
  ['site-subdomain', /\b(?:[\w-]+\.)+p2026\.xyz\b/gi, (m) => !PUBLISHED.has(m.toLowerCase())],
  ['email', /\b[\w.%+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/gi, (m) => !SAFE_EMAIL.test(m) && !PUBLISHED.has(m.toLowerCase())],
  ['mac-address', /\b(?:[0-9a-f]{2}:){5}[0-9a-f]{2}\b/gi],
  ['uuid', /\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi, (m) => !/^0{8}-/.test(m)],
  ['private-key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ['token', /\b(?:gh[pousr]_\w{20,}|github_pat_\w{20,}|tskey-[\w-]{10,}|sk-[\w-]{20,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|xox[abp]-[\w-]{10,}|eyJ[\w-]{15,}\.[\w-]{15,}\.[\w-]+)/g],
];

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// One entry per line. `re:` marks a regular expression; `#` starts a comment line.
export function loadDenylist(home = contentHome) {
  const files = ['denylist.txt', 'denylist-extra.txt'].map((name) => join(home, name));
  const missing = files.filter((file) => !existsSync(file));
  if (missing.length) throw new Error(`private denylist missing: ${missing.join(', ')}`);
  const lines = files.flatMap((file) => readFileSync(file, 'utf8').split('\n'));
  const entries = lines.map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
  if (entries.length < 20) throw new Error('private denylist looks empty; rebuild it');
  return entries.map((entry) =>
    entry.startsWith('re:') ? new RegExp(entry.slice(3), 'gi') : new RegExp(`(?<![\\w])${escape(entry)}(?![\\w])`, 'gi'),
  );
}

export function scanText(text, denylist = []) {
  const findings = [];
  text.split('\n').forEach((line, index) => {
    for (const [rule, pattern, isReal = () => true] of PATTERNS) {
      for (const [match] of line.matchAll(pattern)) {
        if (isReal(match)) findings.push({ line: index + 1, rule, match });
      }
    }
    for (const pattern of denylist) {
      for (const [match] of line.matchAll(pattern)) {
        if (!PUBLISHED.has(match.toLowerCase())) findings.push({ line: index + 1, rule: 'denylist', match });
      }
    }
  });
  return findings;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const genericOnly = args.includes('--generic-only');
  const files = args.filter((arg) => !arg.startsWith('--'));
  try {
    const denylist = genericOnly ? [] : loadDenylist();
    let count = 0;
    for (const file of files) {
      for (const { line, rule, match } of scanText(readFileSync(file, 'utf8'), denylist)) {
        count += 1;
        // CI logs are public, so never print the match there.
        console.error(`${file}:${line} ${rule}${process.env.CI ? '' : `: ${match}`}`);
      }
    }
    console.log(`${files.length} file(s) scanned, ${count} finding(s)${genericOnly ? ' (generic patterns only)' : ''}`);
    process.exitCode = count ? 1 : 0;
  } catch (error) {
    console.error(`privacy scan could not run: ${error.message}`);
    process.exitCode = 2;
  }
}
