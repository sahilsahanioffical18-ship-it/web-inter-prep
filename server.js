import express from 'express';
import session from 'express-session';
import flash from 'connect-flash';
import nunjucks from 'nunjucks';
import bcrypt from 'bcryptjs';
import axios from 'axios';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

import { initDb, getDb } from './src/db.js';
import { callGemini, cleanJsonMarkdown } from './src/services/ai.js';
import { executeCode, getUserCodingStreak } from './src/services/compiler.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = __dirname;
const DATA_DIR = path.join(PROJECT_ROOT, 'data');

// Initialize SQLite DB
initDb();

const app = express();
const PORT = process.env.PORT || 5000;

// Body Parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static Assets
app.use('/static', express.static(path.join(PROJECT_ROOT, 'frontend', 'static')));

// Session Configuration
app.use(session({
  secret: process.env.SECRET_KEY || 'your-secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 } // 1 day
}));

app.use(flash());

// Nunjucks Configuration
const nunjucksEnv = nunjucks.configure(path.join(PROJECT_ROOT, 'frontend', 'templates'), {
  autoescape: true,
  express: app,
  watch: process.env.NODE_ENV !== 'production'
});

// URL mapping helper for Jinja compatibility
const URL_MAP = {
  home: '/',
  login: '/login',
  register: '/register',
  logout: '/logout',
  dashboard: '/dashboard',
  practice: '/practice',
  dsa: '/dsa',
  mock_interview: '/mock',
  mock_question: '/mock/question',
  mock_submit_answer: '/mock/submit',
  end_mock_interview: '/mock/end',
  mock_results: '/mock/results',
  feedback: '/feedback',
  career_roadmap: '/career_roadmap',
  coding_arena: '/coding',
  coding_topic_detail: (args) => `/coding/${args.topic_id}`,
  coding_problem: (args) => `/coding/problem/${args.problem_id}`,
  coding_problem_view: (args) => `/coding/problem/${args.problem_id}`,
  resources: '/resources',
  company_prep: '/company',
  ai_interview: '/ai-interview',
  resume_builder: '/resume',
  features: '/features',
  custom_practice: '/custom'
};

nunjucksEnv.addGlobal('url_for', (endpoint, args = {}) => {
  if (endpoint === 'static') {
    return `/static/${args.filename || ''}`;
  }
  const target = URL_MAP[endpoint];
  if (typeof target === 'function') {
    return target(args);
  }
  return target || '/';
});

// Jinja filter compatibility
nunjucksEnv.addFilter('tojson', (obj) => {
  return new nunjucks.runtime.SafeString(JSON.stringify(obj || {}));
});

nunjucksEnv.addFilter('round', (val, precision = 0) => {
  const num = Number(val) || 0;
  return num.toFixed(precision);
});

// Context Middleware: session & flash
app.use((req, res, next) => {
  res.locals.session = req.session;
  res.locals.get_flashed_messages = (options = {}) => {
    if (options.with_categories) {
      const messages = [];
      const errs = req.flash('error');
      const infos = req.flash('info');
      const successes = req.flash('success');
      errs.forEach(m => messages.push(['error', m]));
      infos.forEach(m => messages.push(['info', m]));
      successes.forEach(m => messages.push(['success', m]));
      return messages;
    }
    return [
      ...req.flash('error'),
      ...req.flash('info'),
      ...req.flash('success')
    ];
  };
  next();
});

// Data Helpers
function loadQuestions() {
  const candidatePaths = [
    path.join(DATA_DIR, 'questions.json'),
    path.join(PROJECT_ROOT, 'data', 'questions.json'),
    'data/questions.json',
    'questions.json'
  ];
  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      try {
        const raw = fs.readFileSync(p, 'utf-8');
        const data = JSON.parse(raw);
        return data.questions || [];
      } catch (err) {
        console.warn(`Error reading ${p}:`, err.message);
      }
    }
  }
  return [];
}

function getDsaData() {
  const candidatePaths = [
    path.join(DATA_DIR, 'dsa_problems.json'),
    path.join(PROJECT_ROOT, 'data', 'dsa_problems.json'),
    'data/dsa_problems.json'
  ];
  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      try {
        const raw = fs.readFileSync(p, 'utf-8');
        return JSON.parse(raw);
      } catch (err) {
        console.warn(`Error reading ${p}:`, err.message);
      }
    }
  }
  return { topics: [] };
}

function findDsaProblem(problemId) {
  const data = getDsaData();
  for (const topic of data.topics || []) {
    for (const prob of topic.problems || []) {
      if (prob.id === problemId) {
        return { problem: prob, topic };
      }
    }
  }
  return { problem: null, topic: null };
}

// Auth Guard Middleware
function requireAuth(req, res, next) {
  if (!req.session.user_id) {
    if (req.path.startsWith('/api/') || req.xhr) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    req.flash('error', 'Please login to continue');
    return res.redirect('/login');
  }
  next();
}

