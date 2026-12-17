import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

async function github(path, method = 'GET', data) {
  const response = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/${path}`, {
    method, redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: `Bearer ${process.env.GH_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(data)
  });
  if (!response.ok) throw new Error(`${method} ${path}: HTTP ${response.status}`);
  if (response.status !== 204) return response.json();
}

async function* list(api, path) {
  for (let page = 1; ; page++) {
    const rows = await api(`${path}?per_page=100&page=${page}`);
    yield* rows;
    if (rows.length < 100) return;
  }
}

async function nextWriter(api, roster) {
  const writers = new Set();
  for await (const user of list(api, 'collaborators')) {
    if (user.type === 'User' && user.permissions?.push) writers.add(user.login.toLowerCase());
  }
  const names = new Set(roster.toLowerCase().split(',').map(name => name.trim()));
  const eligible = [...names].filter(name => writers.has(name));
  if (!eligible.length) throw new Error('No eligible writers in ISSUE_ROTATION');

  // Repository events run newest first. A manual replacement does not consume a turn.
  for await (const event of list(api, 'issues/events')) {
    if (event.event !== 'assigned' || event.issue?.pull_request ||
        event.actor?.login !== 'github-actions[bot]') continue;
    const index = eligible.indexOf(event.assignee?.login.toLowerCase());
    if (index !== -1) return eligible[(index + 1) % eligible.length];
  }
  return eligible[0];
}

async function assignReady(api, number, roster) {
  const path = `issues/${number}`;
  const eligible = issue => issue.state === 'open' && !issue.pull_request &&
    !issue.assignees.length && issue.labels.some(label => label.name === 'ready');
  if (!eligible(await api(path))) return;
  const login = await nextWriter(api, roster);
  let labeled = 0;
  let removed = 0;
  for await (const event of list(api, path + '/events')) {
    if (event.event === 'labeled' && event.label.name === 'ready') labeled = Math.max(labeled, event.id);
    if (event.event === 'unassigned') removed = Math.max(removed, event.id);
  }
  if (removed > labeled || !eligible(await api(path))) return;
  const updated = await api(path + '/assignees', 'POST', { assignees: [login] });
  if (!updated.assignees.some(user => user.login.toLowerCase() === login)) {
    throw new Error('GitHub did not assign the selected writer');
  }
  // A manual assignment can land between the last read and the additive POST.
  if (updated.assignees.length > 1) {
    await api(path + '/assignees', 'DELETE', { assignees: [login] });
  }
}

async function replacePrevious(api, event, number) {
  const review = event.action === 'review_requested';
  const target = review ? event.requested_reviewer : event.assignee;
  if (event.sender.type !== 'User' || target?.type !== 'User') return;
  const path = `${review ? 'pulls' : 'issues'}/${number}`;
  const item = await api(path);
  if (item.state !== 'open' || (review && item.user.login === target.login)) return;
  const individuals = current => (review ? current.requested_reviewers : current.assignees)
    .filter(user => user.type === 'User').map(user => user.login);
  const people = individuals(item);
  if (people.length < 2 || !people.includes(target.login)) return;

  // Delivery order can differ from the order in which GitHub recorded the changes.
  const latest = new Map();
  for await (const entry of list(api, `issues/${number}/events`)) {
    if (entry.event !== event.action) continue;
    const name = (review ? entry.requested_reviewer : entry.assignee)?.login;
    if (name) latest.set(name, Math.max(entry.id, latest.get(name) ?? 0));
  }
  const earlier = people.filter(name => name !== target.login);
  if (!earlier.every(name => latest.get(name) < latest.get(target.login))) return;
  const current = await api(path);
  const pending = individuals(current);
  if (current.state !== 'open' || people.length !== pending.length ||
      !people.every(name => pending.includes(name))) return;
  if (review) await api(path + '/requested_reviewers', 'DELETE', { reviewers: earlier });
  else await api(path + '/assignees', 'DELETE', { assignees: earlier });
}

export async function route(event, roster, api = github) {
  if (event.action === 'labeled' && event.label.name === 'ready') {
    await assignReady(api, event.issue.number, roster);
  } else if (event.action === 'assigned' || event.action === 'review_requested') {
    await replacePrevious(api, event, (event.issue ?? event.pull_request).number);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await route(JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')), process.env.ISSUE_ROTATION);
}
