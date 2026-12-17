import assert from 'node:assert/strict';
import { parse } from 'yaml';

export function checkProduct(docs) {
  const visible = file => docs.get(file).replace(/<!--[\s\S]*?-->/g, '');
  const prd = visible('docs/prd.md').replace(/^\x60{3}[\s\S]*?^\x60{3}/gm, '');
  const ids = new Set();
  for (const row of prd.split('\n')) {
    const [, id, requirement, evidence] = row.split('|').map(cell => cell.trim());
    if (!/^[A-Z]+-\d+$/.test(id)) continue;
    assert(!ids.has(id), 'Duplicate requirement ' + id);
    assert(requirement && /\[[^\]]+\]\([^)]+\)/.test(evidence ?? ''),
      id + ' needs a requirement and linked evidence');
    ids.add(id);
  }
  for (const prefix of ['PAY', 'PRX', 'SYS']) {
    for (const suffix of ['01', '02', '03', '04']) {
      const id = prefix + '-' + suffix;
      assert(ids.has(id), 'Missing requirement ' + id);
    }
  }

  const graph = visible('docs/README.md').match(/^\x60{3}mermaid\n([\s\S]*?)^\x60{3}/m)?.[1];
  const lines = graph?.split('\n').map(line => line.trim());
  for (const step of ['Received -->|No| Retry', 'Retry["Retry with the same key and values"]',
                      'Retry --> Recover', 'Recover["Return the saved order ID"]']) {
    assert(lines?.includes(step), 'Missing retry step: ' + step);
  }

  const trials = visible('docs/acceptance.md');
  assert.match(trials, /Drop the first create before it reaches the server/);
  assert.match(trials, /Pause the first create before its insert/);
  assert.match(trials, /^## Keyboard and status feedback$/m);
  assert.match(trials, /Run \[SYS-04\].*both the merchant and review/);
}

export function checkReview(owners, ruleset, workflow) {
  const entries = owners.split(/\r?\n/).map(line => line.trim())
    .filter(line => line && !line.startsWith('#'));
  assert.equal(entries.length, 1, 'Use one shared CODEOWNERS rule');
  const [pattern, ...accounts] = entries[0].toLowerCase().split(/\s+/);
  assert.equal(pattern, '*', 'Cover every path in CODEOWNERS');
  assert(accounts.length === 6 && new Set(accounts).size === 6 &&
    accounts.every(name => /^@[a-z0-9]+(-[a-z0-9]+)*$/.test(name)),
    'Expected six distinct GitHub users in CODEOWNERS');

  const policy = JSON.parse(ruleset);
  assert.equal(policy.target, 'branch');
  assert.equal(policy.enforcement, 'active');
  assert.deepEqual(policy.conditions.ref_name, { include: ['refs/heads/main'], exclude: [] });
  assert.deepEqual(policy.bypass_actors, []);
  const rules = new Map(policy.rules.map(rule => [rule.type, rule.parameters]));
  assert(rules.has('deletion') && rules.has('non_fast_forward'), 'Protect main from deletion and force pushes');
  const review = rules.get('pull_request');
  assert.equal(review?.required_approving_review_count, 1, 'Require one approval');
  for (const key of ['require_code_owner_review', 'dismiss_stale_reviews_on_push',
                     'require_last_push_approval', 'required_review_thread_resolution']) {
    assert.equal(review[key], true, 'Enable ' + key);
  }
  assert.deepEqual(review.allowed_merge_methods, ['squash']);

  const checks = rules.get('required_status_checks');
  assert.equal(checks?.strict_required_status_checks_policy, true, 'Require an up-to-date branch');
  const ci = parse(workflow);
  for (const event of ['pull_request', 'push']) {
    assert(ci.on?.[event]?.branches?.includes('main'), 'Missing main trigger for ' + event);
  }
  const jobs = Object.entries(ci.jobs).map(([id, job]) => job.name ?? id);
  assert(checks.required_status_checks.some(check =>
    check.context === 'skeleton' && check.integration_id === 15368),
    'Require skeleton from GitHub Actions');
  for (const { context } of checks.required_status_checks) {
    assert.equal(jobs.filter(job => job === context).length, 1, 'Expected one CI job named ' + context);
  }
}