// ----------------------------------------------------
// PUBLIC & STATIC PAGES
// ----------------------------------------------------
app.get('/', (req, res) => {
  res.render('home.html');
});

app.get('/features', (req, res) => {
  res.render('features.html');
});

app.get('/resources', (req, res) => {
  res.render('resources.html');
});

app.get('/company', (req, res) => {
  res.render('company_prep.html');
});

app.get('/ai-interview', (req, res) => {
  res.render('ai_interview.html');
});

app.get('/custom', (req, res) => {
  res.render('custom_practice.html');
});

// ----------------------------------------------------
// AUTHENTICATION ROUTES
// ----------------------------------------------------
app.get('/login', (req, res) => {
  if (req.session.user_id) {
    return res.redirect('/dashboard');
  }
  res.render('login.html');
});

app.post('/login', (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';

  if (!email || !password) {
    req.flash('error', 'Please provide both email and password');
    return res.redirect('/login');
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    req.flash('error', 'Invalid email or password');
    return res.redirect('/login');
  }

  req.session.user_id = user.id;
  req.session.user_name = user.name;
  req.session.user_email = user.email;

  req.flash('success', `Welcome back, ${user.name}!`);
  res.redirect('/dashboard');
});

app.get('/register', (req, res) => {
  if (req.session.user_id) {
    return res.redirect('/dashboard');
  }
  res.render('register.html');
});

app.post('/register', (req, res) => {
  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';
  const confirmPassword = req.body.confirm_password;

  if (!name || !email || !password) {
    req.flash('error', 'All fields are required');
    return res.redirect('/register');
  }

  if (confirmPassword !== undefined && password !== confirmPassword) {
    req.flash('error', 'Passwords do not match');
    return res.redirect('/register');
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    req.flash('error', 'An account with this email already exists');
    return res.redirect('/register');
  }

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(name, email, hash);

  req.session.user_id = result.lastInsertRowid;
  req.session.user_name = name;
  req.session.user_email = email;

  req.flash('success', 'Registration successful! Welcome to Web-Inter-Prep.');
  res.redirect('/dashboard');
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

// Google OAuth
app.get('/login/google', (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    req.flash('error', 'Google OAuth is not configured on this server');
    return res.redirect('/login');
  }
  const redirectUri = `${req.protocol}://${req.get('host')}/auth/google/callback`;
  const url = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=openid%20email%20profile`;
  res.redirect(url);
});

app.get('/auth/google/callback', async (req, res) => {
  const code = req.query.code;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = `${req.protocol}://${req.get('host')}/auth/google/callback`;

  if (!code || !clientId || !clientSecret) {
    req.flash('error', 'Google authentication failed');
    return res.redirect('/login');
  }

  try {
    const tokenResp = await axios.post('https://oauth2.googleapis.com/token', {
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    });

    const userinfoResp = await axios.get('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenResp.data.access_token}` }
    });

    const { email, name } = userinfoResp.data;
    const db = getDb();
    let user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

    if (!user) {
      const dummyHash = bcrypt.hashSync(Math.random().toString(), 10);
      const insertRes = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(name || 'Google User', email, dummyHash);
      user = { id: insertRes.lastInsertRowid, name: name || 'Google User', email };
    }

    req.session.user_id = user.id;
    req.session.user_name = user.name;
    req.session.user_email = user.email;

    req.flash('success', `Signed in with Google as ${user.name}`);
    res.redirect('/dashboard');
  } catch (err) {
    console.error('Google OAuth error:', err.message);
    req.flash('error', 'Google sign-in error');
    res.redirect('/login');
  }
});

