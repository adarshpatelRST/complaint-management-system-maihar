-- =============================================================================
-- Maihar Nagar Palika Seva - AWS Amplify Gen 3 PostgREST RPC & Security Layer
-- Runs directly on Amplify PostgreSQL (exposed via /rest/rpc/<fn> with apikey)
-- No separate Express server required; works identically for Web, Android & iOS.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. SERVER-CONTROLLED SETTINGS & SESSION STORE (Private - Never granted to anon)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  otp_bypass_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  otp_bypass_code TEXT NOT NULL DEFAULT '123456',
  otp_server_secret TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS otp_server_secret TEXT;

INSERT INTO app_settings (id, otp_bypass_enabled, otp_bypass_code, otp_server_secret)
VALUES (1, TRUE, '123456', encode(gen_random_bytes(32), 'hex'))
ON CONFLICT (id) DO UPDATE
SET otp_server_secret = COALESCE(app_settings.otp_server_secret, encode(gen_random_bytes(32), 'hex'));

CREATE TABLE IF NOT EXISTS app_sessions (
  token TEXT PRIMARY KEY,
  user_type TEXT NOT NULL CHECK (user_type IN ('citizen', 'employee')),
  user_id UUID NOT NULL,
  mobile VARCHAR(10) NOT NULL,
  emp_code VARCHAR(32),
  role TEXT,
  department_id TEXT,
  name TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_app_sessions_user ON app_sessions (user_id, expires_at DESC);

-- Ensure citizens has pin_hash, partial unique mobile index for active accounts,
-- and 'citizen_recover' OTP purpose on already-initialized databases.
DO $$
DECLARE
  v_con RECORD;
  v_idx RECORD;
BEGIN
  IF to_regclass('public.citizens') IS NOT NULL THEN
    ALTER TABLE citizens ADD COLUMN IF NOT EXISTS pin_hash TEXT;
    ALTER TABLE citizens DROP CONSTRAINT IF EXISTS citizens_mobile_key;
    FOR v_con IN
      SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
      WHERE nsp.nspname = 'public'
        AND rel.relname = 'citizens'
        AND con.contype = 'u'
        AND array_length(con.conkey, 1) = 1
        AND EXISTS (
          SELECT 1 FROM pg_attribute att
          WHERE att.attrelid = rel.oid AND att.attnum = con.conkey[1] AND att.attname = 'mobile'
        )
    LOOP
      EXECUTE format('ALTER TABLE public.citizens DROP CONSTRAINT IF EXISTS %I', v_con.conname);
    END LOOP;

    FOR v_idx IN
      SELECT idx.relname AS index_name
      FROM pg_index i
      JOIN pg_class tbl ON tbl.oid = i.indrelid
      JOIN pg_class idx ON idx.oid = i.indexrelid
      JOIN pg_namespace nsp ON nsp.oid = tbl.relnamespace
      WHERE nsp.nspname = 'public'
        AND tbl.relname = 'citizens'
        AND i.indisunique
        AND i.indpred IS NULL
        AND i.indnatts = 1
        AND EXISTS (
          SELECT 1 FROM pg_attribute att
          WHERE att.attrelid = tbl.oid AND att.attnum = i.indkey[0] AND att.attname = 'mobile'
        )
    LOOP
      EXECUTE format('DROP INDEX IF EXISTS public.%I', v_idx.index_name);
    END LOOP;

    DROP INDEX IF EXISTS public.idx_citizens_mobile_active;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_citizens_active_mobile
      ON citizens (mobile)
      WHERE deleted_at IS NULL;
  END IF;

  IF to_regclass('public.otp_sessions') IS NOT NULL THEN
    ALTER TABLE otp_sessions DROP CONSTRAINT IF EXISTS otp_sessions_purpose_check;
    ALTER TABLE otp_sessions
      ADD CONSTRAINT otp_sessions_purpose_check
      CHECK (purpose IN ('citizen_login', 'citizen_register', 'citizen_recover', 'officer_reset'));
    ALTER TABLE otp_sessions ALTER COLUMN otp_hash DROP NOT NULL;
    ALTER TABLE otp_sessions ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'local';
    ALTER TABLE otp_sessions ADD COLUMN IF NOT EXISTS external_ref TEXT;
  END IF;
END $$;

-- Ensure news_articles allows 'alert' category and works/news have photos_json column on existing DBs.
DO $$
BEGIN
  IF to_regclass('public.news_articles') IS NOT NULL THEN
    ALTER TABLE news_articles DROP CONSTRAINT IF EXISTS news_articles_category_check;
    ALTER TABLE news_articles
      ADD CONSTRAINT news_articles_category_check
      CHECK (category IN ('announcement', 'sanitation', 'water', 'temple', 'civic', 'alert'));
    ALTER TABLE news_articles ADD COLUMN IF NOT EXISTS photos_json JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;
  IF to_regclass('public.municipal_works') IS NOT NULL THEN
    ALTER TABLE municipal_works ADD COLUMN IF NOT EXISTS photos_json JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;
  IF to_regclass('public.notifications') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_notifications_employee ON notifications (target_employee_id, created_at DESC);
  END IF;
  IF to_regclass('public.complaint_history') IS NOT NULL THEN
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
    CREATE INDEX IF NOT EXISTS idx_complaint_history_cid_desc ON complaint_history (complaint_id, created_at DESC);
  END IF;
END $$;

-- Lock down direct table access from PostgREST anon/authenticated roles so all
-- access goes through audited SECURITY DEFINER RPCs below.
DO $$
DECLARE
  r TEXT;
  tbl TEXT;
  tables TEXT[] := ARRAY[
    'app_settings', 'app_sessions', 'wards', 'complaint_categories', 'citizens',
    'otp_sessions', 'employees', 'complaints', 'complaint_history',
    'water_tanker_bookings', 'jcb_bookings', 'municipal_works', 'news_articles',
    'notices', 'temple_live_feed', 'media_files', 'device_push_tokens',
    'notifications', 'audit_logs'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', tbl);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', tbl, r);
      END IF;
    END LOOP;
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 2. INTERNAL SESSION & AUTH HELPERS (Not callable directly by anon)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._app_create_session(
  p_user_type TEXT,
  p_user_id UUID,
  p_mobile TEXT,
  p_emp_code TEXT,
  p_role TEXT,
  p_department_id TEXT,
  p_name TEXT
) RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token TEXT;
BEGIN
  v_token := encode(gen_random_bytes(32), 'hex');
  INSERT INTO app_sessions (token, user_type, user_id, mobile, emp_code, role, department_id, name, expires_at)
  VALUES (v_token, p_user_type, p_user_id, p_mobile, p_emp_code, p_role, p_department_id, p_name, NOW() + INTERVAL '30 days');
  RETURN v_token;
END;
$$;

CREATE OR REPLACE FUNCTION public._app_get_session(p_token TEXT)
RETURNS app_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) < 16 THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT * INTO v_sess
  FROM app_sessions
  WHERE token = trim(p_token) AND expires_at > NOW();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or expired session' USING ERRCODE = '28000';
  END IF;

  RETURN v_sess;
END;
$$;

CREATE OR REPLACE FUNCTION public._app_require_citizen(p_token TEXT)
RETURNS app_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  v_sess := public._app_get_session(p_token);
  IF v_sess.user_type <> 'citizen' THEN
    RAISE EXCEPTION 'Citizen access required' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM citizens WHERE id = v_sess.user_id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Citizen account not found or deleted' USING ERRCODE = '28000';
  END IF;
  RETURN v_sess;
END;
$$;

CREATE OR REPLACE FUNCTION public._app_require_employee(p_token TEXT, p_roles TEXT[] DEFAULT NULL)
RETURNS app_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_active BOOLEAN;
  v_role TEXT;
  v_dept TEXT;
BEGIN
  v_sess := public._app_get_session(p_token);
  IF v_sess.user_type <> 'employee' THEN
    RAISE EXCEPTION 'Employee access required' USING ERRCODE = '42501';
  END IF;

  SELECT active, role, department_id INTO v_active, v_role, v_dept
  FROM employees WHERE id = v_sess.user_id;

  IF NOT FOUND OR v_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Employee account inactive or not found' USING ERRCODE = '42501';
  END IF;

  v_sess.role := v_role;
  v_sess.department_id := v_dept;

  IF p_roles IS NOT NULL AND NOT (v_role = ANY(p_roles)) THEN
    RAISE EXCEPTION 'Insufficient role permissions' USING ERRCODE = '42501';
  END IF;

  RETURN v_sess;
END;
$$;

CREATE OR REPLACE FUNCTION public._app_complaint_history_json(p_complaint_id TEXT)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT jsonb_agg(
       jsonb_build_object(
         'id', h.id,
         'time', h.created_at,
         'status', h.status,
         'note', h.note,
         'by', COALESCE(NULLIF(h.actor_name, ''), NULLIF(h.actor_name_en, ''), NULLIF(h.actor_name_hi, ''), e.name_en, 'User'),
         'byHi', COALESCE(NULLIF(h.actor_name_hi, ''), e.name_hi, NULLIF(h.actor_name, '')),
         'byEn', COALESCE(NULLIF(h.actor_name_en, ''), e.name_en, NULLIF(h.actor_name, '')),
         'actorRole', COALESCE(
           NULLIF(h.actor_role, ''),
           e.role,
           CASE
             WHEN h.status IN ('Registered', 'Closed', 'Reopened') THEN 'citizen'
             WHEN h.status IN ('In progress', 'Resolved') THEN 'field_staff'
             ELSE 'dept_officer'
           END
         ),
         'actorEmployeeId', h.actor_employee_id,
         'action', COALESCE(
           NULLIF(h.action_en, ''),
           CASE h.status
             WHEN 'Registered' THEN 'Complaint Registered'
             WHEN 'Assigned' THEN 'Assigned'
             WHEN 'In progress' THEN 'Work Started'
             WHEN 'Resolved' THEN 'Marked Resolved'
             WHEN 'Closed' THEN 'Rated & Closed'
             WHEN 'Reopened' THEN 'Complaint Reopened'
             ELSE h.status
           END
         ),
         'actionHi', COALESCE(
           NULLIF(h.action_hi, ''),
           CASE h.status
             WHEN 'Registered' THEN 'शिकायत दर्ज'
             WHEN 'Assigned' THEN 'सौंपी गई (Assigned)'
             WHEN 'In progress' THEN 'कार्य प्रारंभ'
             WHEN 'Resolved' THEN 'निराकरण पूर्ण'
             WHEN 'Closed' THEN 'रेटिंग व बंद'
             WHEN 'Reopened' THEN 'शिकायत पुनः खोली गई'
             ELSE h.status
           END
         ),
         'remark', NULLIF(h.remark, ''),
         'prevAssignee', NULLIF(h.prev_assignee_en, ''),
         'prevAssigneeHi', NULLIF(h.prev_assignee_hi, ''),
         'newAssignee', NULLIF(h.new_assignee_en, ''),
         'newAssigneeHi', NULLIF(h.new_assignee_hi, '')
       )
       ORDER BY h.created_at ASC, h.id ASC
     )
     FROM complaint_history h
     LEFT JOIN employees e ON e.id = h.actor_employee_id
     WHERE h.complaint_id = p_complaint_id),
    '[]'::jsonb
  );
$$;

