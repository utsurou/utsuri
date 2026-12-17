import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path/posix';
import assert from 'node:assert/strict';
import { checkProduct, checkReview } from './contracts.mjs';

const files = new Set(execFileSync('git', [
  'ls-files', '--cached', '--others', '--exclude-standard', '-z'
], { encoding: 'utf8' }).split('\0').filter(Boolean));

for (const file of ['README.md', 'docs/README.md', 'docs/prd.md', 'docs/getting-started.md',
                    'docs/acceptance.md', 'CONTRIBUTING.md', '.github/CODEOWNERS',
                    '.github/rulesets/main.json', '.github/workflows/ci.yml']) {
  assert(files.has(file), 'Missing ' + file);
}

const docs = new Map();
const local = /(^|\/)(\.idea|\.cursor|\.serena|\.vscode|\.team|AGENTS\.md|CLAUDE\.md|\.env(?!\.example$)(\..*)?|[^/]+\.(key|pem|p12|jks))($|\/)/i;
for (const file of files) {
  assert(!local.test(file), 'Local configuration or key in ' + file);
  const text = readFileSync(file, 'utf8');
  if (file === '.env.example') {
    assert(/^POSTGRES_PASSWORD=$/m.test(text) && !/^POSTGRES_PASSWORD=.+/m.test(text),
      'Leave POSTGRES_PASSWORD empty in the example');
  }
  assert(!/-----BEGIN (?:\w+ )?PRIVATE KEY-----|github_pat_[\w]{30,}|gh[pousr]_\w{30,}/.test(text),
    'Possible credential in ' + file);
  if (file.endsWith('.md')) docs.set(file, text.replaceAll('\r\n', '\n'));
}

for (const [file, text] of docs) {
  const prose = text.replace(/^\x60{3}(\w*)\n([\s\S]*?)^\x60{3}/gm, (_, type, body) => {
    if (type === 'json') JSON.parse(body);
    if (type === 'http') {
      assert(body.includes('\n\n'), file + ' lacks an HTTP body');
      JSON.parse(body.slice(body.indexOf('\n\n')));
    }
    return '';
  });
  assert(!/^\x60{3}/m.test(prose), 'Unclosed example in ' + file);
  for (const [, link] of prose.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^https?:\/\//.test(link)) continue;
    const [path, anchor] = decodeURIComponent(link).split('#');
    const target = path ? join(dirname(file), path) : file;
    assert(files.has(target), file + ' links to missing ' + target);
    if (anchor) {
      const headings = [...docs.get(target).matchAll(/^#+ (.+)$/gm)];
      assert(headings.some(([, title]) =>
        title.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-') === anchor
      ), file + ' links to missing ' + link);
    }
  }
}
checkProduct(docs);
checkReview(...['.github/CODEOWNERS', '.github/rulesets/main.json', '.github/workflows/ci.yml']
  .map(file => readFileSync(file, 'utf8')));
console.log('Checked public files, documentation, ownership and the proposed main ruleset.');
