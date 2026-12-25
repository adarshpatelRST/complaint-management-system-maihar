import React from 'react';
import { ArrowLeft, Bell, CheckCheck, Info, MessageSquare } from 'lucide-react';
import { ICON_CIRCLE_THEMES, UI } from '../../theme/tokens';
import { useApp } from '../../store/AppContext';
import {
  formatDateTime,
  isNotificationForCitizen,
  isNotificationForEmployee,
} from '../../utils/format';

interface NotificationsViewProps {
  onOpenComplaint: (id: string) => void;
  onReportNew: () => void;
  mode?: 'citizen' | 'officer';
  onBack?: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  onOpenComplaint,
  onReportNew,
  mode = 'citizen',
  onBack,
}) => {
  const {
    notifications,
    complaints,
    citizen,
    loggedInEmployee,
    language,
    t,
    markAllNotificationsRead,
    markNotificationRead,
  } = useApp();

  const myComplaintIds = new Set(
    complaints.filter((c) => c.mobile === citizen.mobile).map((c) => c.id)
  );
  const visibleNotifications = notifications.filter((n) =>
    mode === 'officer'
      ? isNotificationForEmployee(n, loggedInEmployee?.id)
      : isNotificationForCitizen(n, citizen.mobile, myComplaintIds)
  );

  const hasUnread = visibleNotifications.some((n) => !n.read);

  return (
    <div className="p-4 lg:p-6 max-w-4xl mx-auto w-full space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[38px] px-2.5 rounded-full text-xs font-bold text-[var(--mnp-primary)] hover:bg-[var(--mnp-primary-soft)] inline-flex items-center gap-1 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t.back}</span>
            </button>
          )}
          <p className={`${UI.mutedText} truncate`}>
            {mode === 'officer'
              ? language === 'hi'
                ? 'आपके विभाग व सौंपे गए अनुरोधों की नवीनतम सूचनाएं'
                : 'Live updates for requests assigned to or supervised by your role'
              : t.simulatedSmsPushNote}
          </p>
        </div>
        {hasUnread && (
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="min-h-[40px] px-2.5 rounded-full text-xs font-bold text-[var(--mnp-primary)] hover:bg-[var(--mnp-primary-soft)] flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <CheckCheck className="w-4 h-4" />
            <span>{t.markAllRead}</span>
          </button>
        )}
      </div>

      {visibleNotifications.length === 0 ? (
        <div className={UI.emptyState}>
          <p className="text-sm font-bold text-[var(--mnp-text)]">{t.noNotifications}</p>
          <p className={UI.mutedText}>
            {mode === 'officer'
              ? language === 'hi'
                ? 'जब नागरिक या अन्य अधिकारी किसी अनुरोध पर कार्रवाई करेंगे, तो सूचना यहाँ दिखेगी।'
                : 'Updates will appear here whenever citizens or other roles act on requests connected to you.'
              : t.noNotificationsHint}
          </p>
          {mode === 'officer' && onBack ? (
            <button type="button" onClick={onBack} className={UI.btnOutline}>
              {t.back}
            </button>
          ) : (
            <button type="button" onClick={onReportNew} className={UI.btnAccent}>
              {t.reportProblemCta}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleNotifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                markNotificationRead(n.id);
                if (n.complaintId) onOpenComplaint(n.complaintId);
              }}
              className={`w-full rounded-[12px] border p-3.5 text-left transition-colors shadow-[var(--mnp-shadow-card)] flex items-start gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnp-primary)] ${
                n.read
                  ? 'border-[var(--mnp-border)] bg-[var(--mnp-surface)]'
                  : 'border-[var(--mnp-primary)] bg-[var(--mnp-primary-soft)]'
              }`}
            >
              <span
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  n.channel === 'SMS' ? ICON_CIRCLE_THEMES.saffron : ICON_CIRCLE_THEMES.blue
                }`}
              >
                {n.channel === 'SMS' ? (
                  <MessageSquare className="w-4 h-4" />
                ) : n.channel === 'Info' ? (
                  <Info className="w-4 h-4" />
                ) : (
                  <Bell className="w-4 h-4" />
                )}
              </span>
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--mnp-text-muted)]">
                  <span className="font-bold text-[var(--mnp-primary)]">{n.channel}</span>
                  <span className="tabular-nums">{formatDateTime(n.time, language)}</span>
                </div>
                <div className="text-sm font-bold text-[var(--mnp-text)] leading-snug">
                  {language === 'hi' ? n.titleHi : n.titleEn}
                </div>
                <p className="text-xs text-[var(--mnp-text-secondary)] leading-snug">
                  {language === 'hi' ? n.bodyHi : n.bodyEn}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
