import {
  ActivityActorRole,
  ComplaintHistoryItem,
  ComplaintStatus,
  Employee,
  Language,
} from '../types';

export function getActivityRoleLabel(role: ActivityActorRole, lang: Language): string {
  switch (role) {
    case 'citizen':
      return lang === 'hi' ? 'नागरिक (Citizen)' : 'Citizen';
    case 'dept_officer':
      return lang === 'hi' ? 'सुपरवाइजर / विभाग अधिकारी' : 'Supervisor (Dept. Officer)';
    case 'field_staff':
      return lang === 'hi' ? 'फील्ड स्टाफ' : 'Field Staff';
    case 'admin':
      return lang === 'hi' ? 'एडमिन (Admin)' : 'Admin';
    case 'cmo':
      return lang === 'hi' ? 'सीएमओ (CMO)' : 'CMO';
    case 'mayor':
      return lang === 'hi' ? 'महापौर (Mayor)' : 'Mayor';
    default:
      return role;
  }
}

export function getActivityRoleBadgeClass(role: ActivityActorRole): string {
  switch (role) {
    case 'citizen':
      return 'bg-[#E6F1FD] text-[#0F52BA] dark:bg-[#1E3354] dark:text-[#93C5FD] border-[#B9D6F7] dark:border-[#244B7A]';
    case 'dept_officer':
      return 'bg-[#EFE9FD] text-[#5B21B6] dark:bg-[#2F214A] dark:text-[#C4B5FD] border-[#DDD6FE] dark:border-[#4C1D95]';
    case 'field_staff':
      return 'bg-[#E3F5EC] text-[#157347] dark:bg-[#143D28] dark:text-[#6EE7B7] border-[#A7DFBA] dark:border-[#1E5C38]';
    case 'cmo':
      return 'bg-[#FEF3C7] text-[#B45309] dark:bg-[#452809] dark:text-[#FCD34D] border-[#FDE68A] dark:border-[#78350F]';
    case 'mayor':
      return 'bg-[#FCE7F3] text-[#9D174D] dark:bg-[#4A122E] dark:text-[#F9A8D4] border-[#FBCFE8] dark:border-[#831843]';
    case 'admin':
      return 'bg-[#FEE2E2] text-[#B91C1C] dark:bg-[#451316] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D]';
    default:
      return 'bg-[var(--mnp-surface-muted)] text-[var(--mnp-text-secondary)] border-[var(--mnp-border)]';
  }
}

export function resolveHistoryActorRole(
  item: ComplaintHistoryItem,
  employees: Employee[] = []
): ActivityActorRole {
  if (item.actorRole) return item.actorRole;

  if (item.actorEmployeeId) {
    const byId = employees.find((e) => e.id === item.actorEmployeeId);
    if (byId) return byId.role;
  }

  const byText = (item.by || '').toLowerCase();
  const matchedEmp = employees.find(
    (e) =>
      byText.includes(e.nameHi.toLowerCase()) ||
      byText.includes(e.nameEn.toLowerCase()) ||
      byText.includes(e.empCode.toLowerCase())
  );
  if (matchedEmp) return matchedEmp.role;

  if (item.status === 'Registered' || item.status === 'Closed' || item.status === 'Reopened') {
    return 'citizen';
  }
  if (item.status === 'In progress' || item.status === 'Resolved') {
    return 'field_staff';
  }
  return 'dept_officer';
}

export function resolveHistoryActorName(
  item: ComplaintHistoryItem,
  lang: Language,
  employees: Employee[] = []
): string {
  if (lang === 'hi' && item.byHi && item.byHi.trim()) return item.byHi.trim();
  if (lang === 'en' && item.byEn && item.byEn.trim()) return item.byEn.trim();
  if (item.actorEmployeeId) {
    const emp = employees.find((e) => e.id === item.actorEmployeeId);
    if (emp) return lang === 'hi' ? emp.nameHi : emp.nameEn;
  }
  if (item.by && item.by.trim()) return item.by.trim();
  return lang === 'hi' ? 'अज्ञात उपयोगकर्ता' : 'User';
}