// ----------------------------------------------------
// DASHBOARD & STATS
// ----------------------------------------------------
app.get('/dashboard', requireAuth, (req, res) => {
  const userId = req.session.user_id;
  const db = getDb();

  // Interviews & Attempts
  const totalAttempted = db.prepare('SELECT COUNT(*) as count FROM attempts WHERE user_id = ?').get(userId).count;
  const correctAnswers = db.prepare('SELECT COUNT(*) as count FROM attempts WHERE user_id = ? AND correct = 1').get(userId).count;
  const totalInterviews = db.prepare('SELECT COUNT(*) as count FROM mock_sessions WHERE user_id = ?').get(userId).count;

  const recentInterviews = db.prepare(`
    SELECT total_questions, correct_answers, start_time 
    FROM mock_sessions 
    WHERE user_id = ? AND total_questions > 0
    ORDER BY start_time DESC LIMIT 5
  `).all(userId);

  const totalStudyTime = totalAttempted * 5;

  const weakTopicsData = db.prepare(`
    SELECT question_id, COUNT(*) as incorrect_count
    FROM attempts 
    WHERE user_id = ? AND correct = 0
    GROUP BY question_id 
    ORDER BY incorrect_count DESC LIMIT 3
  `).all(userId);

  const questions = loadQuestions();
  const questionsDict = Object.fromEntries(questions.map(q => [q.id, q]));
  const weakTopics = [];
  for (const item of weakTopicsData) {
    if (questionsDict[item.question_id]) {
      weakTopics.push({
        name: questionsDict[item.question_id].category || 'Unknown',
        count: item.incorrect_count
      });
    }
  }

  const accuracy = totalAttempted > 0 ? Math.round((correctAnswers / totalAttempted) * 100 * 10) / 10 : 0;
  const scoreOutOf10 = Math.round((accuracy / 10) * 10) / 10;

  // Coding Arena Stats
  const codingSolved = db.prepare('SELECT COUNT(*) as count FROM solved_problems WHERE user_id = ?').get(userId).count;
  const codingEasy = db.prepare("SELECT COUNT(*) as count FROM solved_problems WHERE user_id = ? AND difficulty = 'Easy'").get(userId).count;
  const codingMedium = db.prepare("SELECT COUNT(*) as count FROM solved_problems WHERE user_id = ? AND difficulty = 'Medium'").get(userId).count;
  const codingHard = db.prepare("SELECT COUNT(*) as count FROM solved_problems WHERE user_id = ? AND difficulty = 'Hard'").get(userId).count;
  const codeSubmissions = db.prepare('SELECT COUNT(*) as count FROM coding_submissions WHERE user_id = ?').get(userId).count;
  const currentStreak = getUserCodingStreak(userId);

  const stats = {
    total_attempted: totalAttempted,
    correct_answers: correctAnswers,
    accuracy,
    score_out_of_10: scoreOutOf10,
    total_interviews: totalInterviews,
    total_study_time: totalStudyTime,
    current_streak: currentStreak,
    weak_topics: weakTopics,
    recent_interviews: recentInterviews,
    coding_solved: codingSolved,
    coding_easy: codingEasy,
    coding_medium: codingMedium,
    coding_hard: codingHard,
    code_submissions: codeSubmissions
  };

  res.render('dashboard.html', { stats });
});

app.get('/api/stats', requireAuth, (req, res) => {
  const userId = req.session.user_id;
  const db = getDb();

  const totalAttempts = db.prepare('SELECT COUNT(*) as count FROM attempts WHERE user_id = ?').get(userId).count;
  const correctAttempts = db.prepare('SELECT COUNT(*) as count FROM attempts WHERE user_id = ? AND correct = 1').get(userId).count;
  const codingSolved = db.prepare('SELECT COUNT(*) as count FROM solved_problems WHERE user_id = ?').get(userId).count;
  const currentStreak = getUserCodingStreak(userId);

  res.json({
    total_attempts: totalAttempts,
    correct_attempts: correctAttempts,
    accuracy: totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 0,
    coding_solved: codingSolved,
    current_streak: currentStreak
  });
});

// ----------------------------------------------------
// PRACTICE & MOCK INTERVIEW
// ----------------------------------------------------
app.get('/practice', requireAuth, (req, res) => {
  res.render('practice.html');
});

app.get('/dsa', requireAuth, (req, res) => {
  res.render('practice.html');
});

app.post('/api/generate-solution', requireAuth, async (req, res) => {
  const { title = '', description = '', difficulty = '' } = req.body;

  const prompt = `You are a senior interview coach. Given a DSA problem, produce a concise, structured solution strictly in JSON with keys: approach (2-5 sentences), timeComplexity (Big-O), spaceComplexity (Big-O), code (JavaScript), explanation (4-8 sentences). Avoid any backticks or markdown. Problem title: '${title}'. Description: '${description}'. Target difficulty: ${difficulty}. Prefer optimal common approach used in interviews.`;

  try {
    const text = await callGemini(prompt, true);
    const parsed = JSON.parse(cleanJsonMarkdown(text));
    res.json({
      approach: parsed.approach || '',
      timeComplexity: parsed.timeComplexity || '',
      spaceComplexity: parsed.spaceComplexity || '',
      code: parsed.code || '',
      explanation: parsed.explanation || ''
    });
  } catch {
    res.json({
      approach: `Optimal two-pointer or hash map approach for ${title}. Store visited elements to enable O(1) lookup.`,
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(n)',
      code: `// Solution for ${title}\nfunction solve(input) {\n    const map = new Map();\n    for (let i = 0; i < input.length; i++) {\n        // process element\n    }\n    return result;\n}`,
      explanation: 'By using extra memory to record state, we reduce lookup time from O(n^2) to linear O(n).'
    });
  }
});

