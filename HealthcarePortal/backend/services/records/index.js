const express = require('express');
const mongoose = require('mongoose');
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

mongoose.connect(process.env.EHR_DB_URL);

const RecordSchema = new mongoose.Schema({
  patientId:    { type: String, required: true, index: true },
  doctorId:     { type: String, required: true },
  type:         { type: String, enum: ['visit', 'lab', 'prescription', 'imaging'], required: true },
  date:         { type: Date, default: Date.now },
  diagnosis:    String,
  notes:        String,
  attachments:  [String],
  prescriptions:[{ drug: String, dose: String, duration: String }],
}, { timestamps: true });

const Record = mongoose.model('Record', RecordSchema);

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  next();
};

// Strict ObjectId validator — prevents NoSQL injection via _id field
const objectIdParam = (field) => param(field).custom(v => {
  if (!mongoose.Types.ObjectId.isValid(v)) throw new Error(`Invalid ${field}`);
  return true;
});

app.get('/records/:patientId',
  param('patientId').isUUID(),
  validate,
  async (req, res, next) => {
    try {
      const patientId = String(req.params.patientId);
      const records = await Record.find({ patientId }).sort('-date').lean();
      res.json(records);
    } catch (err) { next(err); }
  }
);

app.post('/records',
  doubleCsrfProtection,
  body('patientId').isUUID(),
  body('doctorId').isUUID(),
  body('type').isIn(['visit', 'lab', 'prescription', 'imaging']),
  body('diagnosis').optional().trim().isLength({ max: 1000 }),
  body('notes').optional().trim().isLength({ max: 2000 }),
  validate,
  async (req, res, next) => {
    try {
      const { patientId, doctorId, type, diagnosis, notes, prescriptions } = req.body;
      const record = await Record.create({
        patientId: String(patientId),
        doctorId:  String(doctorId),
        type, diagnosis, notes, prescriptions,
      });
      res.status(201).json(record);
    } catch (err) { next(err); }
  }
);

app.get('/records/:patientId/:id',
  param('patientId').isUUID(),
  objectIdParam('id'),
  validate,
  async (req, res, next) => {
    try {
      const patientId = String(req.params.patientId);
      const _id = new mongoose.Types.ObjectId(req.params.id);
      const record = await Record.findOne({ _id, patientId }).lean();
      record ? res.json(record) : res.status(404).json({ error: 'Not found' });
    } catch (err) { next(err); }
  }
);

// Global error handler
app.use((err, req, res, _next) => {
  if (err.code === 'EBADCSRFTOKEN') return res.status(403).json({ error: 'Invalid CSRF token' });
  const status = err.status || 500;
  res.status(status).json({ error: status < 500 ? err.message : 'Internal server error' });
});

app.listen(3004, () => console.log('EHR Service on :3004'));
