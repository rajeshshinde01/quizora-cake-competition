import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pg from 'pg';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { seedQuestions } from './db/seed.js';

const { Pool } = pg;
const app = express();
const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3000);
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgres://quizora:quizora_local_password@localhost:5432/quizora' });
const adminEmail = (process.env.ADMIN_EMAIL || 'admin@quizora.local').toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD || 'ChangeThisBeforeUse';
const jwtSecret = process.env.JWT_SECRET || 'local-development-secret-change-me';

app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

const clean = (value, max = 240) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const participantToken = (participant) => jwt.sign({ role: 'participant', participantId: participant.id, email: participant.email }, jwtSecret, { expiresIn: '8h' });
const adminToken = () => jwt.sign({ role: 'admin', email: adminEmail }, jwtSecret, { expiresIn: '8h' });
const readToken = (req) => req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null;
const auth = (role) => (req, res, next) => {
  try {
    const data = jwt.verify(readToken(req), jwtSecret);
    if (data.role !== role) throw new Error('wrong role');
    req.user = data;
    next();
  } catch { res.status(401).json({ error: 'Your session has expired. Please sign in again.' }); }
};
const publicQuestion = (row) => ({ id: row.id, prompt: row.prompt, options: row.options, category: row.category });

async function ensureAdmin() {
  const existing = await pool.query('SELECT id FROM admins WHERE email = $1', [adminEmail]);
  if (!existing.rowCount) {
    await pool.query('INSERT INTO admins (email, password_hash) VALUES ($1, $2)', [adminEmail, await bcrypt.hash(adminPassword, 12)]);
  }
}

async function ensureQuestionBank() {
  const result = await pool.query('SELECT COUNT(*)::int AS count FROM questions');
  if (result.rows[0].count === 0) {
    const total = await seedQuestions(pool, { reset: false });
    console.log(`Created the ${total}-question baking bank.`);
  }
}

app.post('/api/register', async (req, res, next) => {
  try {
    const fullName = clean(req.body.fullName, 100);
    const email = clean(req.body.email, 160).toLowerCase();
    const phone = clean(req.body.phone, 30);
    if (fullName.length < 2 || !/^\S+@\S+\.\S+$/.test(email) || phone.length < 7) return res.status(400).json({ error: 'Enter a valid name, email and phone number.' });
    const verificationCode = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = await bcrypt.hash(verificationCode, 10);
    const result = await pool.query(`INSERT INTO participants (full_name, email, phone, verification_code_hash)
      VALUES ($1,$2,$3,$4)
      ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone, verification_code_hash = EXCLUDED.verification_code_hash, verified_at = NULL
      RETURNING id, full_name, email`, [fullName, email, phone, codeHash]);
    res.json({ participant: result.rows[0], developmentCode: process.env.NODE_ENV === 'production' ? undefined : verificationCode });
  } catch (error) { next(error); }
});

app.post('/api/verify', async (req, res, next) => {
  try {
    const email = clean(req.body.email, 160).toLowerCase();
    const code = clean(req.body.code, 8);
    const result = await pool.query('SELECT * FROM participants WHERE email = $1', [email]);
    const participant = result.rows[0];
    if (!participant || !(await bcrypt.compare(code, participant.verification_code_hash))) return res.status(400).json({ error: 'That verification code is not valid.' });
    await pool.query('UPDATE participants SET verified_at = NOW() WHERE id = $1', [participant.id]);
    res.json({ token: participantToken(participant), participant: { fullName: participant.full_name, email: participant.email } });
  } catch (error) { next(error); }
});

app.post('/api/quiz/start', auth('participant'), async (req, res, next) => {
  try {
    const participant = await pool.query('SELECT id, full_name, verified_at FROM participants WHERE id = $1', [req.user.participantId]);
    if (!participant.rowCount || !participant.rows[0].verified_at) return res.status(403).json({ error: 'Verify your registration before starting.' });
    const prior = await pool.query('SELECT * FROM attempts WHERE participant_id = $1', [req.user.participantId]);
    let attempt = prior.rows[0];
    if (!attempt) {
      const selected = await pool.query('SELECT id FROM questions WHERE active = TRUE ORDER BY RANDOM() LIMIT 10');
      if (selected.rowCount < 10) return res.status(503).json({ error: 'Question bank is not ready. Please try again shortly.' });
      const ids = selected.rows.map((row) => row.id);
      const created = await pool.query(`INSERT INTO attempts (participant_id, question_ids, expires_at)
        VALUES ($1,$2,NOW() + INTERVAL '120 seconds') RETURNING *`, [req.user.participantId, JSON.stringify(ids)]);
      attempt = created.rows[0];
    }
    const questions = await pool.query('SELECT id, prompt, options, category FROM questions WHERE id = ANY($1::int[])', [attempt.question_ids]);
    const order = new Map(attempt.question_ids.map((id, index) => [Number(id), index]));
    const ordered = questions.rows.sort((a,b) => order.get(a.id) - order.get(b.id)).map(publicQuestion);
    res.json({ participant: participant.rows[0].full_name, attempt: { id: attempt.id, expiresAt: attempt.expires_at, submittedAt: attempt.submitted_at, score: attempt.score }, questions: ordered });
  } catch (error) { next(error); }
});