app.post('/submit-answer', requireAuth, (req, res) => {
  const { question_id, correct, user_answer = '' } = req.body;
  const db = getDb();

  db.prepare(`
    INSERT INTO attempts (user_id, question_id, correct, user_answer)
    VALUES (?, ?, ?, ?)
  `).run(req.session.user_id, question_id, correct ? 1 : 0, user_answer);

  res.json({ success: true, message: 'Answer saved' });
});

app.get('/mock', requireAuth, (req, res) => {
  const db = getDb();
  const insertRes = db.prepare('INSERT INTO mock_sessions (user_id) VALUES (?)').run(req.session.user_id);

  req.session.mock_session_id = insertRes.lastInsertRowid;
  req.session.mock_start_time = new Date().toISOString();
  req.session.mock_questions_answered = 0;

  res.render('mock_interview.html', { session_id: insertRes.lastInsertRowid });
});

app.get('/mock/question', requireAuth, (req, res) => {
  if (!req.session.mock_session_id) {
    return res.status(400).json({ error: 'No active mock session' });
  }
  const questions = loadQuestions();
  if (!questions.length) {
    return res.status(404).json({ error: 'No questions available' });
  }
  const q = questions[Math.floor(Math.random() * questions.length)];
  res.json({ question: q });
});

app.post('/mock/submit', requireAuth, (req, res) => {
  if (!req.session.mock_session_id) {
    return res.status(400).json({ error: 'No active mock session' });
  }
  const { question_id, user_answer = '' } = req.body;
  const correct = user_answer.trim().length > 10;

  const db = getDb();
  db.prepare(`
    INSERT INTO attempts (user_id, question_id, correct, user_answer)
    VALUES (?, ?, ?, ?)
  `).run(req.session.user_id, question_id, correct ? 1 : 0, user_answer);

  req.session.mock_questions_answered = (req.session.mock_questions_answered || 0) + 1;

  res.json({
    success: true,
    correct,
    questions_answered: req.session.mock_questions_answered
  });
});

app.post('/mock/end', requireAuth, (req, res) => {
  if (!req.session.mock_session_id) {
    return res.status(400).json({ error: 'No active mock session' });
  }
  const sessionId = req.session.mock_session_id;
  const answered = req.session.mock_questions_answered || 0;

  const db = getDb();
  const countRow = db.prepare(`
    SELECT COUNT(*) as cnt FROM attempts 
    WHERE user_id = ? AND correct = 1 AND timestamp >= datetime('now', '-30 minutes')
  `).get(req.session.user_id);
  const correctCount = countRow ? countRow.cnt : 0;

  db.prepare(`
    UPDATE mock_sessions 
    SET end_time = CURRENT_TIMESTAMP, total_questions = ?, correct_answers = ?
    WHERE id = ?
  `).run(answered, correctCount, sessionId);

  delete req.session.mock_session_id;
  delete req.session.mock_start_time;
  delete req.session.mock_questions_answered;

  res.json({
    success: true,
    total_questions: answered,
    correct_answers: correctCount,
    score: answered > 0 ? Math.round((correctCount / answered) * 100 * 10) / 10 : 0
  });
});

app.get('/mock/results', requireAuth, (req, res) => {
  const db = getDb();
  const sessionData = db.prepare(`
    SELECT total_questions, correct_answers, start_time, end_time
    FROM mock_sessions 
    WHERE user_id = ? 
    ORDER BY start_time DESC LIMIT 1
  `).get(req.session.user_id);

  if (!sessionData) {
    req.flash('error', 'No mock interview session found');
    return res.redirect('/dashboard');
  }

  const total = sessionData.total_questions || 0;
  const correct = sessionData.correct_answers || 0;
  const score = total > 0 ? Math.round((correct / total) * 100 * 10) / 10 : 0;

  res.render('mock_results.html', {
    results: {
      total_questions: total,
      correct_answers: correct,
      score,
      duration: 'A few minutes'
    }
  });
});

app.get('/feedback', requireAuth, (req, res) => {
  res.render('feedback.html');
});

// ----------------------------------------------------
// CAREER ROADMAP & RESUME BUILDER
// ----------------------------------------------------
app.get('/career_roadmap', (req, res) => {
  res.render('career_roadmap.html');
});

