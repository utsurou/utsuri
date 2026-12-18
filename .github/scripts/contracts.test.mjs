import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkProduct, checkReview } from './contracts.mjs';

const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const docs = new Map(['docs/prd.md', 'docs/README.md', 'docs/acceptance.md']
  .map(file => [file, read(file)]));
const owners = read('.github/CODEOWNERS');
const policy = read('.github/rulesets/main.json');
const workflow = read('.github/workflows/ci.yml');

test('current requirements and review settings agree', () => {
  checkProduct(docs);
  checkReview(owners, policy, workflow);
});

for (const [name, file, before, after, error] of [
  ['empty PRD', 'docs/prd.md', docs.get('docs/prd.md'), '', /Missing requirement/],
  ['duplicate ID', 'docs/prd.md', 'PAY-02', 'PAY-01', /Duplicate requirement/],
  ['new key on retry', 'docs/README.md', 'Retry with the same key and values', 'Retry with a new key', /retry step/],
  ['missing keyboard trial', 'docs/acceptance.md', '## Keyboard and status feedback', '', /Keyboard/],
  ['missing dropped request', 'docs/acceptance.md', 'Drop the first create', '', /Drop the first create/]
]) {
  test('rejects ' + name, () => {
    const changed = new Map(docs);
    changed.set(file, docs.get(file).replace(before, after));
    assert.throws(() => checkProduct(changed), error);
  });
}

test('requires the Utsuri team as the only owner for every path', () => {
  for (const change of ['', '* @other/utsuri', '* @utsurou/engineering',
                        '* @utsurou/utsuri @someone', 'docs/ @utsurou/utsuri',
                        owners + '\n*.md @someone']) {
    assert.throws(() => checkReview(change, policy, workflow), /CODEOWNERS/);
  }
});

for (const [field, value] of [
  ['required_approving_review_count', 0],
  ['require_code_owner_review', false],
  ['dismiss_stale_reviews_on_push', false],
  ['require_last_push_approval', false]
]) {
  test('rejects a weakened ' + field, () => {
    const changed = JSON.parse(policy);
    changed.rules.find(rule => rule.type === 'pull_request').parameters[field] = value;
    assert.throws(() => checkReview(owners, JSON.stringify(changed), workflow), /Require|Enable/);
  });
}

test('rejects a mismatch in either the required check or the CI job', () => {
  assert.throws(() => checkReview(owners, policy.replace('"skeleton"', '"other"'), workflow), /Require skeleton/);
  assert.throws(() => checkReview(owners, policy, workflow.replace('skeleton:', 'other:')), /CI job/);
});

test('requires CI on branch pushes before a PR is opened', () => {
  assert.throws(() => checkReview(owners, policy,
    workflow.replace(/  push:\n(?:    branches: \[main\]\n)?/,
      '  push:\n    branches: [main]\n')), /branch push/);
});
