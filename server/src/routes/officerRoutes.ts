import bcrypt from 'bcryptjs';
import { Response, Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth, requireEmployeeRoles } from '../middleware/auth.js';
import { notifyRequestStakeholders } from '../services/notificationService.js';
import { COMPLAINT_HISTORY_SELECT_SQL, recordComplaintActivity } from '../services/activityService.js';

export const officerRoutes = Router();

officerRoutes.use(requireAuth, requireEmployeeRoles('field_staff', 'dept_officer', 'cmo', 'mayor', 'admin'));

// Scoped complaints endpoint: Field Staff sees assigned only; Dept Officer sees dept only; CMO/Mayor/Admin sees all
officerRoutes.get('/complaints', async (req, res) => {
  const { role, sub, departmentId } = req.auth!;
  let whereClause = '';
  const params: unknown[] = [];

  if (role === 'field_staff') {
    whereClause = `WHERE c.assigned_to = $1`;
    params.push(sub);
  } else if (role === 'dept_officer' && departmentId && departmentId !== 'all') {
    if (departmentId === 'water') {
      whereClause = `WHERE c.category_id IN ('water', 'handpump')`;
    } else {
      whereClause = `WHERE c.category_id = $1`;
      params.push(departmentId);
    }
  }

  const rows = await query(
    `SELECT c.id, c.citizen_mobile AS mobile, c.citizen_name AS name, c.ward_id AS ward,
            c.category_id AS category, c.landmark, c.lat, c.lng, c.description,
            c.before_photo_url AS "beforePhoto", c.after_photo_url AS "afterPhoto",
            c.created_at AS "createdAt", c.status, c.assigned_to AS "assignedTo",
            c.rating, c.feedback_comment AS "feedbackComment", c.reopen_count AS "reopenCount",
            ${COMPLAINT_HISTORY_SELECT_SQL} AS history
     FROM complaints c
     ${whereClause}
     ORDER BY c.created_at DESC`,
    params
  );

  res.json({ complaints: rows.rows });
});