app.post('/api/roadmap', async (req, res) => {
  const { jobRole = '', experience = '', targetCompany = '', skills = '' } = req.body;

  const prompt = `Create a concise, step-by-step career roadmap for role: ${jobRole}, experience: ${experience}, target company: ${targetCompany}. Candidate skills: ${skills}. Return three stages (Foundational, Intermediate, Advanced). For each stage, provide: Key Milestones (3-5 bullets), Skills to Focus (3-5 tags), Recommended Resources (2-3 bullets). Use short bullet points.`;

  try {
    const text = await callGemini(prompt);
    const lines = text.split('\n').map(l => l.trim());
    const cards = [];
    let current = [];
    let currentTitle = 'Roadmap';

    function flush() {
      if (!current.length) return;
      const htmlParts = [];
      let inUl = false;
      for (const ln of current) {
        if (ln.startsWith('* ')) {
          if (!inUl) {
            htmlParts.push('<ul class="mb-2">');
            inUl = true;
          }
          htmlParts.push(`<li>${ln.slice(2).trim()}</li>`);
        } else {
          if (inUl) {
            htmlParts.push('</ul>');
            inUl = false;
          }
          if (ln) {
            htmlParts.push(`<p class="mb-2">${ln.replace(/\*\*/g, '')}</p>`);
          }
        }
      }
      if (inUl) htmlParts.push('</ul>');
      cards.push(`
        <div class="stage-card card shadow-sm border-0 mb-3">
          <div class="card-header bg-dark text-white fw-semibold">${currentTitle}</div>
          <div class="card-body">${htmlParts.join('')}</div>
        </div>
      `);
      current = [];
    }

    for (const ln of lines) {
      if (ln && !ln.startsWith('* ') && (ln.toLowerCase().startsWith('foundational') || ln.toLowerCase().startsWith('intermediate') || ln.toLowerCase().startsWith('advanced'))) {
        flush();
        currentTitle = ln.replace(/\*\*/g, '');
      } else {
        current.push(ln);
      }
    }
    flush();

    const html = `
      <div class="ai-roadmap">
        <div class="alert alert-info mb-3"><i class="fas fa-wand-magic me-2"></i><strong>Generated with Gemini</strong></div>
        ${cards.join('')}
      </div>
    `;

    res.json({
      html,
      dsa_topics: ['arrays-hashing', 'two-pointers', 'trees', 'dynamic-programming', 'graphs']
    });
  } catch {
    const targetRole = jobRole || 'Software Engineer';
    const comp = targetCompany || 'Top Tech Companies';
    const fallbackHtml = `
      <div class="ai-roadmap">
        <div class="alert alert-primary mb-3"><i class="fas fa-map-signs me-2"></i><strong>Structured Career Roadmap for ${targetRole} at ${comp}</strong></div>
        <div class="stage-card card shadow-sm border-0 mb-3">
          <div class="card-header bg-dark text-white fw-semibold">Stage 1: Foundational Core Mastery</div>
          <div class="card-body">
            <p class="fw-bold mb-1">Key Milestones:</p>
            <ul class="mb-2">
              <li>Master core programming concepts and algorithmic problem solving.</li>
              <li>Build strong foundation in data structures (Arrays, Strings, HashMaps, Two Pointers).</li>
              <li>Set up version control (Git/GitHub) and professional development environment.</li>
            </ul>
            <p class="fw-bold mb-1">Skills to Focus:</p>
            <ul class="mb-2"><li>Data Structures</li><li>Core Algorithms</li><li>Git & GitHub</li></ul>
          </div>
        </div>
        <div class="stage-card card shadow-sm border-0 mb-3">
          <div class="card-header bg-dark text-white fw-semibold">Stage 2: Intermediate & Practical Engineering</div>
          <div class="card-body">
            <p class="fw-bold mb-1">Key Milestones:</p>
            <ul class="mb-2">
              <li>Build end-to-end full stack projects demonstrating production patterns.</li>
              <li>Solve 50+ LeetCode Medium problems covering Trees, Graphs, and Dynamic Programming.</li>
              <li>Study System Design fundamentals (Caching, Load Balancing, SQL vs NoSQL).</li>
            </ul>
            <p class="fw-bold mb-1">Skills to Focus:</p>
            <ul class="mb-2"><li>Full-stack Architecture</li><li>System Design</li><li>Database Optimization</li></ul>
          </div>
        </div>
        <div class="stage-card card shadow-sm border-0 mb-3">
          <div class="card-header bg-dark text-white fw-semibold">Stage 3: Advanced Interview Readiness</div>
          <div class="card-body">
            <p class="fw-bold mb-1">Key Milestones:</p>
            <ul class="mb-2">
              <li>Participate in timed mock interviews with peer feedback.</li>
              <li>Prepare behavioral responses using the STAR method tailored to ${comp}.</li>
              <li>Complete resume optimization and ATS verification.</li>
            </ul>
            <p class="fw-bold mb-1">Skills to Focus:</p>
            <ul class="mb-2"><li>Mock Interviews</li><li>STAR Behavioral Framework</li><li>High-level Architecture</li></ul>
          </div>
        </div>
      </div>
    `;

    res.json({
      html: fallbackHtml,
      dsa_topics: ['arrays-hashing', 'two-pointers', 'trees', 'dynamic-programming', 'graphs']
    });
  }
});

app.get('/resume', (req, res) => {
  res.render('resume_builder.html');
});

