import { query } from '../db/pool.js';

export interface StakeholderNotificationInput {
  complaintId?: string | null;
  citizenMobile?: string | null;
  categoryId: string;
  assignedTo?: string | null;
  extraEmployeeId?: string | null;
  actorType: 'citizen' | 'employee';
  actorMobile?: string | null;
  actorEmployeeId?: string | null;
  titleHi: string;
  titleEn: string;
  bodyHi: string;
  bodyEn: string;
  channel?: 'SMS' | 'Push' | 'Info';
}

/**
 * Common stakeholder notification dispatcher for request lifecycle events.
 * Resolves all connected stakeholders (citizen, CMO, Mayor, Admin, matching
 * department supervisor, and assigned field staff) while excluding the actor
 * so every stakeholder stays synchronized without self/duplicate alerts.
 */
export async function notifyRequestStakeholders(
  input: StakeholderNotificationInput
): Promise<void> {
  const channel = input.channel || 'Push';
  const complaintId = input.complaintId || null;

  if (
    input.citizenMobile &&
    !(input.actorType === 'citizen' && input.actorMobile === input.citizenMobile)
  ) {
    await query(
      `INSERT INTO notifications (
         target_mobile, target_employee_id, complaint_id,
         title_hi, title_en, body_hi, body_en, channel
       ) VALUES ($1, NULL, $2, $3, $4, $5, $6, $7)`,
      [
        input.citizenMobile,
        complaintId,
        input.titleHi,
        input.titleEn,
        input.bodyHi,
        input.bodyEn,
        channel,
      ]
    );
  }

  await query(
    `INSERT INTO notifications (
       target_mobile, target_employee_id, complaint_id,
       title_hi, title_en, body_hi, body_en, channel
     )
     SELECT DISTINCT
       NULL::varchar(10),
       e.id,
       $1::text,
       $2::text,
       $3::text,
       $4::text,
       $5::text,
       $6::text
     FROM employees e
     WHERE e.active IS TRUE
       AND NOT ($7::text = 'employee' AND $8::uuid IS NOT NULL AND e.id = $8::uuid)
       AND (
         e.role IN ('cmo', 'mayor', 'admin')
         OR (
           e.role = 'dept_officer'
           AND (
             e.department_id = 'all'
             OR e.department_id = $9::text
             OR (e.department_id = 'water' AND $9::text = 'handpump')
           )
         )
         OR ($10::uuid IS NOT NULL AND e.id = $10::uuid)
         OR ($11::uuid IS NOT NULL AND e.id = $11::uuid)
       )`,
    [
      complaintId,
      input.titleHi,
      input.titleEn,
      input.bodyHi,
      input.bodyEn,
      channel,
      input.actorType,
      input.actorEmployeeId || null,
      input.categoryId,
      input.assignedTo || null,
      input.extraEmployeeId || null,
    ]
  );
}
