-- AUTH DB
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('patient','doctor','admin')),
  mfa_secret    TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- PATIENT DB
CREATE TABLE patients (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL,
  name         TEXT NOT NULL,
  dob          DATE,
  phone        TEXT,
  insurance_id TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- APPOINTMENT DB
CREATE TABLE doctors (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL,
  name       TEXT NOT NULL,
  specialty  TEXT
);

CREATE TABLE slots (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id  UUID REFERENCES doctors(id),
  date       DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time   TIME NOT NULL,
  is_booked  BOOLEAN DEFAULT false
);

CREATE TABLE appointments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL,
  doctor_id  UUID REFERENCES doctors(id),
  slot_id    UUID REFERENCES slots(id),
  reason     TEXT,
  status     TEXT CHECK (status IN ('scheduled','completed','cancelled')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- AUDIT LOG (shared / centralized)
CREATE TABLE audit_log (
  id         BIGSERIAL PRIMARY KEY,
  user_id    UUID,
  action     TEXT NOT NULL,
  resource   TEXT NOT NULL,
  ip_address TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
