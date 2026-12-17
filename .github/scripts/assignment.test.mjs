import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'yaml';
import { route } from './assignment.mjs';

const user = login => ({ login, type: 'User', permissions: { push: true } });
const [a, b, c] = ['alice', 'bob', 'carol'].map(user);
const bot = { login: 'github-actions[bot]', type: 'Bot' };
const issue = { number: 7, state: 'open', labels: [], assignees: [] };
const opened = { action: 'opened', issue, sender: a };
const added = (person, id, event = 'assigned') =>
  ({ event, id, assignee: person, requested_reviewer: person });

test('assignment jobs use trusted code and separate write permissions', () => {
  const workflow = parse(readFileSync('.github/workflows/assignment.yml', 'utf8'));
  assert.deepEqual(workflow.on.issues.types, ['opened', 'assigned']);
  assert.deepEqual(workflow.on.pull_request_target, { branches: ['main'], types: ['review_requested'] });
  assert.deepEqual(workflow.permissions, {});
  const { assign, review } = workflow.jobs;
  assert.deepEqual(assign.permissions, { contents: 'read', issues: 'write' });
  assert.deepEqual(review.permissions, { contents: 'read', 'pull-requests': 'write' });
  for (const job of [assign, review]) {
    assert.equal(job.concurrency.queue, 'max');
    assert.equal(job.steps.length, 2);
    const [checkout, run] = job.steps;
    assert.match(checkout.uses, /^actions\/checkout@[0-9a-f]{40}$/);
    assert.equal(checkout.with.ref, '${{ github.sha }}');
    assert.equal(checkout.with['persist-credentials'], false);
    assert.equal(run.run, 'node .github/scripts/assignment.mjs');
  }
});

function fixture(item = issue, events = [], history = []) {
  const writes = [];
  const api = async (path, method, data) => {
    if (method) {
      writes.push([path, method, data]);
      if (method === 'POST') return { assignees: data.assignees.map(user) };
      return;
    }
    const [resource, query] = path.split('?');
    const page = Number(new URLSearchParams(query).get('page') || 1);
    const rows = {
      'issues/7': item, 'pulls/7': item, 'issues/7/events': events,
      'issues/events': history, collaborators: [a, b, c, { ...user('read'), permissions: { push: false } }]
    }[resource];
    assert.ok(rows, path);
    return Array.isArray(rows) ? rows.slice((page - 1) * 100, page * 100) : rows;
  };
  return { writes, api };
}

test('new issues without labels rotate across eligible writers and wrap, even after a manual change', async () => {
  const history = [];
  for (const person of [a, b, c, a]) {
    const { api, writes } = fixture(issue, [], history);
    await route(opened, 'alice,read,bob,pending,carol', api);
    assert.deepEqual(writes, [['issues/7/assignees', 'POST', { assignees: [person.login] }]]);
    history.unshift({ ...added(person, history.length + 1), actor: bot, issue: { number: 5 } });
    history.unshift({ ...added(a, history.length + 1), actor: b, issue: { number: 5 } });
    history.unshift(...Array(100).fill({ event: 'commented' }));
  }
});

test('a delayed opened event respects current state and manual decisions', async () => {
  for (const [item, events] of [
    [{ ...issue, state: 'closed' }, []], [{ ...issue, pull_request: {} }, []],
    [{ ...issue, assignees: [c] }, []],
    [issue, [{ event: 'unassigned', id: 2 }]]
  ]) {
    const { api, writes } = fixture(item, events);
    await route(opened, 'alice,bob', api);
    assert.deepEqual(writes, []);
  }
});

test('a manual assignment during the additive POST wins the race', async () => {
  const { api, writes } = fixture();
  await route(opened, 'alice,bob', async (...args) => {
    const response = await api(...args);
    if (args[1] === 'POST') response.assignees.push(b);
    return response;
  });
  assert.deepEqual(writes, [
    ['issues/7/assignees', 'POST', { assignees: ['alice'] }],
    ['issues/7/assignees', 'DELETE', { assignees: ['alice'] }]
  ]);
});

test('no eligible writer fails visibly without assigning an outsider', async () => {
  const { api, writes } = fixture();
  await assert.rejects(route(opened, 'read,pending', api), /No eligible writers/);
  assert.deepEqual(writes, []);
});

test('labels, reopened issues and repeated deliveries do not consume another turn', async () => {
  for (const [event, item] of [
    [{ ...opened, action: 'labeled', label: { name: 'ready' } }, issue],
    [{ ...opened, action: 'reopened' }, issue],
    [opened, { ...issue, assignees: [a] }]
  ]) {
    const { api, writes } = fixture(item);
    await route(event, 'alice,bob', api);
    assert.deepEqual(writes, []);
  }
});

test('a manual issue assignment keeps the newest person and ignores stale deliveries', async () => {
  const item = { ...issue, assignees: [a, b] };
  const { api, writes } = fixture(item, [added(a, 1), added(b, 2)]);
  const event = { action: 'assigned', issue: item, sender: c };
  await route({ ...event, assignee: a }, '', api);
  assert.deepEqual(writes, []);
  await route({ ...event, assignee: b }, '', api);
  assert.deepEqual(writes, [['issues/7/assignees', 'DELETE', { assignees: ['alice'] }]]);
});

test('withdrawing the replacement while history loads leaves the original assignee', async () => {
  const item = { ...issue, assignees: [a, b] };
  const { api, writes } = fixture(item, [added(a, 1), added(b, 2)]);
  let reads = 0;
  await route({ action: 'assigned', issue: item, assignee: b, sender: c }, '', async (...args) => {
    if (args[0] === 'issues/7' && ++reads > 1) return { ...issue, assignees: [a] };
    return api(...args);
  });
  assert.deepEqual(writes, []);
});

test('a manual PR request replaces only earlier people and preserves team and bot reviews', async () => {
  const pull = { number: 7, state: 'open', user: c, requested_reviewers: [a, b, bot],
    requested_teams: [{ slug: 'engineering' }] };
  const { api, writes } = fixture(pull, [added(a, 2, 'review_requested'), added(b, 3, 'review_requested')]);
  const event = { action: 'review_requested', pull_request: pull, sender: a };
  for (const reviewer of [undefined, bot, a, c]) {
    await route({ ...event, requested_reviewer: reviewer }, '', api);
  }
  assert.deepEqual(writes, []);
  await route({ ...event, requested_reviewer: b }, '', api);
  assert.deepEqual(writes, [['pulls/7/requested_reviewers', 'DELETE', { reviewers: ['alice'] }]]);
});
