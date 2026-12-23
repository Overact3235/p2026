#!/usr/bin/env node
// Builds the private denylist from the private infrastructure repo (committed files only).
// Output goes to the private folder, never into this repo.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { contentHome } from './privacy-scan.mjs';

const PUBLIC_IP = /^(127\.|0\.|255\.|192\.168\.1\.|1\.1\.1\.1$|1\.0\.0\.1$|8\.8\.|9\.9\.9\.9$|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.|172\.1[67]\.0\.[01]$|10\.0\.0\.0$|172\.16\.0\.0$|192\.168\.0\.0$)/;
const PUBLIC_NAME = /^(p2026\.xyz|www\.p2026\.xyz)$|example/i;

export function buildDenylist(repo, ref) {
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const grep = (pattern) => {
    try {
      return git('grep', '-hoIE', pattern, ref, '--', '.', ':!skills', ':!*.lock', ':!*lock.yaml', ':!*lock.json').split('\n');
    } catch {
      return []; // git grep exits 1 when nothing matches
    }
  };
  const entries = new Set();
  const add = (values, keep = () => true) => values.map((v) => v.trim()).filter((v) => v && keep(v)).forEach((v) => entries.add(v));

  add(grep('([0-9]{1,3}\\.){3}[0-9]{1,3}'), (v) => !PUBLIC_IP.test(v) && v.split('.').every((n) => Number(n) < 256));
  add(grep('[a-z0-9-]+(\\.[a-z0-9-]+)*\\.(p2026\\.xyz|ts\\.net|lan)'), (v) => !PUBLIC_NAME.test(v));
  add(grep('[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)*\\.[a-z]{2,}'), (v) => !/example|noreply|@v?\d/.test(v));
  add(grep('[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'));
  add(git('log', '--format=%an%n%ae', ref).split('\n'), (v) => !/^Overact3235$|noreply|\[bot\]|^GitHub$|^Claude$|^Your Name$|^you@/i.test(v));

  // Host ports that differ from the container's own port are choices, so they identify the setup.
  for (const mapping of grep('[0-9]{4,5}:[0-9]{2,5}(/tcp|/udp)?["\']?$')) {
    const [host, container] = mapping.match(/\d+/g) ?? [];
    if (!host) continue;
    if (host !== container) entries.add(`re:(?:port\\s+|:)${host}\\b`);
  }
  return [...entries].sort();
}

export function writeDenylist(repo, ref) {
  const entries = buildDenylist(repo, ref);
  mkdirSync(contentHome, { recursive: true, mode: 0o700 });
  writeFileSync(join(contentHome, 'denylist.txt'), `${entries.join('\n')}\n`, { mode: 0o600 });
  return entries.length;
}
