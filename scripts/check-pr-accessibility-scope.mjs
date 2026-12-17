import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

const base = process.argv[2] ?? '';
const docsOnly = (file) => file === 'README.md' || (file.startsWith('docs/') && file.endsWith('.md'));

let browser = true;
let reason = 'PR diff unavailable; running the smoke checks.';
if (/^[0-9a-f]{40}$/.test(base)) {
  try {
    // Treat renames as delete+add so a move out of a site path cannot look docs-only.
    const paths = execFileSync('git', ['diff', '--no-renames', '--name-only', '-z', `${base}...HEAD`, '--'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).split('\0').filter(Boolean);
    browser = paths.some((file) => !docsOnly(file));
    reason = browser
      ? 'PR includes paths that may affect the site or the checks.'
      : paths.length
        ? 'SKIPPED browser checks: the PR changes repository documentation only.'
        : 'SKIPPED browser checks: the PR has no changed files.';
  } catch {
    // A missing base or incomplete history must not silently skip testing.
  }
}

console.log(reason);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `browser=${browser}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${reason}\n`);
