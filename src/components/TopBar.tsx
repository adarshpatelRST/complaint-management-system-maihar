import React from 'react';
import { ArrowLeft, Bell, Landmark, Moon, ShieldCheck, Sun, User } from 'lucide-react';
import { CAN_SWITCH_PORTAL } from '../config/appFlavor';
import { useApp } from '../store/AppContext';
import { isNotificationForCitizen, isNotificationForEmployee } from '../utils/format';

interface TopBarProps {
  title: string;
  onBack?: () => void;
  onOpenNotifications?: () => void;
  rightAction?: React.ReactNode;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  onBack,
  onOpenNotifications,
  rightAction,
}) => {
  const {
    appMode,
    setAppMode,
    language,
    setLanguage,
    darkMode,
    toggleDarkMode,
    notifications,
    complaints,
    citizen,
    loggedInEmployee,
    officerRole,
    t,
  } = useApp();
  const isOfficerActive = Boolean(
    loggedInEmployee && officerRole && (appMode === 'officer' || !citizen.isAuthenticated)
  );
  const myComplaintIds = new Set(
    complaints.filter((c) => c.mobile === citizen.mobile).map((c) => c.id)
  );
  const unreadCount = notifications.filter((n) => {
    if (n.read) return false;
    return isOfficerActive
      ? isNotificationForEmployee(n, loggedInEmployee?.id)
      : isNotificationForCitizen(n, citizen.mobile, myComplaintIds);
  }).length;

  return (
    <header className="bg-[#2196F3] dark:bg-[#1565C0] text-white px-3 lg:px-6 h-[56px] lg:h-[62px] flex items-center justify-between gap-2 shrink-0 shadow-[var(--mnp-shadow-header)] z-20">
      <div className="flex items-center gap-2.5 min-w-0">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label={t.back}
            className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-full hover:bg-white/15 active:bg-white/25 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        ) : (
          <div
            aria-hidden="true"
            className="w-8 h-8 lg:w-9 lg:h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0"
          >
            <Landmark className="w-4 h-4 lg:w-5 lg:h-5 text-white" />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-[16px] lg:text-[18px] font-bold tracking-tight truncate">{title}</h1>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {rightAction}
        {CAN_SWITCH_PORTAL && (
          <button
            type="button"
            onClick={() => setAppMode(appMode === 'citizen' ? 'officer' : 'citizen')}
            className="min-h-[36px] px-2.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            title={appMode === 'citizen' ? t.officerApp : t.citizenApp}
          >
            {appMode === 'citizen' ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{t.officerApp}</span>
              </>
            ) : (
              <>
                <User className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{t.citizenApp}</span>
              </>
            )}
          </button>
        )}
        <button
          type="button"
          onClick={toggleDarkMode}
          aria-label={darkMode ? t.lightModeLabel : t.darkModeLabel}
          className="hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full bg-white/15 hover:bg-white/25 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setLanguage(language === 'hi' ? 'en' : 'hi')}
          className="min-h-[38px] px-2.5 rounded-full bg-white/20 text-xs font-bold hover:bg-white/30 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label={t.languageLabel}
        >
          {language === 'hi' ? 'EN' : 'हिन्दी'}
        </button>
        {onOpenNotifications && (
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={t.notificationsTitle}
            className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/15 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#D32F2F] text-white border border-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        )}
      </div>
    </header>
  );
};
