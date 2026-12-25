import { query } from '../db/pool.js';
import type { AuthPayload, EmployeeRole } from '../middleware/auth.js';

export type ActivityActorRole = 'citizen' | EmployeeRole;

export interface ResolvedActivityActor {
  actorName: string;
  actorNameHi: string;
  actorNameEn: string;
  actorRole: ActivityActorRole;
  actorEmployeeId: string | null;
}

export interface RecordComplaintActivityInput {
  complaintId: string;
  status: string;
  note: string;
  actionEn: string;
  actionHi: string;
  remark?: string | null;
  prevAssigneeEn?: string | null;
  prevAssigneeHi?: string | null;
  newAssigneeEn?: string | null;
  newAssigneeHi?: string | null;
  auth: AuthPayload;
}

/**
 * Shared SQL expression to aggregate full chronological activity history
 * (oldest first, latest at the end) for any complaint row aliased as `c`.
 */
export const COMPLAINT_HISTORY_SELECT_SQL = `COALESCE(
  (SELECT json_agg(
     json_build_object(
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
   WHERE h.complaint_id = c.id),
  '[]'::json
)`;

/**
 * Resolves exact actor identity (name + role) from the live database record
 * backing the authenticated session so activity logs never rely on hardcoded labels.
 */
export async function resolveActivityActor(auth: AuthPayload): Promise<ResolvedActivityActor> {
  if (auth.userType === 'employee') {
    const empRes = await query<{
      id: string;
      emp_code: string;
      name_hi: string;
      name_en: string;
      role: EmployeeRole;
    }>(
      `SELECT id, emp_code, name_hi, name_en, role FROM employees WHERE id = $1 LIMIT 1`,
      [auth.sub]
    );
    const emp = empRes.rows[0];
    if (emp) {
      const display = emp.name_en || emp.name_hi || emp.emp_code;
      return {
        actorName: display,
        actorNameHi: emp.name_hi || display,
        actorNameEn: emp.name_en || display,
        actorRole: emp.role,
        actorEmployeeId: emp.id,
      };
    }
    const fallbackName = auth.name || auth.empCode || auth.mobile;
    return {
      actorName: fallbackName,
      actorNameHi: fallbackName,
      actorNameEn: fallbackName,
      actorRole: auth.role || 'dept_officer',
      actorEmployeeId: auth.sub || null,
    };
  }

  const citRes = await query<{ name: string; mobile: string }>(
    `SELECT name, mobile FROM citizens WHERE id = $1 LIMIT 1`,
    [auth.sub]
  );
  const cit = citRes.rows[0];
  const citizenName = (cit?.name || auth.name || auth.mobile || '').trim() || auth.mobile;
  return {
    actorName: citizenName,
    actorNameHi: citizenName,
    actorNameEn: citizenName,
    actorRole: 'citizen',
    actorEmployeeId: null,
  };
}

/**
 * Append-only centralized logger for every citizen request lifecycle action.
 * Returns the formatted activity item matching COMPLAINT_HISTORY_SELECT_SQL.
 */
export async function recordComplaintActivity(input: RecordComplaintActivityInput) {
  const actor = await resolveActivityActor(input.auth);
  const cleanRemark = input.remark ? input.remark.trim() : null;
  const prevAssigneeEn = input.prevAssigneeEn?.trim() || null;
  const prevAssigneeHi = input.prevAssigneeHi?.trim() || null;
  const newAssigneeEn = input.newAssigneeEn?.trim() || null;
  const newAssigneeHi = input.newAssigneeHi?.trim() || null;

  const inserted = await query<{
    id: string;
    created_at: string;
  }>(
    `INSERT INTO complaint_history (
       complaint_id, status, note, actor_name, actor_employee_id,
       actor_role, actor_name_hi, actor_name_en, action_en, action_hi, remark,
       prev_assignee_en, prev_assignee_hi, new_assignee_en, new_assignee_hi, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, clock_timestamp())
     RETURNING id, created_at`,
    [
      input.complaintId,
      input.status,
      input.note,
      actor.actorName,
      actor.actorEmployeeId,
      actor.actorRole,
      actor.actorNameHi,
      actor.actorNameEn,
      input.actionEn,
      input.actionHi,
      cleanRemark,
      prevAssigneeEn,
      prevAssigneeHi,
      newAssigneeEn,
      newAssigneeHi,
    ]
  );

  const row = inserted.rows[0];
  return {
    actor,
    entry: {
      id: row.id,
      time: row.created_at,
      status: input.status,
      note: input.note,
      by: actor.actorName,
      byHi: actor.actorNameHi,
      byEn: actor.actorNameEn,
      actorRole: actor.actorRole,
      actorEmployeeId: actor.actorEmployeeId,
      action: input.actionEn,
      actionHi: input.actionHi,
      remark: cleanRemark,
      prevAssignee: prevAssigneeEn,
      prevAssigneeHi,
      newAssignee: newAssigneeEn,
      newAssigneeHi,
    },
  };
}
