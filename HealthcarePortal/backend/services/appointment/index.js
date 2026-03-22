const express = require('express');
const { Pool } = require('pg');
const amqp = require('amqplib');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { doubleCsrf } = require('csrf-csrf');
const { body, param, query, validationResult } = require('express-validator');

const app = express();
app.use(helmet());
app.use(cookieParser(process.env.COOKIE_SECRET));
app.use(express.json());

const { doubleCsrfProtection } = doubleCsrf({
  getSecret: () => process.env.CSRF_SECRET,
  cookieName: '__Host-psifi.x-csrf-token',
  cookieOptions: { secure: true, sameSite: 'strict', httpOnly: true },
});

const db = new Pool({ connectionString: process.env.APPT_DB_URL });
let channel;

amqp.connect(process.env.RABBITMQ_URL)
  .then(conn => conn.createChannel())
  .then(ch => { channel = ch; channel.assertQueue('appointment.events', { durable: true }); })
  .catch(err => console.error('RabbitMQ connection failed:', err.message));

const publish = (event) => channel?.sendToQueue(
  'appointment.events', Buffer.from(JSON.stringify(event)), { persistent: true }
);

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  next();
};

app.get('/appointments/slots',
  query('doctor_id').isUUID(),
  query('date').isISO8601(),
  validate,
  async (req, res, next) => {
    try {
      const { doctor_id, date } = req.query;
      const { rows } = await db.query(
        'SELECT * FROM slots WHERE doctor_id=$1 AND date=$2 AND is_booked=false',
        [doctor_id, date]
      );
      res.json(rows);
    } catch (err) { next(err); }
  }
);

app.post('/appointments',
  doubleCsrfProtection,
  body('patient_id').isUUID(),
  body('doctor_id').isUUID(),
  body('slot_id').isUUID(),
  body('reason').trim().notEmpty().isLength({ max: 500 }),
  validate,
  async (req, res, next) => {
    try {
      const { patient_id, doctor_id, slot_id, reason } = req.body;
      const { rows } = await db.query(
        'INSERT INTO appointments(patient_id, doctor_id, slot_id, reason, status) VALUES($1,$2,$3,$4,$5) RETURNING *',
        [patient_id, doctor_id, slot_id, reason, 'scheduled']
      );
      await db.query('UPDATE slots SET is_booked=true WHERE id=$1', [slot_id]);
      publish({ type: 'APPOINTMENT_BOOKED', data: rows[0] });
      res.status(201).json(rows[0]);
    } catch (err) { next(err); }
  }
);

app.patch('/appointments/:id/cancel',
  doubleCsrfProtection,
  param('id').isUUID(),
  validate,
  async (req, res, next) => {
    try {
      const { rows } = await db.query(
        'UPDATE appointments SET status=$1 WHERE id=$2 RETURNING *',
        ['cancelled', req.params.id]
      );
      if (!rows[0]) return res.status(404).json({ error: 'Appointment not found' });
      publish({ type: 'APPOINTMENT_CANCELLED', data: rows[0] });
      res.json(rows[0]);
    } catch (err) { next(err); }
  }
);

// Global error handler
app.use((err, req, res, _next) => {
  if (err.code === 'EBADCSRFTOKEN') return res.status(403).json({ error: 'Invalid CSRF token' });
  const status = err.status || 500;
  res.status(status).json({ error: status < 500 ? err.message : 'Internal server error' });
});

app.listen(3003, () => console.log('Appointment Service on :3003'));