DROP FUNCTION IF EXISTS public._app_log_complaint_activity(text,text,text,text,uuid,text,text,text,text);
CREATE OR REPLACE FUNCTION public._app_log_complaint_activity(
  p_complaint_id TEXT,
  p_status TEXT,
  p_note TEXT,
  p_actor_name TEXT,
  p_actor_employee_id UUID DEFAULT NULL,
  p_actor_role TEXT DEFAULT NULL,
  p_action_en TEXT DEFAULT NULL,
  p_action_hi TEXT DEFAULT NULL,
  p_remark TEXT DEFAULT NULL,
  p_prev_assignee_en TEXT DEFAULT NULL,
  p_prev_assignee_hi TEXT DEFAULT NULL,
  p_new_assignee_en TEXT DEFAULT NULL,
  p_new_assignee_hi TEXT DEFAULT NULL
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_emp employees%ROWTYPE;
  v_name TEXT := NULLIF(trim(COALESCE(p_actor_name, '')), '');
  v_name_hi TEXT;
  v_name_en TEXT;
  v_role TEXT := NULLIF(trim(COALESCE(p_actor_role, '')), '');
  v_remark TEXT := NULLIF(trim(COALESCE(p_remark, '')), '');
BEGIN
  IF p_actor_employee_id IS NOT NULL THEN
    SELECT * INTO v_emp FROM employees WHERE id = p_actor_employee_id;
    IF FOUND THEN
      v_name_hi := COALESCE(NULLIF(v_emp.name_hi, ''), v_emp.name_en, v_emp.emp_code);
      v_name_en := COALESCE(NULLIF(v_emp.name_en, ''), v_emp.name_hi, v_emp.emp_code);
      v_name := COALESCE(v_name_en, v_name_hi, v_name);
      v_role := COALESCE(v_role, v_emp.role);
    END IF;
  END IF;

  v_name := COALESCE(v_name, 'User');
  v_name_hi := COALESCE(v_name_hi, v_name);
  v_name_en := COALESCE(v_name_en, v_name);
  v_role := COALESCE(v_role, CASE WHEN p_actor_employee_id IS NULL THEN 'citizen' ELSE 'dept_officer' END);

  INSERT INTO complaint_history (
    complaint_id, status, note, actor_name, actor_employee_id,
    actor_role, actor_name_hi, actor_name_en, action_en, action_hi, remark,
    prev_assignee_en, prev_assignee_hi, new_assignee_en, new_assignee_hi, created_at
  ) VALUES (
    p_complaint_id, p_status, p_note, v_name, p_actor_employee_id,
    v_role, v_name_hi, v_name_en, p_action_en, p_action_hi, v_remark,
    NULLIF(trim(COALESCE(p_prev_assignee_en, '')), ''),
    NULLIF(trim(COALESCE(p_prev_assignee_hi, '')), ''),
    NULLIF(trim(COALESCE(p_new_assignee_en, '')), ''),
    NULLIF(trim(COALESCE(p_new_assignee_hi, '')), ''),
    clock_timestamp()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public._app_notify_request_stakeholders(
  p_complaint_id TEXT,
  p_citizen_mobile TEXT,
  p_category_id TEXT,
  p_assigned_to UUID,
  p_extra_employee_id UUID,
  p_actor_type TEXT,
  p_actor_mobile TEXT,
  p_actor_employee_id UUID,
  p_title_hi TEXT,
  p_title_en TEXT,
  p_body_hi TEXT,
  p_body_en TEXT,
  p_channel TEXT DEFAULT 'Push'
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_safe_channel TEXT := CASE WHEN p_channel IN ('SMS', 'Push', 'Info') THEN p_channel ELSE 'Push' END;
  v_emp_id UUID;
BEGIN
  -- 1. Citizen connected to this request (unless Citizen performed the action)
  IF p_citizen_mobile IS NOT NULL
     AND length(trim(p_citizen_mobile)) > 0
     AND NOT (p_actor_type = 'citizen' AND COALESCE(p_actor_mobile, '') = p_citizen_mobile)
  THEN
    INSERT INTO notifications (
      target_mobile, target_employee_id, complaint_id,
      title_hi, title_en, body_hi, body_en, channel
    ) VALUES (
      p_citizen_mobile, NULL, p_complaint_id,
      p_title_hi, p_title_en, p_body_hi, p_body_en, v_safe_channel
    );
  END IF;

  -- 2. Connected active employees (CMO, Mayor, Admin, matching Dept Supervisor, assigned Staff)
  --    strictly excluding the actor performing the action.
  FOR v_emp_id IN
    SELECT DISTINCT e.id
    FROM employees e
    WHERE e.active IS TRUE
      AND NOT (p_actor_type = 'employee' AND p_actor_employee_id IS NOT NULL AND e.id = p_actor_employee_id)
      AND (
        e.role IN ('cmo', 'mayor', 'admin')
        OR (
          e.role = 'dept_officer'
          AND (
            e.department_id = 'all'
            OR e.department_id = p_category_id
            OR (e.department_id = 'water' AND p_category_id = 'handpump')
          )
        )
        OR (p_assigned_to IS NOT NULL AND e.id = p_assigned_to)
        OR (p_extra_employee_id IS NOT NULL AND e.id = p_extra_employee_id)
      )
  LOOP
    INSERT INTO notifications (
      target_mobile, target_employee_id, complaint_id,
      title_hi, title_en, body_hi, body_en, channel
    ) VALUES (
      NULL, v_emp_id, p_complaint_id,
      p_title_hi, p_title_en, p_body_hi, p_body_en, v_safe_channel
    );
  END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. PUBLIC BOOTSTRAP & FEEDS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_public_bootstrap()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_wards JSONB;
  v_cats JSONB;
  v_notices JSONB;
  v_temple JSONB;
BEGIN
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id, 'nameHi', name_hi, 'nameEn', name_en, 'lat', center_lat, 'lng', center_lng
  ) ORDER BY id), '[]'::jsonb) INTO v_wards
  FROM wards WHERE active = TRUE;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id, 'slaHours', sla_hours, 'labelHi', label_hi, 'labelEn', label_en, 'deptHi', dept_hi, 'deptEn', dept_en
  )), '[]'::jsonb) INTO v_cats
  FROM complaint_categories WHERE active = TRUE;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id,
    'type', CASE WHEN type = 'general' THEN 'notice' ELSE type END,
    'titleHi', title_hi,
    'titleEn', title_en,
    'bodyHi', body_hi,
    'bodyEn', body_en,
    'date', notice_date::text,
    'refNo', COALESCE(NULLIF(department_en, ''), 'MNP/2026')
  ) ORDER BY notice_date DESC, created_at DESC), '[]'::jsonb) INTO v_notices
  FROM (SELECT * FROM notices ORDER BY notice_date DESC, created_at DESC LIMIT 20) n;

  SELECT CASE
    WHEN jsonb_array_length(aarti_timings_json) > 0 THEN jsonb_build_object(
      'crowdLevel', CASE WHEN crowd_level = 'moderate' THEN 'medium' ELSE crowd_level END,
      'ropewayStatusHi', ropeway_note_hi,
      'ropewayStatusEn', ropeway_note_en,
      'stairsNoteHi', stairs_note_hi,
      'stairsNoteEn', stairs_note_en,
      'toiletsWaterNoteHi', COALESCE(facilities_json->>'toiletsWaterNoteHi', 'परिसर में स्वच्छ पेयजल व शौचालय उपलब्ध।'),
      'toiletsWaterNoteEn', COALESCE(facilities_json->>'toiletsWaterNoteEn', 'Clean drinking water and toilets available.'),
      'parkingZones', COALESCE(facilities_json->'parkingZones', '[]'::jsonb),
      'darshanTimings', aarti_timings_json,
      'updatedAt', updated_at
    )
    ELSE NULL
  END INTO v_temple
  FROM temple_live_feed WHERE id = 1;

  RETURN jsonb_build_object(
    'wards', v_wards,
    'categories', v_cats,
    'notices', v_notices,
    'templeFeed', v_temple
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_public_works()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_works JSONB;
BEGIN
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id,
    'titleHi', title_hi,
    'titleEn', title_en,
    'category', category,
    'categoryLabelHi', category_label_hi,
    'categoryLabelEn', category_label_en,
    'descriptionHi', description_hi,
    'descriptionEn', description_en,
    'completionDate', completion_date,
    'ward', ward_id,
    'wardNameHi', ward_name_hi,
    'wardNameEn', ward_name_en,
    'budget', budget,
    'keyMetric', CASE WHEN key_metric_value IS NOT NULL THEN jsonb_build_object(
      'value', key_metric_value, 'labelHi', key_metric_label_hi, 'labelEn', key_metric_label_en
    ) ELSE NULL END,
    'photoBefore', photo_before_url,
    'photoAfter', photo_after_url,
    'photo', photo_url,
    'photos', COALESCE(photos_json, '[]'::jsonb),
    'statusBadgeHi', status_badge_hi,
    'statusBadgeEn', status_badge_en,
    'createdAt', created_at
  ) ORDER BY sort_order ASC, created_at DESC), '[]'::jsonb) INTO v_works
  FROM municipal_works;

  RETURN jsonb_build_object('works', v_works);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_public_news()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_news JSONB;