app.post('/api/resume/summary', async (req, res) => {
  const { name = '', targetRole = '', experienceYears = '', keySkills = '', achievements = '' } = req.body;
  const prompt = `Write a compelling 3-4 sentence professional summary for ${name || 'a software professional'} targeting ${targetRole || 'Software Engineer'} with ${experienceYears || '2+'} years experience. Key skills: ${keySkills}. Achievements: ${achievements}.`;
  try {
    const text = await callGemini(prompt);
    res.json({ summary: text.trim() });
  } catch {
    res.json({
      summary: `Dynamic and results-driven ${targetRole || 'Software Engineer'} with ${experienceYears || '2+'} years of experience designing, building, and deploying scalable software systems. Proven track record with ${keySkills || 'Full-Stack Development, Data Structures, and Cloud Architecture'}. Adept at collaborative problem solving and high-velocity product delivery.`
    });
  }
});

app.post('/api/resume/skills', async (req, res) => {
  const { targetRole = '', primarySkills = '' } = req.body;
  const prompt = `Generate organized skills categorized as Languages, Frameworks, Tools, and Concepts for ${targetRole}. Given: ${primarySkills}. Return JSON with these 4 array keys.`;
  try {
    const text = await callGemini(prompt, true);
    res.json(JSON.parse(cleanJsonMarkdown(text)));
  } catch {
    res.json({
      Languages: ['JavaScript', 'Python', 'TypeScript', 'SQL', 'C++'],
      Frameworks: ['Node.js', 'Express', 'React', 'Next.js', 'Bootstrap'],
      Tools: ['Git', 'GitHub', 'Docker', 'Postman', 'VS Code', 'Render'],
      Concepts: ['Data Structures & Algorithms', 'REST APIs', 'System Design', 'CI/CD', 'Agile']
    });
  }
});

app.post('/api/resume/experience', async (req, res) => {
  const { jobTitle = '', company = '', achievements = '' } = req.body;
  const prompt = `Format 3-4 impactful STAR method resume bullets for ${jobTitle} at ${company}. Achievements: ${achievements}.`;
  try {
    const text = await callGemini(prompt);
    const bullets = text.split('\n').filter(l => l.trim().length > 0).map(l => l.replace(/^[-*•]\s*/, '').trim());
    res.json({ bullets });
  } catch {
    res.json({
      bullets: [
        `Architected and optimized core backend services, decreasing average API response latency by 35%.`,
        `Collaborated with cross-functional teams to deliver 5+ major customer-facing features on schedule.`,
        `Implemented automated test pipelines, increasing test coverage to 90% and reducing production defects.`
      ]
    });
  }
});

app.post('/api/resume/projects', async (req, res) => {
  const { projectTitle = '', techStack = '', description = '' } = req.body;
  const prompt = `Format 2-3 resume bullets for project '${projectTitle}' using tech: ${techStack}. Summary: ${description}.`;
  try {
    const text = await callGemini(prompt);
    const bullets = text.split('\n').filter(l => l.trim().length > 0).map(l => l.replace(/^[-*•]\s*/, '').trim());
    res.json({ bullets });
  } catch {
    res.json({
      bullets: [
        `Engineered a high-performance web platform utilizing ${techStack || 'JavaScript & Node.js'} featuring real-time client interaction.`,
        `Designed intuitive user interfaces and modular APIs to ensure seamless scalability and responsiveness.`
      ]
    });
  }
});

// Company Prep & AI Interview endpoints
app.post('/api/company/brief', async (req, res) => {
  const { company = 'Google' } = req.body;
  res.json({
    company,
    overview: `${company} is recognized for world-class engineering standards, rigorous algorithmic evaluations, and scalable distributed systems.`,
    hiringProcess: ['Online Assessment (DSA)', 'Technical Phone Screen', '3-4 Onsite Virtual Rounds (DSA + System Design)', 'Behavioral / Leadership Review']
  });
});

app.post('/api/company/dsa', (req, res) => {
  res.json({
    topics: ['Arrays & Hashing', 'Two Pointers', 'Binary Search', 'Trees & Graphs', 'Dynamic Programming'],
    frequency: 'High'
  });
});

app.post('/api/company/questions', (req, res) => {
  res.json({
    questions: [
      { title: 'Two Sum', difficulty: 'Easy', link: '/coding/problem/two-sum' },
      { title: 'Trapping Rain Water', difficulty: 'Hard', link: '/coding/problem/trapping-rain-water' },
      { title: 'Number of Islands', difficulty: 'Medium', link: '/coding/problem/number-of-islands' }
    ]
  });
});

app.post('/api/ai/question', (req, res) => {
  res.json({
    question: 'Can you explain the difference between processes and threads, and how context switching impacts CPU cache performance?'
  });
});

app.post('/api/ai/evaluate', (req, res) => {
  res.json({
    score: 85,
    feedback: 'Solid explanation covering memory space isolation, threads sharing process address space, and TLB cache invalidation during process context switches.'
  });
});