export function isReassignmentActivity(
  item: ComplaintHistoryItem,
  priorAssignmentSeen = false
): boolean {
  const actionEn = (item.action || '').toLowerCase();
  const actionHi = item.actionHi || '';
  const note = (item.note || '').toLowerCase();
  if (
    actionEn.startsWith('reassigned') ||
    actionHi.includes('पुनः सौंपी') ||
    note.includes('reassigned') ||
    (item.note || '').includes('पुनः सौंपी')
  ) {
    return true;
  }
  return item.status === 'Assigned' && priorAssignmentSeen;
}

export function resolveHistoryActionLabel(
  item: ComplaintHistoryItem,
  lang: Language,
  priorAssignmentSeen = false
): string {
  if (isReassignmentActivity(item, priorAssignmentSeen)) {
    return lang === 'hi' ? 'पुनः सौंपी गई (Reassigned)' : 'Reassigned';
  }
  if (item.status === 'Assigned') {
    const actionEn = (item.action || '').toLowerCase();
    if (!actionEn.includes('registered')) {
      return lang === 'hi' ? 'सौंपी गई (Assigned)' : 'Assigned';
    }
  }

  if (lang === 'hi' && item.actionHi && item.actionHi.trim()) return item.actionHi.trim();
  if (lang === 'en' && item.action && item.action.trim()) return item.action.trim();

  switch (item.status) {
    case 'Registered':
      return lang === 'hi' ? 'शिकायत दर्ज' : 'Complaint Registered';
    case 'Assigned':
      return lang === 'hi' ? 'सौंपी गई (Assigned)' : 'Assigned';
    case 'In progress':
      return lang === 'hi' ? 'कार्य प्रारंभ' : 'Work Started';
    case 'Resolved':
      return lang === 'hi' ? 'निराकरण पूर्ण' : 'Marked Resolved';
    case 'Closed':
      return lang === 'hi' ? 'रेटिंग व बंद' : 'Rated & Closed';
    case 'Reopened':
      return lang === 'hi' ? 'शिकायत पुनः खोली गई' : 'Complaint Reopened';
    default:
      return item.status;
  }
}

export function sortActivityHistoryAsc(
  history: ComplaintHistoryItem[]
): ComplaintHistoryItem[] {
  return [...history].sort((a, b) => {
    const ta = new Date(a.time).getTime();
    const tb = new Date(b.time).getTime();
    if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
    if (Number.isNaN(ta)) return 1;
    if (Number.isNaN(tb)) return -1;
    return ta - tb;
  });
}

export function getLatestActivityItem(
  history: ComplaintHistoryItem[],
  status?: ComplaintStatus
): ComplaintHistoryItem | undefined {
  const sorted = sortActivityHistoryAsc(history);
  const filtered = status ? sorted.filter((h) => h.status === status) : sorted;
  return filtered[filtered.length - 1];
}

export function formatExactActivityDate(iso: string, lang: Language): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return iso;
  }
}

export function formatExactActivityTime(iso: string, lang: Language): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(d);
  } catch {
    return '';
  }
}

export function buildComplaintActivityEntry(params: {
  time?: string;
  status: ComplaintStatus;
  note: string;
  action: string;
  actionHi: string;
  remark?: string | null;
  actorRole: ActivityActorRole;
  actorName: string;
  actorNameHi?: string;
  actorNameEn?: string;
  actorEmployeeId?: string | null;
  prevAssignee?: string | null;
  prevAssigneeHi?: string | null;
  newAssignee?: string | null;
  newAssigneeHi?: string | null;
}): ComplaintHistoryItem {
  const cleanRemark = params.remark?.trim() || undefined;
  return {
    time: params.time || new Date().toISOString(),
    status: params.status,
    note: params.note,
    by: params.actorName,
    byHi: params.actorNameHi || params.actorName,
    byEn: params.actorNameEn || params.actorName,
    actorRole: params.actorRole,
    actorEmployeeId: params.actorEmployeeId ?? null,
    action: params.action,
    actionHi: params.actionHi,
    remark: cleanRemark,
    prevAssignee: params.prevAssignee || undefined,
    prevAssigneeHi: params.prevAssigneeHi || undefined,
    newAssignee: params.newAssignee || undefined,
    newAssigneeHi: params.newAssigneeHi || undefined,
  };
}
