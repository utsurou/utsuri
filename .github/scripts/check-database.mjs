import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import postgres from 'postgres';

const disposable = process.argv[2] === '--disposable';
const project = disposable ? 'utsuri-check-' + randomBytes(8).toString('hex') : null;
const password = disposable ? randomBytes(24).toString('hex') : process.env.POSTGRES_PASSWORD;
assert(password, 'Set POSTGRES_PASSWORD or load the local .env file');

function compose(...args) {
  const options = project ? ['-p', project, '-f', 'compose.yaml', '--env-file', '.env.example'] : [];
  const env = project ? { ...process.env, POSTGRES_PASSWORD: password, POSTGRES_PORT: '0' } : process.env;
  return execFileSync('docker', ['compose', ...options, ...args], {
    env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']
  }).trim();
}

async function connect(secret, check) {
  const address = compose('port', 'db', '5432');
  assert.match(address, /^127\.0\.0\.1:\d+$/, 'Expected PostgreSQL on a published loopback port');
  const sql = postgres({
    host: '127.0.0.1', port: Number(address.split(':')[1]),
    database: 'utsuri', user: 'utsuri_admin', password: secret,
    connect_timeout: 5, max: 1
  });
  try {
    await check(sql);
  } finally {
    await sql.end({ timeout: 2 });
  }
}

async function identify(sql) {
  const [row] = await sql`SELECT current_database() AS db, current_user AS role`;
  assert.equal(row.db, 'utsuri');
  assert.equal(row.role, 'utsuri_admin');
}

if (!disposable) {
  await connect(password, identify);
  console.log('Connected to utsuri as utsuri_admin through the host port.');
} else {
  try {
    compose('up', '-d', '--wait', 'db');
    await connect(password, async sql => {
      await identify(sql);
      await sql`CREATE TABLE ci_probe (id int PRIMARY KEY)`;
      await sql`INSERT INTO ci_probe VALUES (1)`;
    });
    compose('up', '-d', '--wait', '--force-recreate', 'db');
    await assert.rejects(connect('incorrect', identify), { code: '28P01' });
    await connect(password, async sql => {
      const rows = await sql`SELECT id FROM ci_probe`;
      assert.deepEqual(rows.map(row => row.id), [1]);
    });
    console.log('Host connection, authentication and persistence passed.');
  } finally {
    compose('down', '--volumes');
  }
}
