const express = require('express');
const { Pool } = require('pg');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { doubleCsrf } = require('csrf-csrf');
const { param, body, validationResult } = require('express-validator');

const app = express();
app.use(helmet());
app.use(cookieParser(process.env.COOKIE_SECRET));
app.use(express.json());

const { doubleCsrfProtection } = doubleCsrf({
  getSecret: () => process.env.CSRF_SECRET,
  cookieName: '__Host-psifi.x-csrf-token',
  cookieOptions: { secure: true, sameSite: 'strict', httpOnly: true },
});

const db = new Pool({ connectionString: process.env.PATIENT_DB_URL });

const allow = (...roles) => (req, res, next) => {
  if (!roles.includes(req.headers['x-user-role']))
    return res.status(403).json({ error: 'Forbidden' });
  next();
};

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  next();
};

const uuidParam = param('id').isUUID();

app.get('/patients/:id',
  allow('patient', 'doctor', 'admin'),
  uuidParam, validate,
  async (req, res, next) => {
    try {
      const { rows } = await db.query('SELECT * FROM patients WHERE id=$1', [req.params.id]);
      rows[0] ? res.json(rows[0]) : res.status(404).json({ error: 'Not found' });
    } catch (err) { next(err); }
  }
);

app.put('/patients/:id',
  allow('patient', 'admin'),
  doubleCsrfProtection,
  uuidParam,
  body('name').trim().notEmpty(),
  body('dob').isISO8601(),
  body('phone').isMobilePhone(),
  validate,
  async (req, res, next) => {
    try {
      const { name, dob, phone, insurance_id } = req.body;
      const { rows } = await db.query(
        'UPDATE patients SET name=$1, dob=$2, phone=$3, insurance_id=$4 WHERE id=$5 RETURNING *',
        [name, dob, phone, insurance_id, req.params.id]
      );
      rows[0] ? res.json(rows[0]) : res.status(404).json({ error: 'Not found' });
    } catch (err) { next(err); }
  }
);

// Global error handler
app.use((err, req, res, _next) => {
  if (err.code === 'EBADCSRFTOKEN') return res.status(403).json({ error: 'Invalid CSRF token' });
  const status = err.status || 500;
  res.status(status).json({ error: status < 500 ? err.message : 'Internal server error' });
});

app.listen(3002, () => console.log('Patient Service on :3002'));
