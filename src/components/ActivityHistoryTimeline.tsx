import React from 'react';
import { ArrowRight, Calendar, Clock, MessageSquareText, User, UserCheck } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { UI } from '../theme/tokens';
import { ComplaintHistoryItem, Language } from '../types';
import {
  formatExactActivityDate,
  formatExactActivityTime,
  getActivityRoleBadgeClass,
  getActivityRoleLabel,
  isReassignmentActivity,
  resolveHistoryActionLabel,
  resolveHistoryActorName,
  resolveHistoryActorRole,
  sortActivityHistoryAsc,
} from '../utils/activityHistory';

interface ActivityHistoryTimelineProps {
  history: ComplaintHistoryItem[];
  language: Language;
  title?: string;
}

export const ActivityHistoryTimeline: React.FC<ActivityHistoryTimelineProps> = ({
  history,
  language,
  title,
}) => {
  const { employees, t } = useApp();
  const orderedHistory = sortActivityHistoryAsc(history);
  let assignmentCount = 0;

  return (
    <div className={`${UI.card} p-4 space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className={UI.sectionTitle}>{title || t.timelineTitle}</h3>
        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--mnp-surface-muted)] text-[var(--mnp-text-muted)] tabular-nums">
          {orderedHistory.length}
        </span>
      </div>

      {orderedHistory.length === 0 ? (
        <p className={UI.mutedText}>
          {language === 'hi' ? 'कोई गतिविधि रिकॉर्ड उपलब्ध नहीं है।' : 'No activity recorded yet.'}
        </p>
      ) : (
        <ol className="space-y-3.5 relative border-l-2 border-[var(--mnp-border)] ml-2 pl-4">
          {orderedHistory.map((item, idx) => {
            const isAssignmentRow = item.status === 'Assigned' || isReassignmentActivity(item, false);
            const priorAssignmentSeen = assignmentCount > 0;
            const isReassigned = isReassignmentActivity(item, priorAssignmentSeen);
            if (isAssignmentRow) {
              assignmentCount += 1;
            }

            const role = resolveHistoryActorRole(item, employees);
            const roleLabel = getActivityRoleLabel(role, language);
            const roleBadgeClass = getActivityRoleBadgeClass(role);
            const actorName = resolveHistoryActorName(item, language, employees);
            const actionLabel = resolveHistoryActionLabel(item, language, priorAssignmentSeen);
            const statusBadgeLabel = isReassigned
              ? language === 'hi'
                ? 'पुनः सौंपी गई'
                : 'Reassigned'
              : t.statusLabels[item.status] || item.status;
            const dateStr = formatExactActivityDate(item.time, language);
            const timeStr = formatExactActivityTime(item.time, language);
            const remarkText = item.remark?.trim();
            const prevAssignee =
              language === 'hi'
                ? item.prevAssigneeHi?.trim() || item.prevAssignee?.trim()
                : item.prevAssignee?.trim() || item.prevAssigneeHi?.trim();
            const newAssignee =
              language === 'hi'
                ? item.newAssigneeHi?.trim() || item.newAssignee?.trim()
                : item.newAssignee?.trim() || item.newAssigneeHi?.trim();
            const isLatest = idx === orderedHistory.length - 1;

            return (
              <li
                key={item.id || `${item.time}-${item.status}-${idx}`}
                className="relative rounded-[10px] border border-[var(--mnp-border)] bg-[var(--mnp-surface-muted)]/60 p-3 space-y-2"
              >
                <span
                  className={`absolute -left-[23px] top-3.5 w-3 h-3 rounded-full ring-2 ring-[var(--mnp-surface)] ${
                    isLatest ? 'bg-[var(--mnp-primary)]' : 'bg-[var(--mnp-text-muted)]'
                  }`}
                />

                {/* Action Performed & Status */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-[var(--mnp-text)]">
                    {actionLabel}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      isReassigned
                        ? 'bg-[#FEF3C7] text-[#B45309] dark:bg-[#452809] dark:text-[#FCD34D] border-[#FDE68A] dark:border-[#78350F]'
                        : 'bg-[var(--mnp-surface)] border-[var(--mnp-border)] text-[var(--mnp-text-secondary)]'
                    }`}
                  >
                    {statusBadgeLabel}
                  </span>
                </div>

                {/* User Name & User Role */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--mnp-text)]">
                    <User className="w-3.5 h-3.5 text-[var(--mnp-primary)] shrink-0" />
                    <span>{actorName}</span>
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${roleBadgeClass}`}
                  >
                    {roleLabel}
                  </span>
                </div>

                {/* Assignee Transfer Details (Assignment & Reassignment) */}
                {(prevAssignee || newAssignee) && (
                  <div className="rounded-[8px] bg-[var(--mnp-surface)] border border-[var(--mnp-border)] px-2.5 py-2 flex flex-wrap items-center gap-1.5 text-xs">
                    <UserCheck className="w-3.5 h-3.5 text-[var(--mnp-primary)] shrink-0" />
                    {prevAssignee ? (
                      <>
                        <span className="text-[var(--mnp-text-muted)]">
                          {language === 'hi' ? 'पूर्व कर्मचारी:' : 'Previous:'}
                        </span>
                        <span className="font-semibold text-[var(--mnp-text-secondary)]">
                          {prevAssignee}
                        </span>
                        <ArrowRight className="w-3 h-3 text-[var(--mnp-text-muted)] shrink-0" />
                        <span className="text-[var(--mnp-text-muted)]">
                          {language === 'hi' ? 'नया कर्मचारी:' : 'New:'}
                        </span>
                        <span className="font-bold text-[var(--mnp-text)]">
                          {newAssignee || '—'}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-[var(--mnp-text-muted)]">
                          {language === 'hi' ? 'नियुक्त कर्मचारी:' : 'Assigned to:'}
                        </span>
                        <span className="font-bold text-[var(--mnp-text)]">{newAssignee}</span>
                      </>
                    )}
                  </div>
                )}

                {/* Remarks / Comments */}
                {remarkText ? (
                  <div className="rounded-[8px] bg-[var(--mnp-surface)] border border-[var(--mnp-border)] px-2.5 py-2 space-y-0.5">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--mnp-text-muted)] flex items-center gap-1">
                      <MessageSquareText className="w-3 h-3 text-[var(--mnp-primary)]" />
                      <span>{language === 'hi' ? 'टिप्पणी / रिमार्क' : 'Remarks / Comments'}</span>
                    </p>
                    <p className="text-xs text-[var(--mnp-text)] leading-snug break-words">
                      {remarkText}
                    </p>
                  </div>
                ) : null}

                {item.note && item.note.trim() && item.note.trim() !== remarkText && (
                  <p className="text-xs text-[var(--mnp-text-secondary)] leading-snug break-words">
                    {item.note}
                  </p>
                )}

                {/* Exact Date and Time */}
                <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[var(--mnp-border)]/70 text-[11px] text-[var(--mnp-text-muted)] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3 shrink-0" />
                    <span>{dateStr}</span>
                  </span>
                  {timeStr && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>{timeStr}</span>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};