app.post('/api/dsa/generate-question', (req, res) => {
  res.json({
    title: 'Longest Consecutive Sequence',
    difficulty: 'Medium',
    description: 'Given an unsorted array of integers nums, return the length of the longest consecutive elements sequence in O(n) time.'
  });
});

app.post('/api/dsa/generate-solution', (req, res) => {
  res.json({
    approach: 'Insert all numbers into a HashSet. Only start counting sequence lengths from numbers that do not have (num - 1) in the set.',
    complexity: 'O(n) time and O(n) space'
  });
});

// ----------------------------------------------------
// DSA CODING ARENA ROUTES
// ----------------------------------------------------
app.get('/coding', requireAuth, (req, res) => {
  const userId = req.session.user_id;
  const dsaData = getDsaData();
  const topics = dsaData.topics || [];
  const db = getDb();

  // User's solved problem IDs
  const solvedRows = db.prepare('SELECT problem_id, difficulty FROM solved_problems WHERE user_id = ?').all(userId);
  const solvedIds = new Set(solvedRows.map(r => r.problem_id));

  // User's roadmap topics
  const roadmapRows = db.prepare('SELECT topic_id FROM user_roadmap_topics WHERE user_id = ?').all(userId);
  const roadmapTopicIds = new Set(roadmapRows.map(r => r.topic_id));

  let totalProblems = 0;
  const enrichedTopics = topics.map(t => {
    const problems = t.problems || [];
    totalProblems += problems.length;
    let topicSolved = 0;
    const enrichedProblems = problems.map(p => {
      const isSolved = solvedIds.has(p.id);
      if (isSolved) topicSolved++;
      return { ...p, solved: isSolved };
    });
    const pct = problems.length > 0 ? Math.round((topicSolved / problems.length) * 100) : 0;
    return {
      ...t,
      problems: enrichedProblems,
      solved_count: topicSolved,
      total_count: problems.length,
      completion_pct: pct,
      is_roadmap_topic: roadmapTopicIds.has(t.id)
    };
  });

  const totalSolved = solvedIds.size;
  const easySolved = solvedRows.filter(r => r.difficulty === 'Easy').length;
  const mediumSolved = solvedRows.filter(r => r.difficulty === 'Medium').length;
  const hardSolved = solvedRows.filter(r => r.difficulty === 'Hard').length;
  const currentStreak = getUserCodingStreak(userId);

  res.render('coding_topics.html', {
    topics: enrichedTopics,
    total_problems: totalProblems,
    total_solved: totalSolved,
    easy_solved: easySolved,
    medium_solved: mediumSolved,
    hard_solved: hardSolved,
    current_streak: currentStreak,
    roadmap_topics: Array.from(roadmapTopicIds)
  });
});

app.get('/coding/:topic_id', requireAuth, (req, res) => {
  const topicId = req.params.topic_id;
  const dsaData = getDsaData();
  const topic = (dsaData.topics || []).find(t => t.id === topicId);

  if (!topic) {
    return res.status(404).render('errors/404.html');
  }

  const userId = req.session.user_id;
  const db = getDb();
  const solvedRows = db.prepare('SELECT problem_id FROM solved_problems WHERE user_id = ?').all(userId);
  const solvedIds = new Set(solvedRows.map(r => r.problem_id));

  const enrichedProblems = (topic.problems || []).map(p => ({
    ...p,
    solved: solvedIds.has(p.id)
  }));

  res.render('coding_topics.html', {
    topics: [{ ...topic, problems: enrichedProblems }],
    active_topic: topic,
    total_problems: enrichedProblems.length,
    total_solved: enrichedProblems.filter(p => p.solved).length,
    easy_solved: 0,
    medium_solved: 0,
    hard_solved: 0,
    current_streak: getUserCodingStreak(userId),
    roadmap_topics: []
  });
});

app.get('/coding/problem/:problem_id', requireAuth, (req, res) => {
  const problemId = req.params.problem_id;
  const { problem, topic } = findDsaProblem(problemId);

  if (!problem) {
    return res.status(404).render('errors/404.html');
  }

  const db = getDb();
  const solvedRecord = db.prepare('SELECT solved_at FROM solved_problems WHERE user_id = ? AND problem_id = ?')
    .get(req.session.user_id, problemId);

  res.render('coding_playground.html', {
    problem,
    topic,
    is_solved: Boolean(solvedRecord),
    solved_at: solvedRecord?.solved_at || null
  });
});

app.post('/api/code/run', requireAuth, async (req, res) => {
  const { language = 'python', code = '', stdin = '', expected_output = '' } = req.body;

  if (!code.trim()) {
    return res.status(400).json({ error: 'Code cannot be empty' });
  }

  const result = await executeCode(language, code, stdin);
  const actualOut = (result.stdout || '').trim();
  const expOut = (expected_output || '').trim();
  const passed = expOut ? actualOut === expOut : result.exit_code === 0;

  res.json({
    success: true,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
    status: result.status || 'Success',
    exit_code: result.exit_code,
    passed,
    execution_time: result.execution_time || 0.05,
    memory_used: result.memory_used || 1200
  });
});

