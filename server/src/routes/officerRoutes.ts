import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth, requireEmployeeRoles } from '../middleware/auth.js';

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
            c.rating, c.feedback_comment AS "feedbackComment", c.reopen_count AS "reopenCount"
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

    await query(
      `UPDATE complaints SET assigned_to = $1, status = 'Assigned', updated_at = NOW() WHERE id = $2`,
      [parsed.data.staffId, req.params.id]
    );
    await query(
      `INSERT INTO complaint_history (complaint_id, status, note, actor_name, actor_employee_id)
       VALUES ($1, 'Assigned', $2, $3, $4)`,
      [
        req.params.id,
        parsed.data.note?.trim() || 'Assigned to field staff.',
        req.auth!.name || req.auth!.empCode || 'Officer',
        req.auth!.sub,
      ]
    );
    res.json({ ok: true });
  }
);

// Field staff starts work
officerRoutes.post(
  '/complaints/:id/start',
  requireEmployeeRoles('field_staff', 'dept_officer', 'admin'),
  async (req, res) => {
    await query(`UPDATE complaints SET status = 'In progress', updated_at = NOW() WHERE id = $1`, [req.params.id]);
    await query(
      `INSERT INTO complaint_history (complaint_id, status, note, actor_name, actor_employee_id)
       VALUES ($1, 'In progress', 'Work started on site by field staff.', $2, $3)`,
      [req.params.id, req.auth!.name || req.auth!.empCode || 'Field Staff', req.auth!.sub]
    );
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

    await query(
      `UPDATE complaints SET status = 'Resolved', after_photo_url = $1, resolved_at = NOW(), updated_at = NOW() WHERE id = $2`,
      [parsed.data.afterPhoto, req.params.id]
    );
    await query(
      `INSERT INTO complaint_history (complaint_id, status, note, actor_name, actor_employee_id)
       VALUES ($1, 'Resolved', $2, $3, $4)`,
      [req.params.id, parsed.data.remark.trim(), req.auth!.name || req.auth!.empCode || 'Field Staff', req.auth!.sub]
    );
    res.json({ ok: true });
  }
);

// Admin: Manage Employees
officerRoutes.get('/admin/employees', requireEmployeeRoles('admin', 'cmo', 'mayor', 'dept_officer'), async (_req, res) => {
  const rows = await query(
    `SELECT id, emp_code AS "empCode", name_hi AS "nameHi", name_en AS "nameEn", mobile, role, department_id AS department, active FROM employees ORDER BY created_at ASC`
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
  const hash = await bcrypt.hash(d.password, 10);
  const inserted = await query(
    `INSERT INTO employees (emp_code, name_hi, name_en, mobile, role, department_id, password_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, emp_code AS "empCode", name_hi AS "nameHi", name_en AS "nameEn", mobile, role, department_id AS department, active`,
    [d.empCode.trim().toUpperCase(), d.nameHi.trim(), d.nameEn.trim(), d.mobile, d.role, d.department, hash]
  );
  res.status(201).json({ employee: inserted.rows[0] });
});

// Admin: Manage Municipal Works ("नगरपालिका द्वारा किये गए कार्य")
officerRoutes.post('/admin/works', requireEmployeeRoles('admin'), async (req, res) => {
  const b = req.body;
  const id = `ACH-${Date.now()}`;
  const inserted = await query(
    `INSERT INTO municipal_works (
      id, title_hi, title_en, category, category_label_hi, category_label_en,
      description_hi, description_en, completion_date, ward_id, ward_name_hi, ward_name_en,
      budget, key_metric_value, key_metric_label_hi, key_metric_label_en,
      photo_before_url, photo_after_url, photo_url, status_badge_hi, status_badge_en
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
    RETURNING id`,
    [
      id, b.titleHi, b.titleEn, b.category, b.categoryLabelHi, b.categoryLabelEn,
      b.descriptionHi || '', b.descriptionEn || '', b.completionDate || '', b.ward || null,
      b.wardNameHi || null, b.wardNameEn || null, b.budget || null,
      b.keyMetric?.value || null, b.keyMetric?.labelHi || null, b.keyMetric?.labelEn || null,
      b.photoBefore || null, b.photoAfter || null, b.photo || null,
      b.statusBadgeHi || 'कार्य पूर्ण', b.statusBadgeEn || 'Completed',
    ]
  );
  res.status(201).json({ id: inserted.rows[0].id });
});

officerRoutes.delete('/admin/works/:id', requireEmployeeRoles('admin'), async (req, res) => {
  await query(`DELETE FROM municipal_works WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
});

// Admin: Manage City News ("नगर समाचार अपडेट")
officerRoutes.post('/admin/news', requireEmployeeRoles('admin'), async (req, res) => {
  const b = req.body;
  const id = `NEWS-${Date.now()}`;
  const inserted = await query(
    `INSERT INTO news_articles (
      id, title_hi, title_en, category, category_label_hi, category_label_en,
      published_date, time_hi, time_en, is_today, is_breaking,
      summary_hi, summary_en, content_hi, content_en, source_dept_hi, source_dept_en, photo_url
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
    RETURNING id`,
    [
      id, b.titleHi, b.titleEn, b.category, b.categoryLabelHi, b.categoryLabelEn,
      b.date || new Date().toISOString().slice(0, 10), b.timeHi || 'आज', b.timeEn || 'Today',
      Boolean(b.isToday), Boolean(b.isBreaking), b.summaryHi || '', b.summaryEn || '',
      b.contentHi || '', b.contentEn || '', b.sourceDeptHi || '', b.sourceDeptEn || '', b.photo || null,
    ]
  );
  res.status(201).json({ id: inserted.rows[0].id });
});

officerRoutes.delete('/admin/news/:id', requireEmployeeRoles('admin'), async (req, res) => {
  await query(`DELETE FROM news_articles WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
});