// Dept Officer / CMO / Mayor / Admin assigns complaint to field staff
officerRoutes.post(
  '/complaints/:id/assign',
  requireEmployeeRoles('dept_officer', 'cmo', 'mayor', 'admin'),
  async (req, res) => {
    const schema = z.object({
      staffId: z.string().uuid(),
      note: z.string().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid staffId is required' });
      return;
    }

    const existingRes = await query<{
      citizen_mobile: string;
      category_id: string;
      assigned_to: string | null;
    }>(`SELECT citizen_mobile, category_id, assigned_to FROM complaints WHERE id = $1`, [req.params.id]);
    const existing = existingRes.rows[0];
    const staffRes = await query<{ name_hi: string; name_en: string }>(
      `SELECT name_hi, name_en FROM employees WHERE id = $1`,
      [parsed.data.staffId]
    );
    const staff = staffRes.rows[0];
    const cleanNote = parsed.data.note?.trim();
    const priorAssignHistRes = await query(
      `SELECT 1 FROM complaint_history WHERE complaint_id = $1 AND status = 'Assigned' LIMIT 1`,
      [req.params.id]
    );
    const prevStaffRes = existing?.assigned_to
      ? await query<{ name_hi: string; name_en: string }>(
          `SELECT name_hi, name_en FROM employees WHERE id = $1`,
          [existing.assigned_to]
        )
      : null;
    const prevStaff = prevStaffRes?.rows[0];
    const isReassign = Boolean(existing?.assigned_to) || (priorAssignHistRes.rowCount || 0) > 0;
    const prevStaffHi = prevStaff?.name_hi || prevStaff?.name_en || null;
    const prevStaffEn = prevStaff?.name_en || prevStaff?.name_hi || null;
    const staffHi = staff?.name_hi || staff?.name_en || 'फील्ड स्टाफ';
    const staffEn = staff?.name_en || staff?.name_hi || 'field staff';

    await query(
      `UPDATE complaints SET assigned_to = $1, status = 'Assigned', updated_at = NOW() WHERE id = $2`,
      [parsed.data.staffId, req.params.id]
    );
    const activity = await recordComplaintActivity({
      complaintId: req.params.id,
      status: 'Assigned',
      note: isReassign
        ? prevStaffEn
          ? `Reassigned from ${prevStaffEn} to ${staffEn}.`
          : `Reassigned to ${staffEn}.`
        : `Assigned to ${staffEn}.`,
      actionEn: isReassign ? 'Reassigned' : 'Assigned',
      actionHi: isReassign ? 'पुनः सौंपी गई (Reassigned)' : 'सौंपी गई (Assigned)',
      remark: cleanNote || null,
      prevAssigneeEn: isReassign ? prevStaffEn : null,
      prevAssigneeHi: isReassign ? prevStaffHi : null,
      newAssigneeEn: staffEn,
      newAssigneeHi: staffHi,
      auth: req.auth!,
    });
    const actorName = activity.actor.actorName;

    if (existing) {
      await notifyRequestStakeholders({
        complaintId: req.params.id,
        citizenMobile: existing.citizen_mobile,
        categoryId: existing.category_id,
        assignedTo: parsed.data.staffId,
        extraEmployeeId: existing.assigned_to,
        actorType: 'employee',
        actorEmployeeId: req.auth!.sub,
        titleHi: `शिकायत ${req.params.id} सौंपी गई`,
        titleEn: `Request ${req.params.id} Assigned`,
        bodyHi: `${actorName} द्वारा ${staff?.name_hi || 'फील्ड स्टाफ'} को कार्य सौंपा गया${cleanNote ? `: ${cleanNote}` : '।'}`,
        bodyEn: `${actorName} assigned the request to ${staff?.name_en || 'field staff'}${cleanNote ? `: ${cleanNote}` : '.'}`,
        channel: 'Push',
      });
    }
    res.json({ ok: true });
  }
);

// CMO / Mayor / Dept Officer / Admin directive note
officerRoutes.post(
  '/complaints/:id/directive',
  requireEmployeeRoles('dept_officer', 'cmo', 'mayor', 'admin'),
  async (req, res) => {
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (!note) {
      res.status(400).json({ error: 'Directive note is required' });
      return;
    }
    const existing = await query<{
      status: string;
      citizen_mobile: string;
      category_id: string;
      assigned_to: string | null;
    }>(`SELECT status, citizen_mobile, category_id, assigned_to FROM complaints WHERE id = $1`, [
      req.params.id,
    ]);
    const comp = existing.rows[0];
    const status = comp?.status || 'Assigned';
    const activity = await recordComplaintActivity({
      complaintId: req.params.id,
      status,
      note,
      actionEn: 'Official Remark / Directive Added',
      actionHi: 'अधिकारी टिप्पणी / निर्देश दर्ज',
      remark: note,
      auth: req.auth!,
    });
    const actorName = activity.actor.actorName;
    if (comp) {
      await notifyRequestStakeholders({
        complaintId: req.params.id,
        citizenMobile: comp.citizen_mobile,
        categoryId: comp.category_id,
        assignedTo: comp.assigned_to,
        actorType: 'employee',
        actorEmployeeId: req.auth!.sub,
        titleHi: `शिकायत ${req.params.id} पर अधिकारी टिप्पणी`,
        titleEn: `Officer Remark on ${req.params.id}`,
        bodyHi: `${actorName}: ${note}`,
        bodyEn: `${actorName}: ${note}`,
        channel: 'Info',
      });
    }
    res.json({ ok: true });
  }
);

// Field staff starts work
officerRoutes.post(
  '/complaints/:id/start',
  requireEmployeeRoles('field_staff', 'dept_officer', 'admin'),
  async (req, res) => {
    const existing = await query<{
      citizen_mobile: string;
      category_id: string;
      assigned_to: string | null;
    }>(`SELECT citizen_mobile, category_id, assigned_to FROM complaints WHERE id = $1`, [req.params.id]);
    const comp = existing.rows[0];

    await query(`UPDATE complaints SET status = 'In progress', updated_at = NOW() WHERE id = $1`, [req.params.id]);
    const activity = await recordComplaintActivity({
      complaintId: req.params.id,
      status: 'In progress',
      note: 'Work started on site by field staff.',
      actionEn: 'Work Started on Site',
      actionHi: 'स्थल पर कार्य प्रारंभ',
      auth: req.auth!,
    });
    const actorName = activity.actor.actorName;
    if (comp) {
      await notifyRequestStakeholders({
        complaintId: req.params.id,
        citizenMobile: comp.citizen_mobile,
        categoryId: comp.category_id,
        assignedTo: comp.assigned_to,
        actorType: 'employee',
        actorEmployeeId: req.auth!.sub,
        titleHi: `कार्य प्रारंभ: ${req.params.id}`,
        titleEn: `Work Started: ${req.params.id}`,
        bodyHi: `${actorName} द्वारा मौके पर कार्य प्रारंभ किया गया (In progress)।`,
        bodyEn: `On-site work started by ${actorName} (Status: In progress).`,
        channel: 'Push',
      });
    }
    res.json({ ok: true });
  }
);

// Field staff marks resolved with after-photo + remark
officerRoutes.post(
  '/complaints/:id/resolve',
  requireEmployeeRoles('field_staff', 'dept_officer', 'admin'),
  async (req, res) => {
    const schema = z.object({
      afterPhoto: z.string().min(5),
      remark: z.string().min(5).max(1000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Resolution photo and remark (min 5 chars) are required' });
      return;
    }

    const existing = await query<{
      citizen_mobile: string;
      category_id: string;
      assigned_to: string | null;
    }>(`SELECT citizen_mobile, category_id, assigned_to FROM complaints WHERE id = $1`, [req.params.id]);
    const comp = existing.rows[0];
    const cleanRemark = parsed.data.remark.trim();

    await query(
      `UPDATE complaints SET status = 'Resolved', after_photo_url = $1, resolved_at = NOW(), updated_at = NOW() WHERE id = $2`,
      [parsed.data.afterPhoto, req.params.id]
    );
    const activity = await recordComplaintActivity({
      complaintId: req.params.id,
      status: 'Resolved',
      note: cleanRemark,
      actionEn: 'Complaint Resolved with Photo Evidence',
      actionHi: 'फोटो साक्ष्य सहित शिकायत निराकृत',
      remark: cleanRemark,
      auth: req.auth!,
    });
    const actorName = activity.actor.actorName;
    if (comp) {
      await notifyRequestStakeholders({
        complaintId: req.params.id,
        citizenMobile: comp.citizen_mobile,
        categoryId: comp.category_id,
        assignedTo: comp.assigned_to,
        actorType: 'employee',
        actorEmployeeId: req.auth!.sub,
        titleHi: `शिकायत ${req.params.id} निराकृत हुई`,
        titleEn: `Request ${req.params.id} Resolved`,
        bodyHi: `${actorName} द्वारा निराकरण पूर्ण: ${cleanRemark}`,
        bodyEn: `Resolved by ${actorName}: ${cleanRemark}`,
        channel: 'SMS',
      });
    }
    res.json({ ok: true });
  }
);

officerRoutes.get('/notifications', async (req, res) => {
  const rows = await query(
    `SELECT id, title_hi AS "titleHi", title_en AS "titleEn", body_hi AS "bodyHi", body_en AS "bodyEn",
            channel, is_read AS read, complaint_id AS "complaintId", target_mobile AS "targetMobile",
            target_employee_id AS "targetEmployeeId", created_at AS time
     FROM notifications
     WHERE target_employee_id = $1
     ORDER BY created_at DESC LIMIT 50`,
    [req.auth!.sub]
  );
  res.json({ notifications: rows.rows });
});

officerRoutes.post('/notifications/read-all', async (req, res) => {
  await query(`UPDATE notifications SET is_read = TRUE WHERE target_employee_id = $1`, [req.auth!.sub]);
  res.json({ ok: true });
});

officerRoutes.post('/notifications/:id/read', async (req, res) => {
  await query(`UPDATE notifications SET is_read = TRUE WHERE id = $1 AND target_employee_id = $2`, [
    req.params.id,
    req.auth!.sub,
  ]);
  res.json({ ok: true });
});

// Admin: Manage Employees & Shared Admin DB Error Helper
function handleAdminDbError(err: unknown, res: Response, fallbackMsg = 'Database operation failed.') {
  const pgErr = err as { code?: string; constraint?: string; detail?: string; message?: string };
  if (pgErr?.code === '23505') {
    if (pgErr.constraint === 'employees_mobile_key' || pgErr.detail?.includes('(mobile)')) {
      res.status(409).json({ error: 'An employee with this mobile number already exists.' });
      return;
    }
    if (pgErr.constraint === 'employees_emp_code_key' || pgErr.detail?.includes('(emp_code)')) {
      res.status(409).json({ error: 'An employee with this employee code already exists.' });
      return;
    }
    res.status(409).json({ error: 'Duplicate record already exists.' });
    return;
  }
  if (pgErr?.code === '23503') {
    res.status(409).json({ error: 'Record is linked to existing entries and cannot be deleted.' });
    return;
  }
  if (pgErr?.code === '23514' || pgErr?.code === '23502' || pgErr?.code === '22P02') {
    res.status(400).json({ error: pgErr.message || 'Invalid field value or constraint violation.' });
    return;
  }
  console.error('[Admin DB Error]', err);
  res.status(500).json({ error: fallbackMsg });
}

officerRoutes.get('/admin/employees', requireEmployeeRoles('admin', 'cmo', 'mayor', 'dept_officer'), async (_req, res) => {
  const rows = await query(
    `SELECT id, emp_code AS "empCode", name_hi AS "nameHi", name_en AS "nameEn", mobile, role, department_id AS department, active, created_at AS "createdAt" FROM employees ORDER BY created_at DESC`
  );
  res.json({ employees: rows.rows });
});

officerRoutes.post('/admin/employees', requireEmployeeRoles('admin'), async (req, res) => {
  const schema = z.object({
    empCode: z.string().min(3).max(32),
    nameHi: z.string().min(2),
    nameEn: z.string().min(2),
    mobile: z.string().regex(/^[6-9]\d{9}$/),
    role: z.enum(['field_staff', 'dept_officer', 'cmo', 'mayor', 'admin']),
    department: z.string().min(2),
    password: z.string().min(4).default('1234'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid employee data' });
    return;
  }

  const d = parsed.data;
  try {
    const hash = await bcrypt.hash(d.password, 10);
    const inserted = await query(
      `INSERT INTO employees (emp_code, name_hi, name_en, mobile, role, department_id, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, emp_code AS "empCode", name_hi AS "nameHi", name_en AS "nameEn", mobile, role, department_id AS department, active, created_at AS "createdAt"`,
      [d.empCode.trim().toUpperCase(), d.nameHi.trim(), d.nameEn.trim(), d.mobile, d.role, d.department, hash]
    );
    res.status(201).json({ employee: inserted.rows[0] });
  } catch (err) {
    handleAdminDbError(err, res, 'Failed to create employee record.');
  }
});

officerRoutes.patch('/admin/employees/:id', requireEmployeeRoles('admin'), async (req, res) => {
  const b = req.body || {};
  try {
    const passwordHash = typeof b.password === 'string' && b.password.length >= 4
      ? await bcrypt.hash(b.password, 10)
      : null;

    const updated = await query(
      `UPDATE employees
       SET name_hi = COALESCE($1, name_hi),
           name_en = COALESCE($2, name_en),
           mobile = COALESCE($3, mobile),
           role = COALESCE($4, role),
           department_id = COALESCE($5, department_id),
           active = COALESCE($6, active),
           password_hash = COALESCE($7, password_hash),
           updated_at = NOW()
       WHERE id = $8
       RETURNING id, emp_code AS "empCode", name_hi AS "nameHi", name_en AS "nameEn", mobile, role, department_id AS department, active`,
      [b.nameHi || null, b.nameEn || null, b.mobile || null, b.role || null, b.department || null, typeof b.active === 'boolean' ? b.active : null, passwordHash, req.params.id]
    );
    res.json({ employee: updated.rows[0] || null });
  } catch (err) {
    handleAdminDbError(err, res, 'Failed to update employee record.');
  }
});

officerRoutes.delete('/admin/employees/:id', requireEmployeeRoles('admin'), async (req, res) => {
  try {
    await query(`DELETE FROM employees WHERE id = $1`, [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    handleAdminDbError(err, res, 'Failed to delete employee record.');
  }
});

// Admin: Manage Municipal Works ("नगरपालिका द्वारा किये गए कार्य")
const workCategorySchema = z.enum(['roads', 'sanitation', 'water', 'pilgrim', 'beautification', 'energy']);
const optionalPhotoSchema = z
  .string()
  .trim()
  .refine((val) => val === '' || /^(https?:\/\/|\/|data:image\/|pgmedia:\/\/)/i.test(val), {
    message: 'Photo URL must start with http://, https://, /, or data:image/',
  })
  .optional()
  .nullable();
const optionalPhotosArraySchema = z
  .array(
    z.string().trim().refine((val) => val === '' || /^(https?:\/\/|\/|data:image\/|pgmedia:\/\/)/i.test(val), {
      message: 'Photo URL must start with http://, https://, /, or data:image/',
    })
  )
  .optional();

officerRoutes.post('/admin/works', requireEmployeeRoles('admin'), async (req, res) => {
  const schema = z.object({
    titleHi: z.string().trim().min(2, 'Hindi title is required'),
    titleEn: z.string().trim().min(2, 'English title is required'),
    category: workCategorySchema,
    categoryLabelHi: z.string().trim().min(1),
    categoryLabelEn: z.string().trim().min(1),
    descriptionHi: z.string().optional(),
    descriptionEn: z.string().optional(),
    completionDate: z.string().optional(),
    ward: z.number().int().min(1).max(30).optional().nullable(),
    wardNameHi: z.string().optional().nullable(),
    wardNameEn: z.string().optional().nullable(),
    budget: z.string().optional().nullable(),
    keyMetric: z.object({ value: z.string(), labelHi: z.string(), labelEn: z.string() }).optional().nullable(),
    photoBefore: optionalPhotoSchema,
    photoAfter: optionalPhotoSchema,
    photo: optionalPhotoSchema,
    photos: optionalPhotosArraySchema,
    statusBadgeHi: z.string().optional(),
    statusBadgeEn: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid municipal work data' });
    return;
  }

  const b = parsed.data;
  const photosList = Array.from(
    new Set(
      [...(b.photos || []), b.photo, b.photoAfter, b.photoBefore]
        .map((p) => (typeof p === 'string' ? p.trim() : ''))
        .filter(Boolean)
    )
  );
  const id = `ACH-${Date.now()}`;
  try {
    const inserted = await query(
      `INSERT INTO municipal_works (
        id, title_hi, title_en, category, category_label_hi, category_label_en,
        description_hi, description_en, completion_date, ward_id, ward_name_hi, ward_name_en,
        budget, key_metric_value, key_metric_label_hi, key_metric_label_en,
        photo_before_url, photo_after_url, photo_url, photos_json, status_badge_hi, status_badge_en
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,$21,$22)
      RETURNING id`,
      [
        id, b.titleHi, b.titleEn, b.category, b.categoryLabelHi, b.categoryLabelEn,
        b.descriptionHi?.trim() || '', b.descriptionEn?.trim() || '', b.completionDate || '', b.ward ?? null,
        b.wardNameHi || null, b.wardNameEn || null, b.budget || null,
        b.keyMetric?.value || null, b.keyMetric?.labelHi || null, b.keyMetric?.labelEn || null,
        b.photoBefore || null, b.photoAfter || null, b.photo || photosList[0] || null,
        JSON.stringify(photosList),
        b.statusBadgeHi || 'कार्य पूर्ण', b.statusBadgeEn || 'Completed',
      ]
    );
    res.status(201).json({ id: inserted.rows[0].id });
  } catch (err) {
    handleAdminDbError(err, res, 'Failed to create municipal work.');
  }
});

officerRoutes.patch('/admin/works/:id', requireEmployeeRoles('admin'), async (req, res) => {
  const b = req.body || {};
  const hasWardField = Object.prototype.hasOwnProperty.call(b, 'ward');
  const nextWard = hasWardField ? (b.ward ?? null) : null;
  const hasPhotoBefore = Object.prototype.hasOwnProperty.call(b, 'photoBefore');
  const hasPhotoAfter = Object.prototype.hasOwnProperty.call(b, 'photoAfter');
  const hasPhotos = Array.isArray(b.photos);
  const hasKeyMetric = Object.prototype.hasOwnProperty.call(b, 'keyMetric');
  const keyMetric =
    hasKeyMetric && b.keyMetric && typeof b.keyMetric === 'object' ? b.keyMetric : null;
  const cleanPhotos = hasPhotos
    ? (b.photos as unknown[]).map((p) => (typeof p === 'string' ? p.trim() : '')).filter(Boolean)
    : [];
  const primaryPhoto = b.photo || (hasPhotos ? cleanPhotos[0] || null : null);
  try {
    await query(
      `UPDATE municipal_works
       SET title_hi = COALESCE($1, title_hi),
           title_en = COALESCE($2, title_en),
           category = COALESCE($3, category),
           category_label_hi = COALESCE($4, category_label_hi),
           category_label_en = COALESCE($5, category_label_en),
           description_hi = COALESCE($6, description_hi),
           description_en = COALESCE($7, description_en),
           completion_date = COALESCE($8, completion_date),
           ward_id = CASE WHEN $9::BOOLEAN THEN $10::INTEGER ELSE ward_id END,
           budget = COALESCE($11, budget),
           photo_before_url = CASE WHEN $12::BOOLEAN THEN $13 ELSE photo_before_url END,
           photo_after_url = CASE WHEN $14::BOOLEAN THEN $15 ELSE photo_after_url END,
           photo_url = CASE WHEN $16::BOOLEAN THEN $17 ELSE COALESCE($17, photo_url) END,
           photos_json = CASE WHEN $16::BOOLEAN THEN $18::jsonb ELSE photos_json END,
           status_badge_hi = COALESCE($19, status_badge_hi),
           status_badge_en = COALESCE($20, status_badge_en),
           key_metric_value = CASE WHEN $21::BOOLEAN THEN $22 ELSE key_metric_value END,
           key_metric_label_hi = CASE WHEN $21::BOOLEAN THEN $23 ELSE key_metric_label_hi END,
           key_metric_label_en = CASE WHEN $21::BOOLEAN THEN $24 ELSE key_metric_label_en END,
           updated_at = NOW()
       WHERE id = $25`,
      [
        b.titleHi || null, b.titleEn || null, b.category || null,
        b.categoryLabelHi || null, b.categoryLabelEn || null,
        b.descriptionHi || null, b.descriptionEn || null, b.completionDate || null,
        hasWardField, nextWard, b.budget || null,
        hasPhotoBefore, b.photoBefore || null, hasPhotoAfter, b.photoAfter || null,
        hasPhotos, primaryPhoto, JSON.stringify(cleanPhotos),
        b.statusBadgeHi || null, b.statusBadgeEn || null,
        hasKeyMetric,
        keyMetric?.value || null,
        keyMetric?.labelHi || null,
        keyMetric?.labelEn || null,
        req.params.id,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    handleAdminDbError(err, res, 'Failed to update municipal work.');
  }
});

officerRoutes.delete('/admin/works/:id', requireEmployeeRoles('admin'), async (req, res) => {
  try {
    await query(`DELETE FROM municipal_works WHERE id = $1`, [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    handleAdminDbError(err, res, 'Failed to delete municipal work.');
  }
});

// Admin: Manage City News ("नगर समाचार अपडेट")
const newsCategorySchema = z.enum(['announcement', 'sanitation', 'water', 'temple', 'civic', 'alert']);

function formatIstTimeLabels(date: Date = new Date()): { timeHi: string; timeEn: string } {
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(date);
  const hour = (parts.find((p) => p.type === 'hour')?.value || '12').padStart(2, '0');
  const minute = (parts.find((p) => p.type === 'minute')?.value || '00').padStart(2, '0');
  const dayPeriod = (parts.find((p) => p.type === 'dayPeriod')?.value || 'AM').toUpperCase();
  const isPm = dayPeriod.startsWith('P');
  return {
    timeHi: `${hour}:${minute} ${isPm ? 'अपराह्न' : 'पूर्वाह्न'}`,
    timeEn: `${hour}:${minute} ${isPm ? 'PM' : 'AM'}`,
  };
}

officerRoutes.post('/admin/news', requireEmployeeRoles('admin'), async (req, res) => {
  const schema = z.object({
    titleHi: z.string().trim().min(2, 'Hindi title must be at least 2 characters'),
    titleEn: z.string().trim().min(2, 'English title must be at least 2 characters'),
    category: newsCategorySchema,
    categoryLabelHi: z.string().trim().min(1),
    categoryLabelEn: z.string().trim().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Publish date must be in YYYY-MM-DD format').optional(),
    timeHi: z.string().optional(),
    timeEn: z.string().optional(),
    isToday: z.boolean().optional(),
    isBreaking: z.boolean().optional(),
    summaryHi: z.string().trim().min(2, 'Hindi summary must be at least 2 characters'),
    summaryEn: z.string().trim().min(2, 'English summary must be at least 2 characters'),
    contentHi: z.string().optional(),
    contentEn: z.string().optional(),
    sourceDeptHi: z.string().optional(),
    sourceDeptEn: z.string().optional(),
    photo: optionalPhotoSchema,
    photos: optionalPhotosArraySchema,
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid news article data' });
    return;
  }

  const b = parsed.data;
  const photosList = Array.from(
    new Set(
      [...(b.photos || []), b.photo]
        .map((p) => (typeof p === 'string' ? p.trim() : ''))
        .filter(Boolean)
    )
  );
  const now = new Date();
  const defaultTime = formatIstTimeLabels(now);
  const id = `NEWS-${Date.now()}`;
  try {
    const inserted = await query(
      `INSERT INTO news_articles (
        id, title_hi, title_en, category, category_label_hi, category_label_en,
        published_date, time_hi, time_en, is_today, is_breaking,
        summary_hi, summary_en, content_hi, content_en, source_dept_hi, source_dept_en, photo_url, photos_json
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb)
      RETURNING id`,
      [
        id, b.titleHi, b.titleEn, b.category, b.categoryLabelHi, b.categoryLabelEn,
        b.date || now.toISOString().slice(0, 10),
        b.timeHi?.trim() || defaultTime.timeHi,
        b.timeEn?.trim() || defaultTime.timeEn,
        Boolean(b.isToday), Boolean(b.isBreaking), b.summaryHi, b.summaryEn,
        b.contentHi?.trim() || b.summaryHi, b.contentEn?.trim() || b.summaryEn,
        b.sourceDeptHi?.trim() || '', b.sourceDeptEn?.trim() || '',
        b.photo || photosList[0] || null,
        JSON.stringify(photosList),
      ]
    );
    res.status(201).json({ id: inserted.rows[0].id });
  } catch (err) {
    handleAdminDbError(err, res, 'Failed to publish news article.');
  }
});

officerRoutes.patch('/admin/news/:id', requireEmployeeRoles('admin'), async (req, res) => {
  const schema = z.object({
    titleHi: z.string().trim().min(2).optional(),
    titleEn: z.string().trim().min(2).optional(),
    category: newsCategorySchema.optional(),
    categoryLabelHi: z.string().trim().min(1).optional(),
    categoryLabelEn: z.string().trim().min(1).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Publish date must be in YYYY-MM-DD format').optional(),
    timeHi: z.string().optional(),
    timeEn: z.string().optional(),
    isToday: z.boolean().optional(),
    isBreaking: z.boolean().optional(),
    summaryHi: z.string().trim().min(2).optional(),
    summaryEn: z.string().trim().min(2).optional(),
    contentHi: z.string().optional(),
    contentEn: z.string().optional(),
    sourceDeptHi: z.string().optional(),
    sourceDeptEn: z.string().optional(),
    photo: optionalPhotoSchema,
    photos: optionalPhotosArraySchema,
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid news update payload' });
    return;
  }

  const b = parsed.data;
  const fallbackTime = formatIstTimeLabels(new Date());
  const hasPhotos = Array.isArray(b.photos);
  const cleanPhotos = hasPhotos
    ? Array.from(new Set(b.photos!.map((p) => p.trim()).filter(Boolean)))
    : [];
  const primaryPhoto = b.photo || (hasPhotos ? cleanPhotos[0] || null : null);
  try {
    await query(
      `UPDATE news_articles
       SET title_hi = COALESCE($1, title_hi),
           title_en = COALESCE($2, title_en),
           category = COALESCE($3, category),
           category_label_hi = COALESCE($4, category_label_hi),
           category_label_en = COALESCE($5, category_label_en),
           is_today = COALESCE($6, is_today),
           is_breaking = COALESCE($7, is_breaking),
           summary_hi = COALESCE($8, summary_hi),
           summary_en = COALESCE($9, summary_en),
           content_hi = COALESCE($10, content_hi),
           content_en = COALESCE($11, content_en),
           source_dept_hi = COALESCE($12, source_dept_hi),
           source_dept_en = COALESCE($13, source_dept_en),
           photo_url = CASE WHEN $14::boolean THEN $15 ELSE COALESCE($15, photo_url) END,
           photos_json = CASE WHEN $14::boolean THEN $16::jsonb ELSE photos_json END,
           published_date = COALESCE($17::date, published_date),
           time_hi = $18,
           time_en = $19,
           updated_at = NOW()
       WHERE id = $20`,
      [
        b.titleHi || null, b.titleEn || null, b.category || null,
        b.categoryLabelHi || null, b.categoryLabelEn || null,
        typeof b.isToday === 'boolean' ? b.isToday : null,
        typeof b.isBreaking === 'boolean' ? b.isBreaking : null,
        b.summaryHi || null, b.summaryEn || null,
        b.contentHi || null, b.contentEn || null,
        b.sourceDeptHi || null, b.sourceDeptEn || null,
        hasPhotos, primaryPhoto, JSON.stringify(cleanPhotos),
        b.date || null,
        b.timeHi?.trim() || fallbackTime.timeHi,
        b.timeEn?.trim() || fallbackTime.timeEn,
        req.params.id,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    handleAdminDbError(err, res, 'Failed to update news article.');
  }
});

officerRoutes.delete('/admin/news/:id', requireEmployeeRoles('admin'), async (req, res) => {
  try {
    await query(`DELETE FROM news_articles WHERE id = $1`, [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    handleAdminDbError(err, res, 'Failed to delete news article.');
  }
});

// Admin: Manage Official Notices
officerRoutes.post('/admin/notices', requireEmployeeRoles('admin'), async (req, res) => {
  const b = req.body || {};
  const id = `NOT-${Date.now()}`;
  const normalizedType = b.type === 'notice' ? 'general' : (b.type || 'general');
  try {
    await query(
      `INSERT INTO notices (id, title_hi, title_en, body_hi, body_en, notice_date, department_hi, department_en, type)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id, b.titleHi, b.titleEn, b.bodyHi, b.bodyEn, b.date || new Date().toISOString().slice(0, 10), b.departmentHi || '', b.departmentEn || '', normalizedType]
    );
    res.status(201).json({ id });
  } catch (err) {
    handleAdminDbError(err, res, 'Failed to create notice.');
  }
});

officerRoutes.patch('/admin/notices/:id', requireEmployeeRoles('admin'), async (req, res) => {
  const b = req.body || {};
  const normalizedType = b.type === 'notice' ? 'general' : (b.type || null);
  try {
    await query(
      `UPDATE notices
       SET title_hi = COALESCE($1, title_hi),
           title_en = COALESCE($2, title_en),
           body_hi = COALESCE($3, body_hi),
           body_en = COALESCE($4, body_en),
           department_hi = COALESCE($5, department_hi),
           department_en = COALESCE($6, department_en),
           type = COALESCE($7, type)
       WHERE id = $8`,
      [b.titleHi || null, b.titleEn || null, b.bodyHi || null, b.bodyEn || null, b.departmentHi || null, b.departmentEn || null, normalizedType, req.params.id]
    );
    res.json({ ok: true });
  } catch (err) {
    handleAdminDbError(err, res, 'Failed to update notice.');
  }
});

officerRoutes.delete('/admin/notices/:id', requireEmployeeRoles('admin'), async (req, res) => {
  try {
    await query(`DELETE FROM notices WHERE id = $1`, [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    handleAdminDbError(err, res, 'Failed to delete notice.');
  }
});

// Admin: Update Temple Live Feed
officerRoutes.patch('/admin/temple-feed', requireEmployeeRoles('admin'), async (req, res) => {
  const b = req.body || {};
  await query(
    `UPDATE temple_live_feed
     SET crowd_level = COALESCE($1, crowd_level),
         wait_time_minutes = COALESCE($2, wait_time_minutes),
         ropeway_status = COALESCE($3, ropeway_status),
         ropeway_note_hi = COALESCE($4, ropeway_note_hi),
         ropeway_note_en = COALESCE($5, ropeway_note_en),
         stairs_note_hi = COALESCE($6, stairs_note_hi),
         stairs_note_en = COALESCE($7, stairs_note_en),
         updated_at = NOW()
     WHERE id = 1`,
    [
      b.crowdLevel || null,
      b.waitTimeMinutes ?? null,
      b.ropewayStatus || null,
      b.ropewayNoteHi || null,
      b.ropewayNoteEn || null,
      b.stairsNoteHi || null,
      b.stairsNoteEn || null,
    ]
  );
  res.json({ ok: true });
});

// Admin / Dept Officer: Water Tanker & JCB Booking Dispatch
officerRoutes.get('/admin/bookings/tanker', requireEmployeeRoles('admin', 'dept_officer', 'cmo', 'mayor'), async (_req, res) => {
  const rows = await query(
    `SELECT id, citizen_mobile AS mobile, citizen_name AS name, ward_id AS ward, address, lat, lng,
            capacity_liters AS "capacityLiters", purpose, preferred_date::text AS "preferredDate",
            preferred_slot AS "preferredSlot", status, assigned_driver_name AS "assignedDriver",
            vehicle_number AS "vehicleNumber", notes, created_at AS "bookedAt"
     FROM water_tanker_bookings ORDER BY created_at DESC`
  );
  res.json({ bookings: rows.rows });
});

officerRoutes.patch('/admin/bookings/tanker/:id', requireEmployeeRoles('admin', 'dept_officer'), async (req, res) => {
  const b = req.body || {};
  const updated = await query<{ citizen_mobile: string; status: string; notes: string | null }>(
    `UPDATE water_tanker_bookings
     SET status = COALESCE($1, status),
         assigned_driver_name = COALESCE($2, assigned_driver_name),
         vehicle_number = COALESCE($3, vehicle_number),
         notes = COALESCE($4, notes),
         updated_at = NOW()
     WHERE id = $5
     RETURNING citizen_mobile, status, notes`,
    [b.status || null, b.assignedDriver || null, b.vehicleNumber || null, b.notes || null, req.params.id]
  );
  const booking = updated.rows[0];
  if (booking) {
    const actorName = req.auth!.name || req.auth!.empCode || 'Officer';
    await notifyRequestStakeholders({
      citizenMobile: booking.citizen_mobile,
      categoryId: 'water',
      actorType: 'employee',
      actorEmployeeId: req.auth!.sub,
      titleHi: `पानी टैंकर बुकिंग ${req.params.id} अपडेट`,
      titleEn: `Water Tanker Booking ${req.params.id} Updated`,
      bodyHi: `${actorName} द्वारा स्थिति अद्यतित: ${booking.status}${booking.notes ? ` (${booking.notes})` : ''}`,
      bodyEn: `Updated to ${booking.status} by ${actorName}${booking.notes ? ` — ${booking.notes}` : '.'}`,
      channel: 'Push',
    });
  }
  res.json({ ok: true });
});

officerRoutes.get('/admin/bookings/jcb', requireEmployeeRoles('admin', 'dept_officer', 'cmo', 'mayor'), async (_req, res) => {
  const rows = await query(
    `SELECT id, citizen_mobile AS mobile, citizen_name AS name, ward_id AS ward, address, lat, lng,
            work_type AS "workType", duration_hours AS "durationHours", preferred_date::text AS "preferredDate",
            description, status, assigned_operator_name AS "assignedOperator",
            vehicle_number AS "vehicleNumber", notes, created_at AS "bookedAt"
     FROM jcb_bookings ORDER BY created_at DESC`
  );
  res.json({ bookings: rows.rows });
});

officerRoutes.patch('/admin/bookings/jcb/:id', requireEmployeeRoles('admin', 'dept_officer'), async (req, res) => {
  const b = req.body || {};
  const updated = await query<{ citizen_mobile: string; status: string; notes: string | null }>(
    `UPDATE jcb_bookings
     SET status = COALESCE($1, status),
         assigned_operator_name = COALESCE($2, assigned_operator_name),
         vehicle_number = COALESCE($3, vehicle_number),
         notes = COALESCE($4, notes),
         updated_at = NOW()
     WHERE id = $5
     RETURNING citizen_mobile, status, notes`,
    [b.status || null, b.assignedOperator || null, b.vehicleNumber || null, b.notes || null, req.params.id]
  );
  const booking = updated.rows[0];
  if (booking) {
    const actorName = req.auth!.name || req.auth!.empCode || 'Officer';
    await notifyRequestStakeholders({
      citizenMobile: booking.citizen_mobile,
      categoryId: 'roads',
      actorType: 'employee',
      actorEmployeeId: req.auth!.sub,
      titleHi: `JCB बुकिंग ${req.params.id} अपडेट`,
      titleEn: `JCB Booking ${req.params.id} Updated`,
      bodyHi: `${actorName} द्वारा स्थिति अद्यतित: ${booking.status}${booking.notes ? ` (${booking.notes})` : ''}`,
      bodyEn: `Updated to ${booking.status} by ${actorName}${booking.notes ? ` — ${booking.notes}` : '.'}`,
      channel: 'Push',
    });
  }
  res.json({ ok: true });
});