BEGIN
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id,
    'titleHi', title_hi,
    'titleEn', title_en,
    'category', category,
    'categoryLabelHi', category_label_hi,
    'categoryLabelEn', category_label_en,
    'date', published_date::text,
    'timeHi', time_hi,
    'timeEn', time_en,
    'isToday', is_today,
    'isBreaking', is_breaking,
    'summaryHi', summary_hi,
    'summaryEn', summary_en,
    'contentHi', content_hi,
    'contentEn', content_en,
    'sourceDeptHi', source_dept_hi,
    'sourceDeptEn', source_dept_en,
    'photo', photo_url,
    'photos', COALESCE(photos_json, '[]'::jsonb),
    'createdAt', created_at,
    'updatedAt', updated_at
  ) ORDER BY is_breaking DESC, published_date DESC, created_at DESC), '[]'::jsonb) INTO v_news
  FROM news_articles;

  RETURN jsonb_build_object('news', v_news);
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. POSTGRESQL MEDIA STORAGE (BYTEA in media_files)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_upload_media(
  p_token TEXT,
  p_folder TEXT,
  p_mime_type TEXT,
  p_file_name TEXT,
  p_data_base64 TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_clean_b64 TEXT;
  v_bytes BYTEA;
  v_size INTEGER;
  v_id UUID;
  v_folder TEXT;
  v_mime TEXT;
BEGIN
  v_sess := public._app_get_session(p_token);

  v_folder := CASE WHEN p_folder IN ('complaints', 'works', 'news', 'general') THEN p_folder ELSE 'general' END;
  v_mime := CASE WHEN p_mime_type IN ('image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf') THEN p_mime_type ELSE 'image/jpeg' END;

  v_clean_b64 := regexp_replace(COALESCE(p_data_base64, ''), '^data:[^;]+;base64,', '');
  v_bytes := decode(v_clean_b64, 'base64');
  v_size := octet_length(v_bytes);

  IF v_size <= 0 THEN
    RAISE EXCEPTION 'Empty file payload' USING ERRCODE = '22023';
  END IF;
  IF v_size > 5 * 1024 * 1024 THEN
    RAISE EXCEPTION 'File exceeds 5 MB limit' USING ERRCODE = '22023';
  END IF;

  INSERT INTO media_files (folder, mime_type, file_name, size_bytes, data, uploaded_by_type, uploaded_by_id)
  VALUES (v_folder, v_mime, left(COALESCE(p_file_name, 'upload.jpg'), 200), v_size, v_bytes, v_sess.user_type, v_sess.user_id)
  RETURNING id INTO v_id;

  RETURN jsonb_build_object(
    'id', v_id,
    'url', 'pgmedia://' || v_id::text,
    'sizeBytes', v_size
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_get_media_batch(p_ids UUID[])
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_items JSONB;
BEGIN
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id,
    'mimeType', mime_type,
    'dataUrl', 'data:' || mime_type || ';base64,' || replace(encode(data, 'base64'), E'\n', '')
  )), '[]'::jsonb) INTO v_items
  FROM media_files
  WHERE id = ANY(p_ids);

  RETURN jsonb_build_object('items', v_items);
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. AUTHENTICATION (Citizen Signup OTP + PIN Login & Officer Password Auth)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_citizen_otp_send(
  p_mobile TEXT,
  p_purpose TEXT DEFAULT 'citizen_register'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mobile TEXT;
  v_purpose TEXT;
  v_bypass BOOLEAN;
  v_code TEXT;
  v_pin_hash TEXT;
  v_active_found BOOLEAN := FALSE;
  v_deleted_found BOOLEAN := FALSE;
BEGIN
  v_mobile := regexp_replace(COALESCE(p_mobile, ''), '\D', '', 'g');
  IF v_mobile !~ '^[6-9]\d{9}$' THEN
    RAISE EXCEPTION 'Valid 10-digit Indian mobile number required' USING ERRCODE = '22023';
  END IF;

  v_purpose := COALESCE(NULLIF(trim(p_purpose), ''), 'citizen_register');
  IF v_purpose NOT IN ('citizen_register', 'citizen_recover') THEN
    RAISE EXCEPTION 'Login uses your 4-digit PIN. OTP is only used during sign up or account recovery.' USING ERRCODE = '22023';
  END IF;

  SELECT pin_hash INTO v_pin_hash FROM citizens WHERE mobile = v_mobile AND deleted_at IS NULL LIMIT 1;
  v_active_found := FOUND;

  IF v_purpose = 'citizen_register' THEN
    IF v_active_found AND v_pin_hash IS NOT NULL THEN
      RAISE EXCEPTION 'This mobile number is already registered. Please login with your PIN.' USING ERRCODE = '23505';
    END IF;
  ELSE
    IF v_active_found AND v_pin_hash IS NOT NULL THEN
      RAISE EXCEPTION 'This mobile number already has an active account. Please login with your PIN.' USING ERRCODE = '23505';
    END IF;
    SELECT EXISTS (SELECT 1 FROM citizens WHERE mobile = v_mobile AND deleted_at IS NOT NULL)
      INTO v_deleted_found;
    IF NOT v_deleted_found THEN
      RAISE EXCEPTION 'No deleted account found for this mobile number. Please sign up first.' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  SELECT otp_bypass_enabled, otp_bypass_code INTO v_bypass, v_code
  FROM app_settings WHERE id = 1;

  IF COALESCE(v_bypass, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', TRUE,
      'provider', 'bypass',
      'expiresInSeconds', 300,
      'devOtp', v_code
    );
  END IF;

  RAISE EXCEPTION 'Live SMS OTP provider not configured yet' USING ERRCODE = '0A000';
END;
$$;

DROP FUNCTION IF EXISTS public.rpc_citizen_otp_verify(text, text, text, integer);
DROP FUNCTION IF EXISTS public.rpc_citizen_otp_verify(text, text, text, integer, text);

CREATE OR REPLACE FUNCTION public.rpc_citizen_otp_verify(
  p_mobile TEXT,
  p_otp TEXT,
  p_name TEXT DEFAULT NULL,
  p_ward_id INTEGER DEFAULT NULL,
  p_pin TEXT DEFAULT NULL,
  p_purpose TEXT DEFAULT 'citizen_register'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mobile TEXT;
  v_purpose TEXT;
  v_pin TEXT;
  v_bypass BOOLEAN;
  v_code TEXT;
  v_citizen citizens%ROWTYPE;
  v_recovered BOOLEAN := FALSE;
  v_token TEXT;
  v_sess_rec otp_sessions%ROWTYPE;
BEGIN
  v_mobile := regexp_replace(COALESCE(p_mobile, ''), '\D', '', 'g');
  IF v_mobile !~ '^[6-9]\d{9}$' THEN
    RAISE EXCEPTION 'Valid 10-digit Indian mobile number required' USING ERRCODE = '22023';
  END IF;

  v_purpose := COALESCE(NULLIF(trim(COALESCE(p_purpose, '')), ''), 'citizen_register');
  IF v_purpose NOT IN ('citizen_register', 'citizen_recover') THEN
    RAISE EXCEPTION 'Invalid OTP verification purpose.' USING ERRCODE = '22023';
  END IF;

  v_pin := trim(COALESCE(p_pin, ''));
  IF v_purpose = 'citizen_register' AND v_pin !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Please set a valid 4-digit PIN.' USING ERRCODE = '22023';
  END IF;
  IF v_pin <> '' AND v_pin !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Please set a valid 4-digit PIN.' USING ERRCODE = '22023';
  END IF;

  SELECT otp_bypass_enabled, otp_bypass_code INTO v_bypass, v_code
  FROM app_settings WHERE id = 1;

  IF COALESCE(v_bypass, FALSE) AND trim(COALESCE(p_otp, '')) = v_code THEN
    -- Accepted via server-controlled QA/Pre-prod OTP bypass
    NULL;
  ELSE
    SELECT * INTO v_sess_rec
    FROM otp_sessions
    WHERE mobile = v_mobile AND verified_at IS NULL AND expires_at > NOW()
    ORDER BY created_at DESC LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Incorrect or expired OTP' USING ERRCODE = '28000';
    END IF;

    IF crypt(trim(COALESCE(p_otp, '')), v_sess_rec.otp_hash) <> v_sess_rec.otp_hash THEN
      UPDATE otp_sessions SET attempts = attempts + 1 WHERE id = v_sess_rec.id;
      RAISE EXCEPTION 'Incorrect OTP' USING ERRCODE = '28000';
    END IF;

    UPDATE otp_sessions SET verified_at = NOW() WHERE id = v_sess_rec.id;
  END IF;

  SELECT * INTO v_citizen FROM citizens WHERE mobile = v_mobile AND deleted_at IS NULL;

  IF v_purpose = 'citizen_recover' THEN
    IF FOUND AND v_citizen.pin_hash IS NOT NULL THEN
      RAISE EXCEPTION 'This mobile number already has an active account. Please login with your PIN.' USING ERRCODE = '23505';
    END IF;

    SELECT * INTO v_citizen
    FROM citizens
    WHERE mobile = v_mobile AND deleted_at IS NOT NULL
    ORDER BY deleted_at DESC NULLS LAST, updated_at DESC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'No deleted account found for this mobile number. Please sign up first.' USING ERRCODE = 'P0002';
    END IF;

    IF v_pin = '' AND v_citizen.pin_hash IS NULL THEN
      RAISE EXCEPTION 'Please set a valid 4-digit PIN.' USING ERRCODE = '22023';
    END IF;

    UPDATE citizens
    SET deleted_at = NULL,
        pin_hash = COALESCE(
          CASE WHEN v_pin <> '' THEN crypt(v_pin, gen_salt('bf', 10)) ELSE NULL END,
          pin_hash
        ),
        updated_at = NOW()
    WHERE id = v_citizen.id
    RETURNING * INTO v_citizen;

    v_recovered := TRUE;
  ELSIF FOUND THEN
    IF v_citizen.pin_hash IS NOT NULL THEN
      RAISE EXCEPTION 'This mobile number is already registered. Please login with your PIN.' USING ERRCODE = '23505';
    END IF;

    UPDATE citizens
    SET name = COALESCE(NULLIF(trim(COALESCE(p_name, '')), ''), name),
        ward_id = COALESCE(p_ward_id, ward_id),
        pin_hash = crypt(v_pin, gen_salt('bf', 10)),
        updated_at = NOW()
    WHERE id = v_citizen.id
    RETURNING * INTO v_citizen;
  ELSE
    IF p_name IS NULL OR length(trim(p_name)) < 2 OR p_ward_id IS NULL THEN
      RAISE EXCEPTION 'Name and ward are required to complete sign up.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO citizens (mobile, name, ward_id, pin_hash)
    VALUES (v_mobile, trim(p_name), p_ward_id, crypt(v_pin, gen_salt('bf', 10)))
    RETURNING * INTO v_citizen;
  END IF;

  v_token := public._app_create_session('citizen', v_citizen.id, v_citizen.mobile, NULL, NULL, NULL, v_citizen.name);

  RETURN jsonb_build_object(
    'accessToken', v_token,
    'refreshToken', v_token,
    'recovered', v_recovered,
    'citizen', jsonb_build_object(
      'id', v_citizen.id,
      'mobile', v_citizen.mobile,
      'name', v_citizen.name,
      'ward', v_citizen.ward_id,
      'isAuthenticated', TRUE
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public._app_require_otp_server(p_server_secret TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_expected TEXT;
BEGIN
  SELECT otp_server_secret INTO v_expected FROM app_settings WHERE id = 1;
  IF v_expected IS NULL OR length(trim(COALESCE(p_server_secret, ''))) < 16 OR trim(p_server_secret) <> v_expected THEN
    RAISE EXCEPTION 'Unauthorized OTP server call' USING ERRCODE = '28000';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_otp_mc_prepare(
  p_mobile TEXT,
  p_purpose TEXT DEFAULT 'citizen_register',
  p_server_secret TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mobile TEXT;
  v_purpose TEXT;
  v_pin_hash TEXT;
  v_active_found BOOLEAN := FALSE;
  v_deleted_found BOOLEAN := FALSE;
  v_recent_count INTEGER := 0;
  v_bypass BOOLEAN := FALSE;
  v_code TEXT;
BEGIN
  PERFORM public._app_require_otp_server(p_server_secret);

  v_mobile := regexp_replace(COALESCE(p_mobile, ''), '\D', '', 'g');
  IF v_mobile !~ '^[6-9]\d{9}$' THEN
    RAISE EXCEPTION 'Valid 10-digit Indian mobile number required' USING ERRCODE = '22023';
  END IF;

  v_purpose := COALESCE(NULLIF(trim(COALESCE(p_purpose, '')), ''), 'citizen_register');
  IF v_purpose NOT IN ('citizen_register', 'citizen_recover') THEN
    RAISE EXCEPTION 'Login uses your 4-digit PIN. OTP is only used during sign up or account recovery.' USING ERRCODE = '22023';
  END IF;

  SELECT pin_hash INTO v_pin_hash FROM citizens WHERE mobile = v_mobile AND deleted_at IS NULL LIMIT 1;
  v_active_found := FOUND;

  IF v_purpose = 'citizen_register' THEN
    IF v_active_found AND v_pin_hash IS NOT NULL THEN
      RAISE EXCEPTION 'This mobile number is already registered. Please login with your PIN.' USING ERRCODE = '23505';
    END IF;
  ELSE
    IF v_active_found AND v_pin_hash IS NOT NULL THEN
      RAISE EXCEPTION 'This mobile number already has an active account. Please login with your PIN.' USING ERRCODE = '23505';
    END IF;
    SELECT EXISTS (SELECT 1 FROM citizens WHERE mobile = v_mobile AND deleted_at IS NOT NULL)
      INTO v_deleted_found;
    IF NOT v_deleted_found THEN
      RAISE EXCEPTION 'No deleted account found for this mobile number. Please sign up first.' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  SELECT otp_bypass_enabled, otp_bypass_code INTO v_bypass, v_code
  FROM app_settings WHERE id = 1;

  IF COALESCE(v_bypass, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', TRUE,
      'bypass', TRUE,
      'devOtp', v_code
    );
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_recent_count
  FROM otp_sessions
  WHERE mobile = v_mobile AND created_at > NOW() - INTERVAL '10 minutes';

  IF v_recent_count >= 3 THEN
    RAISE EXCEPTION 'Too many OTP requests. Please wait 10 minutes.' USING ERRCODE = '42900';
  END IF;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'bypass', FALSE
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_otp_mc_record(
  p_mobile TEXT,
  p_purpose TEXT,
  p_verification_id TEXT,
  p_server_secret TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mobile TEXT;
  v_purpose TEXT;
  v_id UUID;
BEGIN
  PERFORM public._app_require_otp_server(p_server_secret);

  v_mobile := regexp_replace(COALESCE(p_mobile, ''), '\D', '', 'g');
  v_purpose := COALESCE(NULLIF(trim(COALESCE(p_purpose, '')), ''), 'citizen_register');

  INSERT INTO otp_sessions (mobile, purpose, otp_hash, provider, external_ref, expires_at)
  VALUES (v_mobile, v_purpose, NULL, 'messagecentral', trim(COALESCE(p_verification_id, '')), NOW() + INTERVAL '5 minutes')
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('ok', TRUE, 'sessionId', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_otp_mc_lookup(
  p_mobile TEXT,
  p_server_secret TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mobile TEXT;
  v_sess_rec otp_sessions%ROWTYPE;
  v_bypass BOOLEAN := FALSE;
  v_code TEXT;
BEGIN
  PERFORM public._app_require_otp_server(p_server_secret);

  v_mobile := regexp_replace(COALESCE(p_mobile, ''), '\D', '', 'g');
  SELECT otp_bypass_enabled, otp_bypass_code INTO v_bypass, v_code
  FROM app_settings WHERE id = 1;

  IF COALESCE(v_bypass, FALSE) THEN
    RETURN jsonb_build_object(
      'found', TRUE,
      'bypass', TRUE,
      'bypassCode', v_code
    );
  END IF;

  SELECT * INTO v_sess_rec
  FROM otp_sessions
  WHERE mobile = v_mobile AND verified_at IS NULL AND expires_at > NOW()
  ORDER BY created_at DESC LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', FALSE, 'bypass', FALSE);
  END IF;

  RETURN jsonb_build_object(
    'found', TRUE,
    'bypass', FALSE,
    'sessionId', v_sess_rec.id,
    'provider', v_sess_rec.provider,
    'verificationId', v_sess_rec.external_ref,
    'attempts', v_sess_rec.attempts
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_otp_mc_fail(
  p_session_id UUID,
  p_server_secret TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._app_require_otp_server(p_server_secret);
  UPDATE otp_sessions SET attempts = attempts + 1 WHERE id = p_session_id;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_otp_mc_complete(
  p_mobile TEXT,
  p_session_id UUID DEFAULT NULL,
  p_name TEXT DEFAULT NULL,
  p_ward_id INTEGER DEFAULT NULL,
  p_pin TEXT DEFAULT NULL,
  p_purpose TEXT DEFAULT 'citizen_register',
  p_server_secret TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mobile TEXT;
  v_purpose TEXT;
  v_pin TEXT;
  v_citizen citizens%ROWTYPE;
  v_recovered BOOLEAN := FALSE;
  v_token TEXT;
BEGIN
  PERFORM public._app_require_otp_server(p_server_secret);

  v_mobile := regexp_replace(COALESCE(p_mobile, ''), '\D', '', 'g');
  IF v_mobile !~ '^[6-9]\d{9}$' THEN
    RAISE EXCEPTION 'Valid 10-digit Indian mobile number required' USING ERRCODE = '22023';
  END IF;

  v_purpose := COALESCE(NULLIF(trim(COALESCE(p_purpose, '')), ''), 'citizen_register');
  IF v_purpose NOT IN ('citizen_register', 'citizen_recover') THEN
    RAISE EXCEPTION 'Invalid OTP verification purpose.' USING ERRCODE = '22023';
  END IF;

  v_pin := trim(COALESCE(p_pin, ''));
  IF v_purpose = 'citizen_register' AND v_pin !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Please set a valid 4-digit PIN.' USING ERRCODE = '22023';
  END IF;
  IF v_pin <> '' AND v_pin !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Please set a valid 4-digit PIN.' USING ERRCODE = '22023';
  END IF;

  IF p_session_id IS NOT NULL THEN
    UPDATE otp_sessions SET verified_at = NOW() WHERE id = p_session_id;
  END IF;

  SELECT * INTO v_citizen FROM citizens WHERE mobile = v_mobile AND deleted_at IS NULL;

  IF v_purpose = 'citizen_recover' THEN
    IF FOUND AND v_citizen.pin_hash IS NOT NULL THEN
      RAISE EXCEPTION 'This mobile number already has an active account. Please login with your PIN.' USING ERRCODE = '23505';
    END IF;

    SELECT * INTO v_citizen
    FROM citizens
    WHERE mobile = v_mobile AND deleted_at IS NOT NULL
    ORDER BY deleted_at DESC NULLS LAST, updated_at DESC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'No deleted account found for this mobile number. Please sign up first.' USING ERRCODE = 'P0002';
    END IF;

    IF v_pin = '' AND v_citizen.pin_hash IS NULL THEN
      RAISE EXCEPTION 'Please set a valid 4-digit PIN.' USING ERRCODE = '22023';
    END IF;

    UPDATE citizens
    SET deleted_at = NULL,
        pin_hash = COALESCE(
          CASE WHEN v_pin <> '' THEN crypt(v_pin, gen_salt('bf', 10)) ELSE NULL END,
          pin_hash
        ),
        updated_at = NOW()
    WHERE id = v_citizen.id
    RETURNING * INTO v_citizen;

    v_recovered := TRUE;
  ELSIF FOUND THEN
    IF v_citizen.pin_hash IS NOT NULL THEN
      RAISE EXCEPTION 'This mobile number is already registered. Please login with your PIN.' USING ERRCODE = '23505';
    END IF;

    UPDATE citizens
    SET name = COALESCE(NULLIF(trim(COALESCE(p_name, '')), ''), name),
        ward_id = COALESCE(p_ward_id, ward_id),
        pin_hash = crypt(v_pin, gen_salt('bf', 10)),
        updated_at = NOW()
    WHERE id = v_citizen.id
    RETURNING * INTO v_citizen;
  ELSE
    IF p_name IS NULL OR length(trim(p_name)) < 2 OR p_ward_id IS NULL THEN
      RAISE EXCEPTION 'Name and ward are required to complete sign up.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO citizens (mobile, name, ward_id, pin_hash)
    VALUES (v_mobile, trim(p_name), p_ward_id, crypt(v_pin, gen_salt('bf', 10)))
    RETURNING * INTO v_citizen;
  END IF;

  v_token := public._app_create_session('citizen', v_citizen.id, v_citizen.mobile, NULL, NULL, NULL, v_citizen.name);

  RETURN jsonb_build_object(
    'accessToken', v_token,
    'refreshToken', v_token,
    'recovered', v_recovered,
    'citizen', jsonb_build_object(
      'id', v_citizen.id,
      'mobile', v_citizen.mobile,
      'name', v_citizen.name,
      'ward', v_citizen.ward_id,
      'isAuthenticated', TRUE
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_pin_login(
  p_mobile TEXT,
  p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mobile TEXT;
  v_pin TEXT;
  v_citizen citizens%ROWTYPE;
  v_token TEXT;
BEGIN
  v_mobile := regexp_replace(COALESCE(p_mobile, ''), '\D', '', 'g');
  v_pin := trim(COALESCE(p_pin, ''));

  IF v_mobile !~ '^[6-9]\d{9}$' THEN
    RAISE EXCEPTION 'Valid 10-digit Indian mobile number required' USING ERRCODE = '22023';
  END IF;

  IF v_pin !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Please enter your 4-digit PIN.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_citizen FROM citizens WHERE mobile = v_mobile AND deleted_at IS NULL;
  IF NOT FOUND THEN
    IF EXISTS (SELECT 1 FROM citizens WHERE mobile = v_mobile AND deleted_at IS NOT NULL) THEN
      RAISE EXCEPTION 'This account was deleted. Recover your previous account or sign up again. [ACCOUNT_DELETED]' USING ERRCODE = 'P0002';
    END IF;
    RAISE EXCEPTION 'Mobile number not registered. Please sign up first.' USING ERRCODE = 'P0002';
  END IF;

  IF v_citizen.pin_hash IS NULL THEN
    RAISE EXCEPTION 'PIN not set for this account. Please sign up with OTP to set a 4-digit PIN.' USING ERRCODE = '28000';
  END IF;

  IF crypt(v_pin, v_citizen.pin_hash) <> v_citizen.pin_hash THEN
    RAISE EXCEPTION 'Incorrect PIN. Please check and try again.' USING ERRCODE = '28000';
  END IF;

  v_token := public._app_create_session('citizen', v_citizen.id, v_citizen.mobile, NULL, NULL, NULL, v_citizen.name);

  RETURN jsonb_build_object(
    'accessToken', v_token,
    'refreshToken', v_token,
    'citizen', jsonb_build_object(
      'id', v_citizen.id,
      'mobile', v_citizen.mobile,
      'name', v_citizen.name,
      'ward', v_citizen.ward_id,
      'isAuthenticated', TRUE
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_me(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_citizen citizens%ROWTYPE;
BEGIN
  v_sess := public._app_require_citizen(p_token);
  SELECT * INTO v_citizen FROM citizens WHERE id = v_sess.user_id AND deleted_at IS NULL;
  RETURN jsonb_build_object(
    'citizen', jsonb_build_object(
      'id', v_citizen.id,
      'mobile', v_citizen.mobile,
      'name', v_citizen.name,
      'ward', v_citizen.ward_id,
      'isAuthenticated', TRUE
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_update_profile(
  p_token TEXT,
  p_name TEXT DEFAULT NULL,
  p_ward_id INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_citizen citizens%ROWTYPE;
BEGIN
  v_sess := public._app_require_citizen(p_token);
  UPDATE citizens
  SET name = COALESCE(NULLIF(trim(p_name), ''), name),
      ward_id = COALESCE(p_ward_id, ward_id),
      updated_at = NOW()
  WHERE id = v_sess.user_id AND deleted_at IS NULL
  RETURNING * INTO v_citizen;

  RETURN jsonb_build_object(
    'citizen', jsonb_build_object(
      'id', v_citizen.id,
      'mobile', v_citizen.mobile,
      'name', v_citizen.name,
      'ward', v_citizen.ward_id,
      'isAuthenticated', TRUE
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_delete_me(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  v_sess := public._app_require_citizen(p_token);
  UPDATE citizens SET deleted_at = NOW(), updated_at = NOW() WHERE id = v_sess.user_id;
  DELETE FROM app_sessions WHERE user_id = v_sess.user_id;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_officer_login(
  p_identifier TEXT,
  p_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_id TEXT;
  v_clean_mobile TEXT;
  v_emp employees%ROWTYPE;
  v_hash_norm TEXT;
  v_token TEXT;
BEGIN
  v_clean_id := upper(trim(COALESCE(p_identifier, '')));
  v_clean_mobile := regexp_replace(COALESCE(p_identifier, ''), '\D', '', 'g');

  SELECT * INTO v_emp
  FROM employees
  WHERE upper(emp_code) = v_clean_id OR (length(v_clean_mobile) >= 10 AND mobile = v_clean_mobile)
  LIMIT 1;

  IF NOT FOUND OR v_emp.active IS NOT TRUE THEN
    RAISE EXCEPTION 'Invalid credentials or inactive employee account' USING ERRCODE = '28000';
  END IF;

  -- Support both $2a$ and $2b$ bcrypt hashes created by Node bcryptjs
  v_hash_norm := regexp_replace(v_emp.password_hash, '^\$2b\$', '$2a$');
  IF crypt(COALESCE(p_password, ''), v_emp.password_hash) IS DISTINCT FROM v_emp.password_hash
     AND crypt(COALESCE(p_password, ''), v_hash_norm) IS DISTINCT FROM v_hash_norm THEN
    RAISE EXCEPTION 'Incorrect password' USING ERRCODE = '28000';
  END IF;

  v_token := public._app_create_session('employee', v_emp.id, v_emp.mobile, v_emp.emp_code, v_emp.role, v_emp.department_id, v_emp.name_en);

  RETURN jsonb_build_object(
    'accessToken', v_token,
    'refreshToken', v_token,
    'employee', jsonb_build_object(
      'id', v_emp.id,
      'empCode', v_emp.emp_code,
      'nameHi', v_emp.name_hi,
      'nameEn', v_emp.name_en,
      'mobile', v_emp.mobile,
      'role', v_emp.role,
      'department', v_emp.department_id,
      'wards', '[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]'::jsonb,
      'active', v_emp.active
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_officer_me(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_emp employees%ROWTYPE;
BEGIN
  v_sess := public._app_require_employee(p_token, NULL);
  SELECT * INTO v_emp FROM employees WHERE id = v_sess.user_id AND active IS TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or inactive employee account' USING ERRCODE = '28000';
  END IF;

  RETURN jsonb_build_object(
    'employee', jsonb_build_object(
      'id', v_emp.id,
      'empCode', v_emp.emp_code,
      'nameHi', v_emp.name_hi,
      'nameEn', v_emp.name_en,
      'mobile', v_emp.mobile,
      'role', v_emp.role,
      'department', v_emp.department_id,
      'wards', '[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]'::jsonb,
      'active', v_emp.active
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_logout(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_token IS NOT NULL THEN
    DELETE FROM app_sessions WHERE token = trim(p_token);
  END IF;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. CITIZEN COMPLAINTS, BOOKINGS & NOTIFICATIONS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_citizen_get_complaints(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_rows JSONB;
BEGIN
  v_sess := public._app_require_citizen(p_token);
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'mobile', c.citizen_mobile,
    'name', c.citizen_name,
    'ward', c.ward_id,
    'category', c.category_id,
    'landmark', c.landmark,
    'lat', c.lat,
    'lng', c.lng,
    'description', c.description,
    'beforePhoto', c.before_photo_url,
    'afterPhoto', c.after_photo_url,
    'createdAt', c.created_at,
    'status', c.status,
    'assignedTo', c.assigned_to,
    'rating', c.rating,
    'ratingComment', c.feedback_comment,
    'history', public._app_complaint_history_json(c.id)
  ) ORDER BY c.created_at DESC), '[]'::jsonb) INTO v_rows
  FROM complaints c
  WHERE c.citizen_mobile = v_sess.mobile;

  RETURN jsonb_build_object('complaints', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_create_complaint(
  p_token TEXT,
  p_category TEXT,
  p_ward INTEGER,
  p_landmark TEXT,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_description TEXT DEFAULT NULL,
  p_before_photo TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_seq INTEGER;
  v_id TEXT;
  v_now TIMESTAMPTZ := NOW();
  v_admin_id UUID;
  v_status TEXT := 'Registered';
  v_note TEXT := 'Registered by citizen with live GPS.';
BEGIN
  v_sess := public._app_require_citizen(p_token);
  SELECT COUNT(*)::INTEGER + 1 INTO v_seq FROM complaints;
  v_id := 'MHR-' || to_char(v_now, 'YYYY') || '-' || lpad(v_seq::text, 4, '0');
  WHILE EXISTS (SELECT 1 FROM complaints WHERE id = v_id) LOOP
    v_seq := v_seq + 1;
    v_id := 'MHR-' || to_char(v_now, 'YYYY') || '-' || lpad(v_seq::text, 4, '0');
  END LOOP;

  IF p_category = 'app_issue' THEN
    SELECT id INTO v_admin_id FROM employees WHERE role = 'admin' AND active = TRUE LIMIT 1;
    IF v_admin_id IS NOT NULL THEN
      v_status := 'Assigned';
      v_note := 'App issue assigned directly to Municipal IT Administrator.';
    END IF;
  END IF;

  INSERT INTO complaints (id, citizen_id, citizen_mobile, citizen_name, ward_id, category_id, landmark, lat, lng, description, before_photo_url, status, assigned_to)
  VALUES (v_id, v_sess.user_id, v_sess.mobile, v_sess.name, p_ward, p_category, trim(p_landmark), COALESCE(p_lat, 24.2636), COALESCE(p_lng, 80.7586), NULLIF(trim(COALESCE(p_description, '')), ''), NULLIF(trim(COALESCE(p_before_photo, '')), ''), v_status, v_admin_id);

  PERFORM public._app_log_complaint_activity(
    v_id,
    v_status,
    v_note,
    v_sess.name,
    NULL,
    'citizen',
    CASE WHEN v_admin_id IS NOT NULL THEN 'Complaint Registered & Assigned' ELSE 'Complaint Registered' END,
    CASE WHEN v_admin_id IS NOT NULL THEN 'शिकायत दर्ज एवं असाइन' ELSE 'शिकायत दर्ज' END,
    NULLIF(trim(COALESCE(p_description, '')), '')
  );

  PERFORM public._app_notify_request_stakeholders(
    v_id,
    v_sess.mobile,
    p_category,
    v_admin_id,
    NULL,
    'citizen',
    v_sess.mobile,
    NULL,
    'नई शिकायत ' || v_id || ' दर्ज',
    'New Request ' || v_id || ' Registered',
    v_sess.name || ' (वार्ड ' || p_ward || ') ने ' || p_category || ' शिकायत दर्ज की: ' || trim(p_landmark),
    v_sess.name || ' (Ward ' || p_ward || ') reported a ' || p_category || ' complaint at ' || trim(p_landmark) || '.',
    'Push'
  );

  RETURN jsonb_build_object(
    'complaint', jsonb_build_object(
      'id', v_id,
      'mobile', v_sess.mobile,
      'name', v_sess.name,
      'ward', p_ward,
      'category', p_category,
      'landmark', trim(p_landmark),
      'lat', COALESCE(p_lat, 24.2636),
      'lng', COALESCE(p_lng, 80.7586),
      'description', NULLIF(trim(COALESCE(p_description, '')), ''),
      'beforePhoto', NULLIF(trim(COALESCE(p_before_photo, '')), ''),
      'createdAt', v_now,
      'status', v_status,
      'assignedTo', v_admin_id,
      'history', public._app_complaint_history_json(v_id)
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_rate_complaint(
  p_token TEXT,
  p_complaint_id TEXT,
  p_rating INTEGER,
  p_comment TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_comp complaints%ROWTYPE;
BEGIN
  v_sess := public._app_require_citizen(p_token);
  SELECT * INTO v_comp FROM complaints WHERE id = p_complaint_id AND citizen_mobile = v_sess.mobile;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint not found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE complaints
  SET status = 'Closed', rating = p_rating, feedback_comment = NULLIF(trim(COALESCE(p_comment, '')), ''), closed_at = NOW(), updated_at = NOW()
  WHERE id = p_complaint_id;

  PERFORM public._app_log_complaint_activity(
    p_complaint_id,
    'Closed',
    'Citizen rated ' || p_rating || '/5 stars and closed the complaint.',
    v_sess.name,
    NULL,
    'citizen',
    'Rated (' || p_rating || '/5★) & Closed',
    'रेटिंग (' || p_rating || '/5★) व शिकायत बंद',
    NULLIF(trim(COALESCE(p_comment, '')), '')
  );

  PERFORM public._app_notify_request_stakeholders(
    p_complaint_id,
    v_comp.citizen_mobile,
    v_comp.category_id,
    v_comp.assigned_to,
    NULL,
    'citizen',
    v_sess.mobile,
    NULL,
    'शिकायत ' || p_complaint_id || ' बंद (' || p_rating || '★)',
    'Request ' || p_complaint_id || ' Rated & Closed (' || p_rating || '★)',
    'नागरिक ने ' || p_rating || '★ रेटिंग देकर शिकायत बंद की' || COALESCE(': ' || NULLIF(trim(COALESCE(p_comment, '')), ''), '।'),
    'Citizen closed the complaint with ' || p_rating || '★ rating' || COALESCE(': ' || NULLIF(trim(COALESCE(p_comment, '')), ''), '.'),
    'Push'
  );

  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_reopen_complaint(
  p_token TEXT,
  p_complaint_id TEXT,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_comp complaints%ROWTYPE;
BEGIN
  v_sess := public._app_require_citizen(p_token);
  SELECT * INTO v_comp FROM complaints WHERE id = p_complaint_id AND citizen_mobile = v_sess.mobile;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint not found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE complaints
  SET status = 'Reopened', reopen_count = reopen_count + 1, updated_at = NOW()
  WHERE id = p_complaint_id;

  PERFORM public._app_log_complaint_activity(
    p_complaint_id,
    'Reopened',
    'Complaint reopened by citizen.',
    v_sess.name,
    NULL,
    'citizen',
    'Complaint Reopened',
    'शिकायत पुनः खोली गई',
    trim(p_reason)
  );

  PERFORM public._app_notify_request_stakeholders(
    p_complaint_id,
    v_comp.citizen_mobile,
    v_comp.category_id,
    v_comp.assigned_to,
    NULL,
    'citizen',
    v_sess.mobile,
    NULL,
    'शिकायत ' || p_complaint_id || ' पुनः खोली गई',
    'Request ' || p_complaint_id || ' Reopened',
    'नागरिक ने शिकायत पुनः खोली: ' || trim(p_reason),
    'Citizen reopened the request: ' || trim(p_reason),
    'SMS'
  );

  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_get_tanker_bookings(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_rows JSONB;
BEGIN
  v_sess := public._app_require_citizen(p_token);
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id,
    'citizenMobile', citizen_mobile,
    'citizenName', citizen_name,
    'ward', ward_id,
    'deliveryAddress', address,
    'lat', lat,
    'lng', lng,
    'deliveryDate', preferred_date::text,
    'deliverySlot', preferred_slot,
    'capacityLiters', capacity_liters,
    'purpose', purpose,
    'remarks', notes,
    'status', status,
    'bookedAt', created_at,
    'vehicleNo', vehicle_number,
    'driverName', assigned_driver_name
  ) ORDER BY created_at DESC), '[]'::jsonb) INTO v_rows
  FROM water_tanker_bookings WHERE citizen_mobile = v_sess.mobile;

  RETURN jsonb_build_object('bookings', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_create_tanker_booking(
  p_token TEXT,
  p_ward INTEGER,
  p_address TEXT,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_capacity_liters INTEGER,
  p_purpose TEXT,
  p_preferred_date DATE,
  p_preferred_slot TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_seq INTEGER;
  v_id TEXT;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  v_sess := public._app_require_citizen(p_token);
  SELECT COUNT(*)::INTEGER + 1 INTO v_seq FROM water_tanker_bookings;
  v_id := 'WT-' || to_char(v_now, 'YYYY') || '-' || lpad(v_seq::text, 4, '0');
  WHILE EXISTS (SELECT 1 FROM water_tanker_bookings WHERE id = v_id) LOOP
    v_seq := v_seq + 1;
    v_id := 'WT-' || to_char(v_now, 'YYYY') || '-' || lpad(v_seq::text, 4, '0');
  END LOOP;

  INSERT INTO water_tanker_bookings (id, citizen_id, citizen_mobile, citizen_name, ward_id, address, lat, lng, capacity_liters, purpose, preferred_date, preferred_slot, status, notes)
  VALUES (v_id, v_sess.user_id, v_sess.mobile, v_sess.name, p_ward, p_address, p_lat, p_lng, p_capacity_liters, p_purpose, p_preferred_date, p_preferred_slot, 'Approved', NULLIF(trim(COALESCE(p_notes, '')), ''));

  PERFORM public._app_notify_request_stakeholders(
    NULL,
    v_sess.mobile,
    'water',
    NULL,
    NULL,
    'citizen',
    v_sess.mobile,
    NULL,
    'नया पानी टैंकर अनुरोध ' || v_id,
    'New Water Tanker Request ' || v_id,
    v_sess.name || ' (वार्ड ' || p_ward || ') द्वारा ' || p_capacity_liters || 'L टैंकर अनुरोध।',
    v_sess.name || ' (Ward ' || p_ward || ') requested a ' || p_capacity_liters || 'L water tanker.',
    'Push'
  );

  RETURN jsonb_build_object(
    'booking', jsonb_build_object(
      'id', v_id,
      'citizenMobile', v_sess.mobile,
      'citizenName', v_sess.name,
      'ward', p_ward,
      'deliveryAddress', p_address,
      'lat', p_lat,
      'lng', p_lng,
      'deliveryDate', p_preferred_date::text,
      'deliverySlot', p_preferred_slot,
      'capacityLiters', p_capacity_liters,
      'purpose', p_purpose,
      'remarks', NULLIF(trim(COALESCE(p_notes, '')), ''),
      'status', 'Approved',
      'bookedAt', v_now
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_get_jcb_bookings(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_rows JSONB;
BEGIN
  v_sess := public._app_require_citizen(p_token);
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id,
    'citizenMobile', citizen_mobile,
    'citizenName', citizen_name,
    'ward', ward_id,
    'worksiteAddress', address,
    'lat', lat,
    'lng', lng,
    'bookingDate', preferred_date::text,
    'shift', 'morning',
    'machineryType', 'backhoe_loader',
    'workType', work_type,
    'durationHours', duration_hours,
    'remarks', COALESCE(notes, description),
    'status', status,
    'bookedAt', created_at,
    'operatorName', assigned_operator_name
  ) ORDER BY created_at DESC), '[]'::jsonb) INTO v_rows
  FROM jcb_bookings WHERE citizen_mobile = v_sess.mobile;

  RETURN jsonb_build_object('bookings', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_create_jcb_booking(
  p_token TEXT,
  p_ward INTEGER,
  p_address TEXT,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_work_type TEXT,
  p_duration_hours INTEGER,
  p_preferred_date DATE,
  p_description TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_seq INTEGER;
  v_id TEXT;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  v_sess := public._app_require_citizen(p_token);
  SELECT COUNT(*)::INTEGER + 1 INTO v_seq FROM jcb_bookings;
  v_id := 'JCB-' || to_char(v_now, 'YYYY') || '-' || lpad(v_seq::text, 4, '0');
  WHILE EXISTS (SELECT 1 FROM jcb_bookings WHERE id = v_id) LOOP
    v_seq := v_seq + 1;
    v_id := 'JCB-' || to_char(v_now, 'YYYY') || '-' || lpad(v_seq::text, 4, '0');
  END LOOP;

  INSERT INTO jcb_bookings (id, citizen_id, citizen_mobile, citizen_name, ward_id, address, lat, lng, work_type, duration_hours, preferred_date, description, status, notes)
  VALUES (v_id, v_sess.user_id, v_sess.mobile, v_sess.name, p_ward, p_address, p_lat, p_lng, p_work_type, p_duration_hours, p_preferred_date, NULLIF(trim(COALESCE(p_description, '')), ''), 'Approved', NULLIF(trim(COALESCE(p_notes, '')), ''));

  PERFORM public._app_notify_request_stakeholders(
    NULL,
    v_sess.mobile,
    'roads',
    NULL,
    NULL,
    'citizen',
    v_sess.mobile,
    NULL,
    'नया JCB मशीनरी अनुरोध ' || v_id,
    'New JCB Machinery Request ' || v_id,
    v_sess.name || ' (वार्ड ' || p_ward || ') द्वारा JCB कार्य अनुरोध: ' || p_work_type || '.',
    v_sess.name || ' (Ward ' || p_ward || ') requested JCB machinery for ' || p_work_type || '.',
    'Push'
  );

  RETURN jsonb_build_object(
    'booking', jsonb_build_object(
      'id', v_id,
      'citizenMobile', v_sess.mobile,
      'citizenName', v_sess.name,
      'ward', p_ward,
      'worksiteAddress', p_address,
      'lat', p_lat,
      'lng', p_lng,
      'bookingDate', p_preferred_date::text,
      'shift', 'morning',
      'machineryType', 'backhoe_loader',
      'workType', p_work_type,
      'durationHours', p_duration_hours,
      'remarks', COALESCE(NULLIF(trim(COALESCE(p_notes, '')), ''), NULLIF(trim(COALESCE(p_description, '')), '')),
      'status', 'Approved',
      'bookedAt', v_now
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_get_notifications(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_rows JSONB;
BEGIN
  v_sess := public._app_require_citizen(p_token);
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id,
    'titleHi', title_hi,
    'titleEn', title_en,
    'bodyHi', body_hi,
    'bodyEn', body_en,
    'channel', channel,
    'read', is_read,
    'complaintId', complaint_id,
    'targetMobile', target_mobile,
    'targetEmployeeId', target_employee_id,
    'time', created_at
  ) ORDER BY created_at DESC), '[]'::jsonb) INTO v_rows
  FROM (
    SELECT * FROM notifications
    WHERE target_mobile = v_sess.mobile OR (target_mobile IS NULL AND target_employee_id IS NULL)
    ORDER BY created_at DESC LIMIT 50
  ) n;

  RETURN jsonb_build_object('notifications', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_mark_notifications_read(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  v_sess := public._app_require_citizen(p_token);
  UPDATE notifications SET is_read = TRUE WHERE target_mobile = v_sess.mobile;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_citizen_mark_notification_read(p_token TEXT, p_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  v_sess := public._app_require_citizen(p_token);
  UPDATE notifications SET is_read = TRUE WHERE id = p_id AND target_mobile = v_sess.mobile;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_officer_get_notifications(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_rows JSONB;
BEGIN
  v_sess := public._app_require_employee(p_token);
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id,
    'titleHi', title_hi,
    'titleEn', title_en,
    'bodyHi', body_hi,
    'bodyEn', body_en,
    'channel', channel,
    'read', is_read,
    'complaintId', complaint_id,
    'targetMobile', target_mobile,
    'targetEmployeeId', target_employee_id,
    'time', created_at
  ) ORDER BY created_at DESC), '[]'::jsonb) INTO v_rows
  FROM (
    SELECT * FROM notifications
    WHERE target_employee_id = v_sess.user_id
    ORDER BY created_at DESC LIMIT 50
  ) n;

  RETURN jsonb_build_object('notifications', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_officer_mark_notifications_read(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  v_sess := public._app_require_employee(p_token);
  UPDATE notifications SET is_read = TRUE WHERE target_employee_id = v_sess.user_id;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_officer_mark_notification_read(p_token TEXT, p_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  v_sess := public._app_require_employee(p_token);
  UPDATE notifications SET is_read = TRUE WHERE id = p_id AND target_employee_id = v_sess.user_id;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. OFFICER, LEADERSHIP & ADMIN RPCs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_officer_get_complaints(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_rows JSONB;
BEGIN
  v_sess := public._app_require_employee(p_token);
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'mobile', c.citizen_mobile,
    'name', c.citizen_name,
    'ward', c.ward_id,
    'category', c.category_id,
    'landmark', c.landmark,
    'lat', c.lat,
    'lng', c.lng,
    'description', c.description,
    'beforePhoto', c.before_photo_url,
    'afterPhoto', c.after_photo_url,
    'createdAt', c.created_at,
    'status', c.status,
    'assignedTo', c.assigned_to,
    'rating', c.rating,
    'ratingComment', c.feedback_comment,
    'history', public._app_complaint_history_json(c.id)
  ) ORDER BY c.created_at DESC), '[]'::jsonb) INTO v_rows
  FROM complaints c
  WHERE (
    v_sess.role IN ('cmo', 'mayor', 'admin')
    OR (v_sess.role = 'field_staff' AND c.assigned_to = v_sess.user_id)
    OR (v_sess.role = 'dept_officer' AND (
      v_sess.department_id = 'all'
      OR (v_sess.department_id = 'water' AND c.category_id IN ('water', 'handpump'))
      OR c.category_id = v_sess.department_id
    ))
  );

  RETURN jsonb_build_object('complaints', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_officer_assign_complaint(
  p_token TEXT,
  p_complaint_id TEXT,
  p_staff_id UUID,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_comp complaints%ROWTYPE;
  v_staff employees%ROWTYPE;
  v_prev_staff employees%ROWTYPE;
  v_prev_assigned UUID;
  v_is_reassign BOOLEAN := FALSE;
  v_clean_note TEXT := NULLIF(trim(COALESCE(p_note, '')), '');
  v_actor TEXT;
  v_prev_staff_hi TEXT;
  v_prev_staff_en TEXT;
  v_staff_hi TEXT;
  v_staff_en TEXT;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['dept_officer', 'cmo', 'mayor', 'admin']);
  SELECT * INTO v_comp FROM complaints WHERE id = p_complaint_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint not found' USING ERRCODE = 'P0002';
  END IF;
  SELECT * INTO v_staff FROM employees WHERE id = p_staff_id;
  v_prev_assigned := v_comp.assigned_to;
  IF v_prev_assigned IS NOT NULL THEN
    SELECT * INTO v_prev_staff FROM employees WHERE id = v_prev_assigned;
    IF FOUND THEN
      v_prev_staff_hi := NULLIF(COALESCE(v_prev_staff.name_hi, v_prev_staff.name_en, v_prev_staff.emp_code), '');
      v_prev_staff_en := NULLIF(COALESCE(v_prev_staff.name_en, v_prev_staff.name_hi, v_prev_staff.emp_code), '');
    END IF;
  END IF;
  v_is_reassign := (v_prev_assigned IS NOT NULL)
    OR EXISTS (SELECT 1 FROM complaint_history WHERE complaint_id = p_complaint_id AND status = 'Assigned');
  v_actor := COALESCE(v_sess.name, v_sess.emp_code);
  v_staff_hi := COALESCE(NULLIF(v_staff.name_hi, ''), v_staff.name_en, 'फील्ड स्टाफ');
  v_staff_en := COALESCE(NULLIF(v_staff.name_en, ''), v_staff.name_hi, 'field staff');

  UPDATE complaints SET assigned_to = p_staff_id, status = 'Assigned', updated_at = NOW() WHERE id = p_complaint_id;
  PERFORM public._app_log_complaint_activity(
    p_complaint_id,
    'Assigned',
    CASE
      WHEN v_is_reassign AND v_prev_staff_en IS NOT NULL THEN 'Reassigned from ' || v_prev_staff_en || ' to ' || v_staff_en || '.'
      WHEN v_is_reassign THEN 'Reassigned to ' || v_staff_en || '.'
      ELSE 'Assigned to ' || v_staff_en || '.'
    END,
    v_actor,
    v_sess.user_id,
    v_sess.role,
    CASE WHEN v_is_reassign THEN 'Reassigned' ELSE 'Assigned' END,
    CASE WHEN v_is_reassign THEN 'पुनः सौंपी गई (Reassigned)' ELSE 'सौंपी गई (Assigned)' END,
    v_clean_note,
    CASE WHEN v_is_reassign THEN v_prev_staff_en ELSE NULL END,
    CASE WHEN v_is_reassign THEN v_prev_staff_hi ELSE NULL END,
    v_staff_en,
    v_staff_hi
  );

  PERFORM public._app_notify_request_stakeholders(
    p_complaint_id,
    v_comp.citizen_mobile,
    v_comp.category_id,
    p_staff_id,
    v_prev_assigned,
    'employee',
    NULL,
    v_sess.user_id,
    'शिकायत ' || p_complaint_id || ' सौंपी गई',
    'Request ' || p_complaint_id || ' Assigned',
    v_actor || ' द्वारा ' || v_staff_hi || ' को कार्य सौंपा गया' || COALESCE(': ' || v_clean_note, '।'),
    v_actor || ' assigned the request to ' || v_staff_en || COALESCE(': ' || v_clean_note, '.'),
    'Push'
  );
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_officer_add_directive(
  p_token TEXT,
  p_complaint_id TEXT,
  p_note TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_comp complaints%ROWTYPE;
  v_clean_note TEXT := trim(p_note);
  v_actor TEXT;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['dept_officer', 'cmo', 'mayor', 'admin']);
  SELECT * INTO v_comp FROM complaints WHERE id = p_complaint_id;
  v_actor := COALESCE(v_sess.name, v_sess.emp_code);

  IF FOUND THEN
    PERFORM public._app_log_complaint_activity(
      p_complaint_id,
      COALESCE(v_comp.status, 'Assigned'),
      v_clean_note,
      v_actor,
      v_sess.user_id,
      v_sess.role,
      'Official Remark / Directive Added',
      'अधिकारी टिप्पणी / निर्देश दर्ज',
      v_clean_note
    );

    PERFORM public._app_notify_request_stakeholders(
      p_complaint_id,
      v_comp.citizen_mobile,
      v_comp.category_id,
      v_comp.assigned_to,
      NULL,
      'employee',
      NULL,
      v_sess.user_id,
      'शिकायत ' || p_complaint_id || ' पर अधिकारी टिप्पणी',
      'Officer Remark on ' || p_complaint_id,
      v_actor || ': ' || v_clean_note,
      v_actor || ': ' || v_clean_note,
      'Info'
    );
  END IF;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_officer_start_work(
  p_token TEXT,
  p_complaint_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_comp complaints%ROWTYPE;
  v_actor TEXT;
BEGIN
  v_sess := public._app_require_employee(p_token);
  SELECT * INTO v_comp FROM complaints WHERE id = p_complaint_id;
  v_actor := COALESCE(v_sess.name, v_sess.emp_code);

  UPDATE complaints SET status = 'In progress', updated_at = NOW() WHERE id = p_complaint_id;
  PERFORM public._app_log_complaint_activity(
    p_complaint_id,
    'In progress',
    'Field team reached site and started work.',
    v_actor,
    v_sess.user_id,
    v_sess.role,
    'Work Started on Site',
    'स्थल पर कार्य प्रारंभ',
    NULL
  );

  IF v_comp.id IS NOT NULL THEN
    PERFORM public._app_notify_request_stakeholders(
      p_complaint_id,
      v_comp.citizen_mobile,
      v_comp.category_id,
      v_comp.assigned_to,
      NULL,
      'employee',
      NULL,
      v_sess.user_id,
      'कार्य प्रारंभ: ' || p_complaint_id,
      'Work Started: ' || p_complaint_id,
      v_actor || ' द्वारा मौके पर कार्य प्रारंभ किया गया (In progress)।',
      'On-site work started by ' || v_actor || ' (Status: In progress).',
      'Push'
    );
  END IF;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_officer_resolve_complaint(
  p_token TEXT,
  p_complaint_id TEXT,
  p_after_photo TEXT,
  p_remark TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_comp complaints%ROWTYPE;
  v_clean_remark TEXT := trim(p_remark);
  v_actor TEXT;
BEGIN
  v_sess := public._app_require_employee(p_token);
  SELECT * INTO v_comp FROM complaints WHERE id = p_complaint_id;
  v_actor := COALESCE(v_sess.name, v_sess.emp_code);

  UPDATE complaints SET status = 'Resolved', after_photo_url = p_after_photo, resolved_at = NOW(), updated_at = NOW() WHERE id = p_complaint_id;
  PERFORM public._app_log_complaint_activity(
    p_complaint_id,
    'Resolved',
    v_clean_remark,
    v_actor,
    v_sess.user_id,
    v_sess.role,
    'Complaint Resolved with Photo Evidence',
    'फोटो साक्ष्य सहित शिकायत निराकृत',
    v_clean_remark
  );

  IF v_comp.id IS NOT NULL THEN
    PERFORM public._app_notify_request_stakeholders(
      p_complaint_id,
      v_comp.citizen_mobile,
      v_comp.category_id,
      v_comp.assigned_to,
      NULL,
      'employee',
      NULL,
      v_sess.user_id,
      'शिकायत ' || p_complaint_id || ' निराकृत हुई',
      'Request ' || p_complaint_id || ' Resolved',
      v_actor || ' द्वारा निराकरण पूर्ण: ' || v_clean_remark,
      'Resolved by ' || v_actor || ': ' || v_clean_remark,
      'SMS'
    );
  END IF;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_get_employees(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_rows JSONB;
BEGIN
  v_sess := public._app_require_employee(p_token);
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id,
    'empCode', emp_code,
    'nameHi', name_hi,
    'nameEn', name_en,
    'mobile', mobile,
    'role', role,
    'department', department_id,
    'wards', '[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]'::jsonb,
    'active', active
  ) ORDER BY created_at DESC), '[]'::jsonb) INTO v_rows
  FROM employees;

  RETURN jsonb_build_object('employees', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_add_employee(
  p_token TEXT,
  p_emp_code TEXT,
  p_name_hi TEXT,
  p_name_en TEXT,
  p_mobile TEXT,
  p_role TEXT,
  p_department TEXT,
  p_password TEXT DEFAULT '1234'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_emp employees%ROWTYPE;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  INSERT INTO employees (emp_code, name_hi, name_en, mobile, role, department_id, password_hash)
  VALUES (upper(trim(p_emp_code)), trim(p_name_hi), trim(p_name_en), regexp_replace(p_mobile, '\D', '', 'g'), p_role, p_department, crypt(COALESCE(NULLIF(trim(p_password), ''), '1234'), gen_salt('bf', 10)))
  RETURNING * INTO v_emp;

  RETURN jsonb_build_object(
    'employee', jsonb_build_object(
      'id', v_emp.id,
      'empCode', v_emp.emp_code,
      'nameHi', v_emp.name_hi,
      'nameEn', v_emp.name_en,
      'mobile', v_emp.mobile,
      'role', v_emp.role,
      'department', v_emp.department_id,
      'wards', '[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]'::jsonb,
      'active', v_emp.active
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_update_employee(
  p_token TEXT,
  p_id UUID,
  p_name_hi TEXT DEFAULT NULL,
  p_name_en TEXT DEFAULT NULL,
  p_mobile TEXT DEFAULT NULL,
  p_role TEXT DEFAULT NULL,
  p_department TEXT DEFAULT NULL,
  p_active BOOLEAN DEFAULT NULL,
  p_password TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_emp employees%ROWTYPE;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  UPDATE employees
  SET name_hi = COALESCE(NULLIF(trim(p_name_hi), ''), name_hi),
      name_en = COALESCE(NULLIF(trim(p_name_en), ''), name_en),
      mobile = COALESCE(NULLIF(regexp_replace(COALESCE(p_mobile, ''), '\D', '', 'g'), ''), mobile),
      role = COALESCE(p_role, role),
      department_id = COALESCE(p_department, department_id),
      active = COALESCE(p_active, active),
      password_hash = CASE WHEN p_password IS NOT NULL AND length(trim(p_password)) >= 4 THEN crypt(trim(p_password), gen_salt('bf', 10)) ELSE password_hash END,
      updated_at = NOW()
  WHERE id = p_id
  RETURNING * INTO v_emp;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('employee', NULL);
  END IF;

  RETURN jsonb_build_object(
    'employee', jsonb_build_object(
      'id', v_emp.id,
      'empCode', v_emp.emp_code,
      'nameHi', v_emp.name_hi,
      'nameEn', v_emp.name_en,
      'mobile', v_emp.mobile,
      'role', v_emp.role,
      'department', v_emp.department_id,
      'wards', '[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]'::jsonb,
      'active', v_emp.active
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_delete_employee(p_token TEXT, p_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  DELETE FROM employees WHERE id = p_id;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_add_work(p_token TEXT, p_work JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_id TEXT;
  v_photos JSONB;
  v_primary_photo TEXT;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  v_id := 'ACH-' || (extract(epoch FROM NOW()) * 1000)::bigint::text;
  v_photos := COALESCE(p_work->'photos', '[]'::jsonb);
  IF jsonb_typeof(v_photos) <> 'array' THEN
    v_photos := '[]'::jsonb;
  END IF;
  v_primary_photo := COALESCE(NULLIF(trim(p_work->>'photo'), ''), NULLIF(trim(v_photos->>0), ''));
  INSERT INTO municipal_works (
    id, title_hi, title_en, category, category_label_hi, category_label_en,
    description_hi, description_en, completion_date, ward_id, ward_name_hi, ward_name_en,
    budget, key_metric_value, key_metric_label_hi, key_metric_label_en,
    photo_before_url, photo_after_url, photo_url, photos_json, status_badge_hi, status_badge_en
  ) VALUES (
    v_id, p_work->>'titleHi', p_work->>'titleEn', p_work->>'category',
    COALESCE(p_work->>'categoryLabelHi', ''), COALESCE(p_work->>'categoryLabelEn', ''),
    COALESCE(p_work->>'descriptionHi', ''), COALESCE(p_work->>'descriptionEn', ''),
    COALESCE(p_work->>'completionDate', ''), NULLIF(p_work->>'ward', '')::INTEGER,
    p_work->>'wardNameHi', p_work->>'wardNameEn', p_work->>'budget',
    p_work->'keyMetric'->>'value', p_work->'keyMetric'->>'labelHi', p_work->'keyMetric'->>'labelEn',
    NULLIF(trim(COALESCE(p_work->>'photoBefore', '')), ''),
    NULLIF(trim(COALESCE(p_work->>'photoAfter', '')), ''),
    v_primary_photo,
    v_photos,
    COALESCE(p_work->>'statusBadgeHi', 'कार्य पूर्ण'), COALESCE(p_work->>'statusBadgeEn', 'Completed')
  );
  RETURN jsonb_build_object('id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_update_work(p_token TEXT, p_id TEXT, p_patch JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_has_photos BOOLEAN;
  v_photos JSONB;
  v_primary_photo TEXT;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  v_has_photos := (p_patch ? 'photos') AND jsonb_typeof(p_patch->'photos') = 'array';
  v_photos := CASE WHEN v_has_photos THEN p_patch->'photos' ELSE '[]'::jsonb END;
  v_primary_photo := COALESCE(
    NULLIF(trim(COALESCE(p_patch->>'photo', '')), ''),
    CASE WHEN v_has_photos THEN NULLIF(trim(COALESCE(v_photos->>0, '')), '') ELSE NULL END
  );
  UPDATE municipal_works
  SET title_hi = COALESCE(p_patch->>'titleHi', title_hi),
      title_en = COALESCE(p_patch->>'titleEn', title_en),
      category = COALESCE(p_patch->>'category', category),
      category_label_hi = COALESCE(p_patch->>'categoryLabelHi', category_label_hi),
      category_label_en = COALESCE(p_patch->>'categoryLabelEn', category_label_en),
      description_hi = COALESCE(p_patch->>'descriptionHi', description_hi),
      description_en = COALESCE(p_patch->>'descriptionEn', description_en),
      completion_date = COALESCE(p_patch->>'completionDate', completion_date),
      ward_id = CASE
        WHEN p_patch ? 'ward' THEN NULLIF(p_patch->>'ward', '')::INTEGER
        ELSE ward_id
      END,
      budget = COALESCE(p_patch->>'budget', budget),
      key_metric_value = CASE
        WHEN p_patch ? 'keyMetric' THEN NULLIF(p_patch->'keyMetric'->>'value', '')
        ELSE key_metric_value
      END,
      key_metric_label_hi = CASE
        WHEN p_patch ? 'keyMetric' THEN NULLIF(p_patch->'keyMetric'->>'labelHi', '')
        ELSE key_metric_label_hi
      END,
      key_metric_label_en = CASE
        WHEN p_patch ? 'keyMetric' THEN NULLIF(p_patch->'keyMetric'->>'labelEn', '')
        ELSE key_metric_label_en
      END,
      photo_before_url = CASE
        WHEN p_patch ? 'photoBefore' THEN NULLIF(trim(COALESCE(p_patch->>'photoBefore', '')), '')
        ELSE photo_before_url
      END,
      photo_after_url = CASE
        WHEN p_patch ? 'photoAfter' THEN NULLIF(trim(COALESCE(p_patch->>'photoAfter', '')), '')
        ELSE photo_after_url
      END,
      photo_url = CASE
        WHEN v_has_photos OR (p_patch ? 'photo') THEN v_primary_photo
        ELSE photo_url
      END,
      photos_json = CASE
        WHEN v_has_photos THEN v_photos
        ELSE photos_json
      END,
      status_badge_hi = COALESCE(p_patch->>'statusBadgeHi', status_badge_hi),
      status_badge_en = COALESCE(p_patch->>'statusBadgeEn', status_badge_en),
      updated_at = NOW()
  WHERE id = p_id;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_delete_work(p_token TEXT, p_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  DELETE FROM municipal_works WHERE id = p_id;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_add_news(p_token TEXT, p_news JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_id TEXT;
  v_photos JSONB;
  v_primary_photo TEXT;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  v_id := 'NEWS-' || (extract(epoch FROM NOW()) * 1000)::bigint::text;
  v_photos := COALESCE(p_news->'photos', '[]'::jsonb);
  IF jsonb_typeof(v_photos) <> 'array' THEN
    v_photos := '[]'::jsonb;
  END IF;
  v_primary_photo := COALESCE(NULLIF(trim(COALESCE(p_news->>'photo', '')), ''), NULLIF(trim(COALESCE(v_photos->>0, '')), ''));
  INSERT INTO news_articles (
    id, title_hi, title_en, category, category_label_hi, category_label_en,
    published_date, time_hi, time_en, is_today, is_breaking,
    summary_hi, summary_en, content_hi, content_en, source_dept_hi, source_dept_en, photo_url, photos_json
  ) VALUES (
    v_id, p_news->>'titleHi', p_news->>'titleEn', p_news->>'category',
    COALESCE(p_news->>'categoryLabelHi', ''), COALESCE(p_news->>'categoryLabelEn', ''),
    COALESCE(NULLIF(p_news->>'date', '')::DATE, CURRENT_DATE),
    COALESCE(p_news->>'timeHi', 'आज'), COALESCE(p_news->>'timeEn', 'Today'),
    COALESCE((p_news->>'isToday')::BOOLEAN, TRUE), COALESCE((p_news->>'isBreaking')::BOOLEAN, FALSE),
    COALESCE(p_news->>'summaryHi', ''), COALESCE(p_news->>'summaryEn', ''),
    COALESCE(p_news->>'contentHi', ''), COALESCE(p_news->>'contentEn', ''),
    COALESCE(p_news->>'sourceDeptHi', ''), COALESCE(p_news->>'sourceDeptEn', ''),
    v_primary_photo, v_photos
  );
  RETURN jsonb_build_object('id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_update_news(p_token TEXT, p_id TEXT, p_patch JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_has_photos BOOLEAN;
  v_photos JSONB;
  v_primary_photo TEXT;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  v_has_photos := (p_patch ? 'photos') AND jsonb_typeof(p_patch->'photos') = 'array';
  v_photos := CASE WHEN v_has_photos THEN p_patch->'photos' ELSE '[]'::jsonb END;
  v_primary_photo := COALESCE(
    NULLIF(trim(COALESCE(p_patch->>'photo', '')), ''),
    CASE WHEN v_has_photos THEN NULLIF(trim(COALESCE(v_photos->>0, '')), '') ELSE NULL END
  );
  UPDATE news_articles
  SET title_hi = COALESCE(p_patch->>'titleHi', title_hi),
      title_en = COALESCE(p_patch->>'titleEn', title_en),
      category = COALESCE(p_patch->>'category', category),
      category_label_hi = COALESCE(p_patch->>'categoryLabelHi', category_label_hi),
      category_label_en = COALESCE(p_patch->>'categoryLabelEn', category_label_en),
      published_date = COALESCE(NULLIF(p_patch->>'date', '')::DATE, published_date),
      time_hi = COALESCE(NULLIF(trim(COALESCE(p_patch->>'timeHi', '')), ''), time_hi),
      time_en = COALESCE(NULLIF(trim(COALESCE(p_patch->>'timeEn', '')), ''), time_en),
      is_today = COALESCE((p_patch->>'isToday')::BOOLEAN, is_today),
      is_breaking = COALESCE((p_patch->>'isBreaking')::BOOLEAN, is_breaking),
      summary_hi = COALESCE(p_patch->>'summaryHi', summary_hi),
      summary_en = COALESCE(p_patch->>'summaryEn', summary_en),
      content_hi = COALESCE(p_patch->>'contentHi', content_hi),
      content_en = COALESCE(p_patch->>'contentEn', content_en),
      source_dept_hi = COALESCE(p_patch->>'sourceDeptHi', source_dept_hi),
      source_dept_en = COALESCE(p_patch->>'sourceDeptEn', source_dept_en),
      photo_url = CASE
        WHEN v_has_photos OR (p_patch ? 'photo') THEN v_primary_photo
        ELSE photo_url
      END,
      photos_json = CASE
        WHEN v_has_photos THEN v_photos
        ELSE photos_json
      END,
      updated_at = NOW()
  WHERE id = p_id;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_delete_news(p_token TEXT, p_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  DELETE FROM news_articles WHERE id = p_id;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_add_notice(p_token TEXT, p_notice JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_id TEXT;
  v_type TEXT;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  v_id := 'NOT-' || (extract(epoch FROM NOW()) * 1000)::bigint::text;
  v_type := CASE WHEN p_notice->>'type' IN ('navratri', 'tender', 'water') THEN p_notice->>'type' ELSE 'general' END;
  INSERT INTO notices (id, title_hi, title_en, body_hi, body_en, notice_date, department_hi, department_en, type)
  VALUES (
    v_id, p_notice->>'titleHi', p_notice->>'titleEn', p_notice->>'bodyHi', p_notice->>'bodyEn',
    COALESCE(NULLIF(p_notice->>'date', '')::DATE, CURRENT_DATE),
    COALESCE(p_notice->>'refNo', ''), COALESCE(p_notice->>'refNo', ''), v_type
  );
  RETURN jsonb_build_object('id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_update_notice(p_token TEXT, p_id TEXT, p_patch JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  UPDATE notices
  SET title_hi = COALESCE(p_patch->>'titleHi', title_hi),
      title_en = COALESCE(p_patch->>'titleEn', title_en),
      body_hi = COALESCE(p_patch->>'bodyHi', body_hi),
      body_en = COALESCE(p_patch->>'bodyEn', body_en),
      department_en = COALESCE(p_patch->>'refNo', department_en),
      type = COALESCE(CASE WHEN p_patch->>'type' = 'notice' THEN 'general' ELSE p_patch->>'type' END, type)
  WHERE id = p_id;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_delete_notice(p_token TEXT, p_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  DELETE FROM notices WHERE id = p_id;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_update_temple_feed(p_token TEXT, p_patch JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin']);
  UPDATE temple_live_feed
  SET crowd_level = COALESCE(CASE WHEN p_patch->>'crowdLevel' = 'medium' THEN 'moderate' ELSE p_patch->>'crowdLevel' END, crowd_level),
      ropeway_note_hi = COALESCE(p_patch->>'ropewayStatusHi', ropeway_note_hi),
      ropeway_note_en = COALESCE(p_patch->>'ropewayStatusEn', ropeway_note_en),
      stairs_note_hi = COALESCE(p_patch->>'stairsNoteHi', stairs_note_hi),
      stairs_note_en = COALESCE(p_patch->>'stairsNoteEn', stairs_note_en),
      aarti_timings_json = COALESCE(p_patch->'darshanTimings', aarti_timings_json),
      facilities_json = jsonb_strip_nulls(
        COALESCE(facilities_json, '{}'::jsonb) || jsonb_build_object(
          'toiletsWaterNoteHi', p_patch->>'toiletsWaterNoteHi',
          'toiletsWaterNoteEn', p_patch->>'toiletsWaterNoteEn',
          'parkingZones', p_patch->'parkingZones'
        )
      ),
      updated_at = NOW()
  WHERE id = 1;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_get_tanker_bookings(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_rows JSONB;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin', 'dept_officer', 'cmo', 'mayor']);
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id,
    'citizenMobile', citizen_mobile,
    'citizenName', citizen_name,
    'ward', ward_id,
    'deliveryAddress', address,
    'lat', lat,
    'lng', lng,
    'deliveryDate', preferred_date::text,
    'deliverySlot', preferred_slot,
    'capacityLiters', capacity_liters,
    'purpose', purpose,
    'remarks', notes,
    'status', status,
    'bookedAt', created_at,
    'vehicleNo', vehicle_number,
    'driverName', assigned_driver_name
  ) ORDER BY created_at DESC), '[]'::jsonb) INTO v_rows
  FROM water_tanker_bookings;

  RETURN jsonb_build_object('bookings', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_update_tanker_booking(p_token TEXT, p_id TEXT, p_patch JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_booking water_tanker_bookings%ROWTYPE;
  v_actor TEXT;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin', 'dept_officer']);
  v_actor := COALESCE(v_sess.name, v_sess.emp_code);
  UPDATE water_tanker_bookings
  SET status = COALESCE(p_patch->>'status', status),
      assigned_driver_name = COALESCE(p_patch->>'driverName', p_patch->>'assignedDriver', assigned_driver_name),
      vehicle_number = COALESCE(p_patch->>'vehicleNo', p_patch->>'vehicleNumber', vehicle_number),
      notes = COALESCE(p_patch->>'remarks', p_patch->>'notes', notes),
      updated_at = NOW()
  WHERE id = p_id
  RETURNING * INTO v_booking;

  IF FOUND THEN
    PERFORM public._app_notify_request_stakeholders(
      NULL,
      v_booking.citizen_mobile,
      'water',
      NULL,
      NULL,
      'employee',
      NULL,
      v_sess.user_id,
      'पानी टैंकर बुकिंग ' || p_id || ' अपडेट',
      'Water Tanker Booking ' || p_id || ' Updated',
      v_actor || ' द्वारा स्थिति अद्यतित: ' || v_booking.status || COALESCE(' (' || NULLIF(v_booking.notes, '') || ')', ''),
      'Updated to ' || v_booking.status || ' by ' || v_actor || COALESCE(' — ' || NULLIF(v_booking.notes, ''), '.'),
      'Push'
    );
  END IF;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_get_jcb_bookings(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_rows JSONB;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin', 'dept_officer', 'cmo', 'mayor']);
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id,
    'citizenMobile', citizen_mobile,
    'citizenName', citizen_name,
    'ward', ward_id,
    'worksiteAddress', address,
    'lat', lat,
    'lng', lng,
    'bookingDate', preferred_date::text,
    'shift', 'morning',
    'machineryType', 'backhoe_loader',
    'workType', work_type,
    'durationHours', duration_hours,
    'remarks', COALESCE(notes, description),
    'status', status,
    'bookedAt', created_at,
    'operatorName', assigned_operator_name
  ) ORDER BY created_at DESC), '[]'::jsonb) INTO v_rows
  FROM jcb_bookings;

  RETURN jsonb_build_object('bookings', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_update_jcb_booking(p_token TEXT, p_id TEXT, p_patch JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess app_sessions%ROWTYPE;
  v_booking jcb_bookings%ROWTYPE;
  v_actor TEXT;
BEGIN
  v_sess := public._app_require_employee(p_token, ARRAY['admin', 'dept_officer']);
  v_actor := COALESCE(v_sess.name, v_sess.emp_code);
  UPDATE jcb_bookings
  SET status = COALESCE(p_patch->>'status', status),
      assigned_operator_name = COALESCE(p_patch->>'operatorName', p_patch->>'assignedOperator', assigned_operator_name),
      vehicle_number = COALESCE(p_patch->>'vehicleNumber', vehicle_number),
      notes = COALESCE(p_patch->>'remarks', p_patch->>'notes', notes),
      updated_at = NOW()
  WHERE id = p_id
  RETURNING * INTO v_booking;

  IF FOUND THEN
    PERFORM public._app_notify_request_stakeholders(
      NULL,
      v_booking.citizen_mobile,
      'roads',
      NULL,
      NULL,
      'employee',
      NULL,
      v_sess.user_id,
      'JCB बुकिंग ' || p_id || ' अपडेट',
      'JCB Booking ' || p_id || ' Updated',
      v_actor || ' द्वारा स्थिति अद्यतित: ' || v_booking.status || COALESCE(' (' || NULLIF(v_booking.notes, '') || ')', ''),
      'Updated to ' || v_booking.status || ' by ' || v_actor || COALESCE(' — ' || NULLIF(v_booking.notes, ''), '.'),
      'Push'
    );
  END IF;
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. RPC EXECUTION GRANTS
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  r TEXT;
  fn TEXT;
  internal_fns TEXT[] := ARRAY[
    '_app_create_session(text,uuid,text,text,text,text,text)',
    '_app_get_session(text)',
    '_app_require_citizen(text)',
    '_app_require_employee(text,text[])',
    '_app_require_otp_server(text)',
    '_app_complaint_history_json(text)',
    '_app_log_complaint_activity(text,text,text,text,uuid,text,text,text,text,text,text,text,text)',
    '_app_notify_request_stakeholders(text,text,text,uuid,uuid,text,text,uuid,text,text,text,text,text)'
  ];
  public_fns TEXT[] := ARRAY[
    'rpc_public_bootstrap()',
    'rpc_public_works()',
    'rpc_public_news()',
    'rpc_upload_media(text,text,text,text,text)',
    'rpc_get_media_batch(uuid[])',
    'rpc_citizen_otp_send(text,text)',
    'rpc_citizen_otp_verify(text,text,text,integer,text,text)',
    'rpc_otp_mc_prepare(text,text,text)',
    'rpc_otp_mc_record(text,text,text,text)',
    'rpc_otp_mc_lookup(text,text)',
    'rpc_otp_mc_fail(uuid,text)',
    'rpc_otp_mc_complete(text,uuid,text,integer,text,text,text)',
    'rpc_citizen_pin_login(text,text)',
    'rpc_citizen_me(text)',
    'rpc_citizen_update_profile(text,text,integer)',
    'rpc_citizen_delete_me(text)',
    'rpc_officer_login(text,text)',
    'rpc_officer_me(text)',
    'rpc_logout(text)',
    'rpc_citizen_get_complaints(text)',
    'rpc_citizen_create_complaint(text,text,integer,text,double precision,double precision,text,text)',
    'rpc_citizen_rate_complaint(text,text,integer,text)',
    'rpc_citizen_reopen_complaint(text,text,text)',
    'rpc_citizen_get_tanker_bookings(text)',
    'rpc_citizen_create_tanker_booking(text,integer,text,double precision,double precision,integer,text,date,text,text)',
    'rpc_citizen_get_jcb_bookings(text)',
    'rpc_citizen_create_jcb_booking(text,integer,text,double precision,double precision,text,integer,date,text,text)',
    'rpc_citizen_get_notifications(text)',
    'rpc_citizen_mark_notifications_read(text)',
    'rpc_citizen_mark_notification_read(text,uuid)',
    'rpc_officer_get_complaints(text)',
    'rpc_officer_get_notifications(text)',
    'rpc_officer_mark_notifications_read(text)',
    'rpc_officer_mark_notification_read(text,uuid)',
    'rpc_officer_assign_complaint(text,text,uuid,text)',
    'rpc_officer_add_directive(text,text,text)',
    'rpc_officer_start_work(text,text)',
    'rpc_officer_resolve_complaint(text,text,text,text)',
    'rpc_admin_get_employees(text)',
    'rpc_admin_add_employee(text,text,text,text,text,text,text,text)',
    'rpc_admin_update_employee(text,uuid,text,text,text,text,text,boolean,text)',
    'rpc_admin_delete_employee(text,uuid)',
    'rpc_admin_add_work(text,jsonb)',
    'rpc_admin_update_work(text,text,jsonb)',
    'rpc_admin_delete_work(text,text)',
    'rpc_admin_add_news(text,jsonb)',
    'rpc_admin_update_news(text,text,jsonb)',
    'rpc_admin_delete_news(text,text)',
    'rpc_admin_add_notice(text,jsonb)',
    'rpc_admin_update_notice(text,text,jsonb)',
    'rpc_admin_delete_notice(text,text)',
    'rpc_admin_update_temple_feed(text,jsonb)',
    'rpc_admin_get_tanker_bookings(text)',
    'rpc_admin_update_tanker_booking(text,text,jsonb)',
    'rpc_admin_get_jcb_bookings(text)',
    'rpc_admin_update_jcb_booking(text,text,jsonb)'
  ];
BEGIN
  FOREACH fn IN ARRAY internal_fns LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM %I', fn, r);
      END IF;
    END LOOP;
  END LOOP;

  FOREACH fn IN ARRAY public_fns LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO %I', fn, r);
      END IF;
    END LOOP;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