app.post('/api/quiz/submit', auth('participant'), async (req, res, next) => {
  try {
    const found = await pool.query('SELECT * FROM attempts WHERE participant_id = $1 FOR UPDATE', [req.user.participantId]);
    const attempt = found.rows[0];
    if (!attempt) return res.status(400).json({ error: 'Start your quiz first.' });
    if (attempt.submitted_at) return res.json({ score: attempt.score, message: 'Your quiz was already submitted.' });
    const answers = req.body.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
    const questions = await pool.query('SELECT id, correct_option FROM questions WHERE id = ANY($1::int[])', [attempt.question_ids]);
    let score = 0;
    for (const question of questions.rows) if (Number(answers[question.id]) === question.correct_option) score += 1;
    const timedOut = new Date(attempt.expires_at).getTime() < Date.now();
    const savedAnswers = Object.fromEntries(Object.entries(answers).filter(([id, value]) => attempt.question_ids.map(String).includes(String(id)) && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 3));
    await pool.query('UPDATE attempts SET answers = $1, score = $2, submitted_at = NOW() WHERE id = $3', [JSON.stringify(savedAnswers), score, attempt.id]);
    const rank = await pool.query(`SELECT 1 + COUNT(*) AS position FROM attempts WHERE id <> $2 AND submitted_at IS NOT NULL AND (score > $1 OR (score = $1 AND submitted_at < NOW()))`, [score, attempt.id]);
    res.json({ score, total: 10, position: Number(rank.rows[0].position), timedOut, message: timedOut ? 'Time finished, so your submitted answers were scored.' : 'Your quiz has been scored.' });
  } catch (error) { next(error); }
});

app.post('/api/admin/login', async (req, res, next) => {
  try {
    const email = clean(req.body.email, 160).toLowerCase();
    const password = clean(req.body.password, 200);
    const result = await pool.query('SELECT * FROM admins WHERE email = $1', [email]);
    const admin = result.rows[0];
    if (!admin || !(await bcrypt.compare(password, admin.password_hash))) return res.status(401).json({ error: 'Incorrect admin email or password.' });
    res.json({ token: adminToken() });
  } catch (error) { next(error); }
});

app.get('/api/admin/overview', auth('admin'), async (req, res, next) => {
  try {
    const [participants, verified, completed, questions, rankings] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS count FROM participants'), pool.query('SELECT COUNT(*)::int AS count FROM participants WHERE verified_at IS NOT NULL'),
      pool.query('SELECT COUNT(*)::int AS count FROM attempts WHERE submitted_at IS NOT NULL'), pool.query('SELECT COUNT(*)::int AS count FROM questions'),
      pool.query(`SELECT p.full_name, p.email, a.score, a.submitted_at, RANK() OVER (ORDER BY a.score DESC, a.submitted_at ASC) AS position FROM attempts a JOIN participants p ON p.id = a.participant_id WHERE a.submitted_at IS NOT NULL ORDER BY position LIMIT 50`)
    ]);
    res.json({ stats: { participants: participants.rows[0].count, verified: verified.rows[0].count, completed: completed.rows[0].count, questions: questions.rows[0].count }, rankings: rankings.rows });
  } catch (error) { next(error); }
});

app.get('/api/admin/questions', auth('admin'), async (req, res, next) => {
  try { const result = await pool.query('SELECT id, prompt, options, correct_option, category, active FROM questions ORDER BY id'); res.json({ questions: result.rows }); } catch (error) { next(error); }
});

app.use(express.static(join(here, 'public')));
app.get('*', (req, res) => res.sendFile(join(here, 'public', 'index.html')));
app.use((error, req, res, next) => { console.error(error); res.status(500).json({ error: 'Something went wrong. Please try again.' }); });

Promise.all([ensureAdmin(), ensureQuestionBank()]).then(() => app.listen(port, () => console.log(`Quizora is ready at http://localhost:${port}`))).catch((error) => { console.error('Quizora could not connect to the database.', error); process.exit(1); });