app.post('/api/code/submit', requireAuth, async (req, res) => {
  const { problem_id, language = 'python', code = '' } = req.body;
  const userId = req.session.user_id;

  if (!problem_id || !code.trim()) {
    return res.status(400).json({ error: 'Problem ID and Code are required' });
  }

  const { problem, topic } = findDsaProblem(problem_id);
  if (!problem) {
    return res.status(404).json({ error: 'Problem not found' });
  }

  const testCases = problem.test_cases || [];
  let allPassed = true;
  let totalTime = 0;
  let lastStdout = '';
  let lastStderr = '';
  const testResults = [];

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    const runRes = await executeCode(language, code, tc.stdin || '');
    const actualOut = (runRes.stdout || '').trim();
    const expOut = (tc.expected || '').trim();
    const passed = (actualOut === expOut) && runRes.exit_code === 0;

    if (!passed) allPassed = false;
    totalTime += (runRes.execution_time || 0.05);
    lastStdout = runRes.stdout || '';
    lastStderr = runRes.stderr || '';

    testResults.push({
      test_case: i + 1,
      stdin: tc.stdin || '',
      expected: expOut,
      actual: actualOut,
      passed,
      status: runRes.status || (passed ? 'Accepted' : 'Wrong Answer')
    });
  }

  const db = getDb();
  // Record submission
  db.prepare(`
    INSERT INTO coding_submissions (user_id, problem_id, language, code, passed, stdout, stderr, execution_time, memory_used)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(userId, problem_id, language, code, allPassed ? 1 : 0, lastStdout, lastStderr, totalTime, 2400);

  let firstSolve = false;
  if (allPassed) {
    const existing = db.prepare('SELECT id FROM solved_problems WHERE user_id = ? AND problem_id = ?').get(userId, problem_id);
    if (!existing) {
      db.prepare(`
        INSERT INTO solved_problems (user_id, problem_id, topic_id, difficulty)
        VALUES (?, ?, ?, ?)
      `).run(userId, problem_id, topic?.id || 'dsa', problem.difficulty || 'Medium');
      firstSolve = true;
    }
  }

  const passedTests = testResults.filter(t => t.passed).length;

  res.json({
    success: true,
    passed: allPassed,
    status: allPassed ? 'Accepted' : 'Wrong Answer',
    first_solve: firstSolve,
    total_tests: testCases.length,
    passed_tests: passedTests,
    test_results: testResults,
    execution_time: totalTime,
    stdout: lastStdout,
    stderr: lastStderr
  });
});

app.get('/api/coding/stats', requireAuth, (req, res) => {
  const userId = req.session.user_id;
  const db = getDb();

  const solvedRows = db.prepare('SELECT problem_id, difficulty, solved_at FROM solved_problems WHERE user_id = ?').all(userId);
  const recentSubmissions = db.prepare(`
    SELECT problem_id, language, passed, execution_time, submitted_at
    FROM coding_submissions
    WHERE user_id = ?
    ORDER BY submitted_at DESC LIMIT 10
  `).all(userId);

  const streak = getUserCodingStreak(userId);

  res.json({
    total_solved: solvedRows.length,
    easy: solvedRows.filter(r => r.difficulty === 'Easy').length,
    medium: solvedRows.filter(r => r.difficulty === 'Medium').length,
    hard: solvedRows.filter(r => r.difficulty === 'Hard').length,
    streak,
    solved_problem_ids: solvedRows.map(r => r.problem_id),
    recent_submissions: recentSubmissions
  });
});

app.post('/api/roadmap/save-topics', requireAuth, (req, res) => {
  const { topics = [] } = req.body;
  const userId = req.session.user_id;

  if (!Array.isArray(topics) || topics.length === 0) {
    return res.status(400).json({ error: 'No topics provided' });
  }

  const db = getDb();
  let count = 0;
  const stmt = db.prepare(`
    INSERT INTO user_roadmap_topics (user_id, topic_id, priority)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id, topic_id) DO UPDATE SET priority = excluded.priority
  `);

  topics.forEach((t, idx) => {
    stmt.run(userId, t, idx + 1);
    count++;
  });

  res.json({ success: true, saved_count: count });
});

// 404 handler
app.use((req, res) => {
  res.status(404).render('errors/404.html');
});

// Start Server only if run directly as main module
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const PORT = process.env.PORT || 8080;
  app.listen(PORT, () => {
    console.log(`Web-Inter-Prep Node.js/Express server running on http://127.0.0.1:${PORT}`);
  });
}

export default app;
