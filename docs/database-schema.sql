-- =============================================================================
-- Maihar Nagar Palika Seva - Production PostgreSQL Schema (AWS RDS PostgreSQL 16+)
-- Aligned 1:1 with frontend TypeScript domain types in src/types/index.ts
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. MASTER TABLES: WARDS & COMPLAINT CATEGORIES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS wards (
  id INTEGER PRIMARY KEY,
  name_hi TEXT NOT NULL,
  name_en TEXT NOT NULL,
  center_lat DOUBLE PRECISION NOT NULL,
  center_lng DOUBLE PRECISION NOT NULL,
  councillor_name_hi TEXT,
  councillor_name_en TEXT,
  councillor_phone TEXT,
  supervisor_name_hi TEXT,
  supervisor_name_en TEXT,
  supervisor_phone TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS complaint_categories (
  id TEXT PRIMARY KEY, -- water, handpump, streetlight, sanitation, roads, drainage, cattle, other, app_issue
  sla_hours INTEGER NOT NULL,
  label_hi TEXT NOT NULL,
  label_en TEXT NOT NULL,
  dept_hi TEXT NOT NULL,
  dept_en TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

-- -----------------------------------------------------------------------------
-- 2. CITIZENS & OTP SESSIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS citizens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mobile VARCHAR(10) NOT NULL,
  name TEXT NOT NULL,
  ward_id INTEGER NOT NULL REFERENCES wards(id),
  pin_hash TEXT, -- 4-digit login PIN hash (set during OTP-verified signup)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ -- soft delete for Play Store / App Store account deletion compliance
);

CREATE TABLE IF NOT EXISTS otp_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mobile VARCHAR(10) NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('citizen_login', 'citizen_register', 'citizen_recover', 'officer_reset')),
  otp_hash TEXT,
  provider TEXT NOT NULL DEFAULT 'local',
  external_ref TEXT,
  attempts SMALLINT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_otp_sessions_mobile_created ON otp_sessions (mobile, created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. EMPLOYEES (OFFICERS, FIELD STAFF, CMO, MAYOR, ADMIN)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  emp_code VARCHAR(32) UNIQUE NOT NULL,
  name_hi TEXT NOT NULL,
  name_en TEXT NOT NULL,
  mobile VARCHAR(10) UNIQUE NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('field_staff', 'dept_officer', 'cmo', 'mayor', 'admin')),
  department_id TEXT NOT NULL, -- 'all' or complaint_categories.id
  password_hash TEXT NOT NULL, -- argon2 / bcrypt hash (replaces demo PIN)
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 4. COMPLAINTS & TIMELINE HISTORY
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaints (
  id TEXT PRIMARY KEY, -- Format: MHR-YYYY-XXXX
  citizen_id UUID NOT NULL REFERENCES citizens(id),
  citizen_mobile VARCHAR(10) NOT NULL,
  citizen_name TEXT NOT NULL,
  ward_id INTEGER NOT NULL REFERENCES wards(id),
  category_id TEXT NOT NULL REFERENCES complaint_categories(id),
  landmark TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  description TEXT,
  before_photo_url TEXT, -- Stored in PostgreSQL media_files (/v1/media/:id)
  after_photo_url TEXT,  -- Stored in PostgreSQL media_files (/v1/media/:id)
  status TEXT NOT NULL CHECK (status IN ('Registered', 'Assigned', 'In progress', 'Resolved', 'Closed', 'Reopened')),
  assigned_to UUID REFERENCES employees(id),
  rating SMALLINT CHECK (rating BETWEEN 1 AND 5),
  feedback_comment TEXT,
  reopen_count SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_complaints_citizen_mobile ON complaints (citizen_mobile, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_category_status ON complaints (category_id, status);
CREATE INDEX IF NOT EXISTS idx_complaints_assigned_to ON complaints (assigned_to, status);

CREATE TABLE IF NOT EXISTS complaint_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_employee_id UUID REFERENCES employees(id),
  actor_role TEXT,
  actor_name_hi TEXT,
  actor_name_en TEXT,
  action_en TEXT,
  action_hi TEXT,
  remark TEXT,
  prev_assignee_en TEXT,
  prev_assignee_hi TEXT,
  new_assignee_en TEXT,
  new_assignee_hi TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE complaint_history ADD COLUMN IF NOT EXISTS actor_role TEXT;
ALTER TABLE complaint_history ADD COLUMN IF NOT EXISTS actor_name_hi TEXT;
ALTER TABLE complaint_history ADD COLUMN IF NOT EXISTS actor_name_en TEXT;
ALTER TABLE complaint_history ADD COLUMN IF NOT EXISTS action_en TEXT;
ALTER TABLE complaint_history ADD COLUMN IF NOT EXISTS action_hi TEXT;
ALTER TABLE complaint_history ADD COLUMN IF NOT EXISTS remark TEXT;
ALTER TABLE complaint_history ADD COLUMN IF NOT EXISTS prev_assignee_en TEXT;
ALTER TABLE complaint_history ADD COLUMN IF NOT EXISTS prev_assignee_hi TEXT;
ALTER TABLE complaint_history ADD COLUMN IF NOT EXISTS new_assignee_en TEXT;
ALTER TABLE complaint_history ADD COLUMN IF NOT EXISTS new_assignee_hi TEXT;
CREATE INDEX IF NOT EXISTS idx_complaint_history_cid ON complaint_history (complaint_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_complaint_history_cid_desc ON complaint_history (complaint_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 5. WATER TANKER & JCB BOOKINGS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS water_tanker_bookings (
  id TEXT PRIMARY KEY, -- Format: TNK-YYYY-XXXX
  citizen_id UUID NOT NULL REFERENCES citizens(id),
  citizen_mobile VARCHAR(10) NOT NULL,
  citizen_name TEXT NOT NULL,
  ward_id INTEGER NOT NULL REFERENCES wards(id),
  address TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  capacity_liters INTEGER NOT NULL CHECK (capacity_liters IN (3000, 5000, 10000)),
  purpose TEXT NOT NULL,
  preferred_date DATE NOT NULL,
  preferred_slot TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Requested', 'Approved', 'Dispatched', 'Delivered', 'Cancelled')),
  assigned_driver_name TEXT,
  vehicle_number TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tanker_citizen_mobile ON water_tanker_bookings (citizen_mobile, created_at DESC);

CREATE TABLE IF NOT EXISTS jcb_bookings (
  id TEXT PRIMARY KEY, -- Format: JCB-YYYY-XXXX
  citizen_id UUID NOT NULL REFERENCES citizens(id),
  citizen_mobile VARCHAR(10) NOT NULL,
  citizen_name TEXT NOT NULL,
  ward_id INTEGER NOT NULL REFERENCES wards(id),
  address TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  work_type TEXT NOT NULL,
  duration_hours INTEGER NOT NULL CHECK (duration_hours > 0),
  preferred_date DATE NOT NULL,
  description TEXT,
  status TEXT NOT NULL CHECK (status IN ('Requested', 'Approved', 'Dispatched', 'Completed', 'Cancelled')),
  assigned_operator_name TEXT,
  vehicle_number TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_jcb_citizen_mobile ON jcb_bookings (citizen_mobile, created_at DESC);

-- -----------------------------------------------------------------------------
-- 6. MUNICIPAL WORKS, NEWS, NOTICES & PUBLIC INFO
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS municipal_works (
  id TEXT PRIMARY KEY,
  title_hi TEXT NOT NULL,
  title_en TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('roads', 'sanitation', 'water', 'pilgrim', 'beautification', 'energy')),
  category_label_hi TEXT NOT NULL,
  category_label_en TEXT NOT NULL,
  description_hi TEXT NOT NULL,
  description_en TEXT NOT NULL,
  completion_date TEXT NOT NULL,
  ward_id INTEGER REFERENCES wards(id),
  ward_name_hi TEXT,
  ward_name_en TEXT,
  budget TEXT,
  key_metric_value TEXT,
  key_metric_label_hi TEXT,
  key_metric_label_en TEXT,
  photo_before_url TEXT,
  photo_after_url TEXT,
  photo_url TEXT,
  photos_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status_badge_hi TEXT NOT NULL,
  status_badge_en TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS news_articles (
  id TEXT PRIMARY KEY,
  title_hi TEXT NOT NULL,
  title_en TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('announcement', 'sanitation', 'water', 'temple', 'civic', 'alert')),
  category_label_hi TEXT NOT NULL,
  category_label_en TEXT NOT NULL,
  published_date DATE NOT NULL,
  time_hi TEXT NOT NULL,
  time_en TEXT NOT NULL,
  is_today BOOLEAN NOT NULL DEFAULT FALSE,
  is_breaking BOOLEAN NOT NULL DEFAULT FALSE,
  summary_hi TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  content_hi TEXT NOT NULL,
  content_en TEXT NOT NULL,
  source_dept_hi TEXT NOT NULL,
  source_dept_en TEXT NOT NULL,
  photo_url TEXT,
  photos_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notices (
  id TEXT PRIMARY KEY,
  title_hi TEXT NOT NULL,
  title_en TEXT NOT NULL,
  body_hi TEXT NOT NULL,
  body_en TEXT NOT NULL,
  notice_date DATE NOT NULL,
  department_hi TEXT NOT NULL,
  department_en TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('general', 'navratri', 'tender', 'water')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS temple_live_feed (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  crowd_level TEXT NOT NULL CHECK (crowd_level IN ('low', 'moderate', 'high')),
  wait_time_minutes INTEGER NOT NULL,
  ropeway_status TEXT NOT NULL CHECK (ropeway_status IN ('running', 'paused', 'closed')),
  ropeway_note_hi TEXT NOT NULL,
  ropeway_note_en TEXT NOT NULL,
  stairs_note_hi TEXT NOT NULL,
  stairs_note_en TEXT NOT NULL,
  aarti_timings_json JSONB NOT NULL,
  facilities_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 7. POSTGRESQL BINARY MEDIA & FILE STORAGE (NO S3 REQUIRED)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS media_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  folder TEXT NOT NULL CHECK (folder IN ('complaints', 'works', 'news', 'general')),
  mime_type TEXT NOT NULL,
  file_name TEXT,
  size_bytes INTEGER NOT NULL,
  data BYTEA NOT NULL,
  uploaded_by_type TEXT CHECK (uploaded_by_type IN ('citizen', 'employee')),
  uploaded_by_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_media_files_folder_created ON media_files (folder, created_at DESC);

-- -----------------------------------------------------------------------------
-- 8. NOTIFICATIONS & PUSH DEVICE TOKENS (FCM / APNs)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS device_push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_type TEXT NOT NULL CHECK (user_type IN ('citizen', 'employee')),
  user_id UUID NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
  app_flavor TEXT NOT NULL CHECK (app_flavor IN ('citizen', 'officer')),
  token TEXT NOT NULL UNIQUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_mobile VARCHAR(10),
  target_employee_id UUID REFERENCES employees(id),
  complaint_id TEXT REFERENCES complaints(id),
  title_hi TEXT NOT NULL,
  title_en TEXT NOT NULL,
  body_hi TEXT NOT NULL,
  body_en TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('SMS', 'Push', 'Info')),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_mobile ON notifications (target_mobile, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_employee ON notifications (target_employee_id, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_type TEXT NOT NULL,
  actor_id UUID,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  meta_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
