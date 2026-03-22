const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { doubleCsrf } = require('csrf-csrf');
const { body, validationResult } = require('express-validator');

const app = express();
app.use(helmet());
app.use(cookieParser(process.env.COOKIE_SECRET));
app.use(express.json());

const { generateToken, doubleCsrfProtection } = doubleCsrf({
  getSecret: () => process.env.CSRF_SECRET,
  cookieName: '__Host-psifi.x-csrf-token',
  cookieOptions: { secure: true, sameSite: 'strict', httpOnly: true },
});

const db = new Pool({ connectionString: process.env.AUTH_DB_URL });

const sign = (payload) => jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '15m' });
const signRefresh = (payload) => jwt.sign(payload, process.env.REFRESH_SECRET, { expiresIn: '7d' });

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  next();
};

// Client fetches this token before any state-changing request
app.get('/auth/csrf-token', (req, res) => {
  res.json({ csrfToken: generateToken(req, res) });
});

app.post('/auth/register',
  authLimiter, doubleCsrfProtection,
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }).matches(/[A-Z]/).matches(/[0-9]/),
  validate,
  async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const hash = await bcrypt.hash(password, 12);
      const { rows } = await db.query(
        'INSERT INTO users(email, password_hash, role) VALUES($1,$2,$3) RETURNING id, email, role',
        [email, hash, 'patient']
      );
      res.status(201).json(rows[0]);
    } catch (err) { next(err); }
  }
);

app.post('/auth/login',
  authLimiter, doubleCsrfProtection,
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
  validate,
  async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const { rows } = await db.query('SELECT * FROM users WHERE email=$1', [email]);
      const user = rows[0];
      if (!user || !(await bcrypt.compare(password, user.password_hash)))
        return res.status(401).json({ error: 'Invalid credentials' });

      const payload = { id: user.id, role: user.role };
      res
        .cookie('refreshToken', signRefresh(payload), {
          httpOnly: true, secure: true, sameSite: 'strict', maxAge: 7 * 24 * 60 * 60 * 1000,
        })
        .json({ accessToken: sign(payload) });
    } catch (err) { next(err); }
  }
);

app.post('/auth/refresh',
  authLimiter, doubleCsrfProtection,
  (req, res, next) => {
    try {
      const token = req.cookies?.refreshToken;
      if (!token) return res.status(401).json({ error: 'No refresh token' });
      const payload = jwt.verify(token, process.env.REFRESH_SECRET);
      res.json({ accessToken: sign({ id: payload.id, role: payload.role }) });
    } catch { next(Object.assign(new Error('Invalid refresh token'), { status: 401 })); }
  }
);

app.post('/auth/logout', doubleCsrfProtection, (req, res) => {
  res.clearCookie('refreshToken', { httpOnly: true, secure: true, sameSite: 'strict' }).sendStatus(204);
});

// Global error handler
app.use((err, req, res, _next) => {
  if (err.code === 'EBADCSRFTOKEN') return res.status(403).json({ error: 'Invalid CSRF token' });
  const status = err.status || 500;
  res.status(status).json({ error: status < 500 ? err.message : 'Internal server error' });
});

app.listen(3001, () => console.log('Auth Service on :3001'));
