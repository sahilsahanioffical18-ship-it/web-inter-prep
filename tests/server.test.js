import test from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import app from '../server.js';
import { getDb, closeDb } from '../src/db.js';

test.after(() => {
  closeDb();
  setTimeout(() => process.exit(0), 100).unref();
});

test('Public Routes return 200 OK', async (t) => {
  const agent = request(app);
  
  const resHome = await agent.get('/');
  assert.strictEqual(resHome.status, 200);

  const resFeatures = await agent.get('/features');
  assert.strictEqual(resFeatures.status, 200);

  const resResources = await agent.get('/resources');
  assert.strictEqual(resResources.status, 200);

  const resCompany = await agent.get('/company');
  assert.strictEqual(resCompany.status, 200);
});

test('Protected Routes redirect to /login when unauthenticated', async (t) => {
  const agent = request(app);

  const resDash = await agent.get('/dashboard');
  assert.strictEqual(resDash.status, 302);
  assert.strictEqual(resDash.headers.location, '/login');

  const resCoding = await agent.get('/coding');
  assert.strictEqual(resCoding.status, 302);
  assert.strictEqual(resCoding.headers.location, '/login');

  const resProb = await agent.get('/coding/problem/two-sum');
  assert.strictEqual(resProb.status, 302);
  assert.strictEqual(resProb.headers.location, '/login');

  const resApi = await agent.post('/api/code/run').send({});
  assert.strictEqual(resApi.status, 401);
});

test('User registration, login, and dashboard flow', async (t) => {
  const agent = request.agent(app);
  const uniqueEmail = `node_coder_${Date.now()}@example.com`;

  // Register
  const regRes = await agent.post('/register').send({
    name: 'Node Coder',
    email: uniqueEmail,
    password: 'Password123!',
    confirm_password: 'Password123!'
  });
  assert.strictEqual(regRes.status, 302);
  assert.strictEqual(regRes.headers.location, '/dashboard');

  // Dashboard authenticated view
  const dashRes = await agent.get('/dashboard');
  assert.strictEqual(dashRes.status, 200);
  assert.match(dashRes.text, /DSA Coding Arena Progress/);
  assert.match(dashRes.text, /Day Streak/);
  assert.match(dashRes.text, /Practice Coding/);
});

test('Coding Arena topics and problem playground', async (t) => {
  const agent = request.agent(app);
  const uniqueEmail = `topic_coder_${Date.now()}@example.com`;

  await agent.post('/register').send({
    name: 'Topic Coder',
    email: uniqueEmail,
    password: 'Password123!',
    confirm_password: 'Password123!'
  });

  // Topic catalog
  const codingRes = await agent.get('/coding');
  assert.strictEqual(codingRes.status, 200);
  assert.match(codingRes.text, /Two Sum/);
  assert.match(codingRes.text, /Arrays (&amp;|&) Hashing/);

  // Specific topic
  const topicRes = await agent.get('/coding/arrays-hashing');
  assert.strictEqual(topicRes.status, 200);

  // Problem playground
  const probRes = await agent.get('/coding/problem/two-sum');
  assert.strictEqual(probRes.status, 200);
  assert.match(probRes.text, /Two Sum/);
  assert.match(probRes.text, /Dracula/i);
});

test('Multi-language code execution via /api/code/run', async (t) => {
  const agent = request.agent(app);
  const uniqueEmail = `exec_coder_${Date.now()}@example.com`;

  await agent.post('/register').send({
    name: 'Exec Coder',
    email: uniqueEmail,
    password: 'Password123!',
    confirm_password: 'Password123!'
  });

  // Python execution
  const pyRes = await agent.post('/api/code/run').send({
    language: 'python',
    code: 'print(2 + 2)',
    stdin: '',
    expected_output: '4'
  });
  assert.strictEqual(pyRes.status, 200);
  assert.strictEqual(pyRes.body.passed, true);
  assert.match(pyRes.body.stdout, /4/);

  // JavaScript execution
  const jsRes = await agent.post('/api/code/run').send({
    language: 'javascript',
    code: 'console.log("Hello Node JS");',
    stdin: '',
    expected_output: 'Hello Node JS'
  });
  assert.strictEqual(jsRes.status, 200);
  assert.strictEqual(jsRes.body.passed, true);
  assert.match(jsRes.body.stdout, /Hello Node JS/);
});

test('Code submission and problem solve tracking', async (t) => {
  const agent = request.agent(app);
  const uniqueEmail = `submit_coder_${Date.now()}@example.com`;

  await agent.post('/register').send({
    name: 'Submit Coder',
    email: uniqueEmail,
    password: 'Password123!',
    confirm_password: 'Password123!'
  });

  const solutionCode = `
import sys

def two_sum(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        if target - num in seen:
            return [seen[target - num], i]
        seen[num] = i
    return []

if __name__ == '__main__':
    lines = sys.stdin.read().splitlines()
    if lines:
        nums = list(map(int, lines[0].split()))
        target = int(lines[1])
        print(' '.join(map(str, two_sum(nums, target))))
`;

  const submitRes = await agent.post('/api/code/submit').send({
    problem_id: 'two-sum',
    language: 'python',
    code: solutionCode
  });

  assert.strictEqual(submitRes.status, 200);
  assert.strictEqual(submitRes.body.success, true);
  assert.strictEqual(submitRes.body.passed, true);
  assert.strictEqual(submitRes.body.first_solve, true);

  // Verify Coding Stats API
  const statsRes = await agent.get('/api/coding/stats');
  assert.strictEqual(statsRes.status, 200);
  assert.ok(statsRes.body.total_solved >= 1);
  assert.ok(statsRes.body.solved_problem_ids.includes('two-sum'));
  assert.ok(statsRes.body.streak >= 1);
});

test('Career Roadmap and DSA practice topic saving', async (t) => {
  const agent = request.agent(app);
  const uniqueEmail = `roadmap_coder_${Date.now()}@example.com`;

  await agent.post('/register').send({
    name: 'Roadmap Coder',
    email: uniqueEmail,
    password: 'Password123!',
    confirm_password: 'Password123!'
  });

  const saveRes = await agent.post('/api/roadmap/save-topics').send({
    topics: ['arrays-hashing', 'trees', 'dynamic-programming']
  });

  assert.strictEqual(saveRes.status, 200);
  assert.strictEqual(saveRes.body.success, true);
  assert.strictEqual(saveRes.body.saved_count, 3);
});
