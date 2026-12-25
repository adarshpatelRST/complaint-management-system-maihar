import React, { useState } from 'react';
// import { useEffect } from 'react';
// import { App as CapApp } from '@capacitor/app';
import {
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  User,
} from 'lucide-react';
import { CATEGORIES } from '../../constants';
import { CAN_SWITCH_PORTAL } from '../../config/appFlavor';
import { TopBar } from '../../components/TopBar';
import { PullToRefreshContainer } from '../../components/PullToRefreshContainer';
import { apiClient, isLiveApiEnabled } from '../../services/apiClient';
// import { isNativeApp } from '../../utils/nativeBridge';
import { UI } from '../../theme/tokens';
import { useApp } from '../../store/AppContext';
import { AdminPortalView } from './AdminPortalView';
import { CmoDashboardView } from './CmoDashboardView';
import { DeptOfficerView } from './DeptOfficerView';
import { FieldStaffView } from './FieldStaffView';
import { NotificationsView } from '../notifications/NotificationsView';
import { OfficerBackProvider, useOfficerBackHandler } from './officerBackNavigation';

const OfficerNotificationsBackGate: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  useOfficerBackHandler(() => {
    onClose();
    return true;
  }, 2);
  return null;
};

export const OfficerApp: React.FC = () => {
  const {
    officerRole,
    loggedInEmployee,
    loginEmployee,
    setAuthenticatedEmployee,
    logoutEmployee,
    setAppMode,
    refreshAppData,
    language,
    t,
  } = useApp();

  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [focusedComplaint, setFocusedComplaint] = useState<{ id: string; seq: number } | null>(
    null
  );

  // useEffect(() => {
  //   if (!isNativeApp()) return;
  //   const listenerPromise = CapApp.addListener('backButton', () => {
  //     const event = new CustomEvent('mnp-officer-back', { cancelable: true });
  //     window.dispatchEvent(event);
  //     if (!event.defaultPrevented) {
  //       void CapApp.exitApp();
  //     }
  //   });
  //   return () => {
  //     void listenerPromise.then((handle) => handle.remove());
  //   };
  // }, []);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !pin.trim()) {
      setError(t.errInvalidEmpCredentials);
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      if (isLiveApiEnabled()) {
        const emp = await apiClient.loginOfficer(identifier.trim(), pin.trim());
        setAuthenticatedEmployee(emp);
      } else {
        const res = loginEmployee(identifier, pin);
        if (!res.ok && res.error) {
          setError(res.error);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errInvalidEmpCredentials);
    } finally {
      setIsSubmitting(false);
    }
  };

  const loggedInDeptCat =
    loggedInEmployee && loggedInEmployee.department !== 'all'
      ? CATEGORIES.find((c) => c.id === loggedInEmployee.department)
      : undefined;

  const topTitle =
    officerRole === 'field_staff'
      ? t.fieldStaffTitle
      : officerRole === 'dept_officer'
      ? t.deptOfficerTitle
      : officerRole === 'cmo'
      ? t.cmoTitle
      : officerRole === 'mayor'
      ? t.mayorTitle
      : officerRole === 'admin'
      ? t.adminTitle
      : t.employeeLoginTitle;

  const isAuthenticated = Boolean(loggedInEmployee && officerRole);

  return (
    <OfficerBackProvider>
      <div className="flex-1 flex flex-col min-h-0 safe-bottom">
      <TopBar
        title={showNotifications ? t.notificationsTitle : topTitle}
        onBack={showNotifications ? () => setShowNotifications(false) : undefined}
        onOpenNotifications={
          isAuthenticated && !showNotifications ? () => setShowNotifications(true) : undefined
        }
        rightAction={
          isAuthenticated ? (
            <button
              type="button"
              onClick={() => {
                setShowNotifications(false);
                logoutEmployee();
              }}
              className="min-h-[38px] px-3 rounded-full bg-white/20 text-xs font-bold hover:bg-white/30 inline-flex items-center gap-1 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t.logoutBtn}</span>
            </button>
          ) : undefined
        }
      />

      {/* Logged-in Employee Identity Strip */}
      {isAuthenticated && loggedInEmployee && (
        <div className="px-4 py-2 bg-[var(--mnp-surface)] border-b border-[var(--mnp-border)] flex items-center justify-between gap-2 text-xs shrink-0">
          <div className="min-w-0 truncate">
            <span className="font-bold text-[var(--mnp-text)]">
              {language === 'hi' ? loggedInEmployee.nameHi : loggedInEmployee.nameEn}
            </span>
            <span className="mx-1.5 text-[var(--mnp-text-muted)]">·</span>
            <span className="font-bold text-[var(--mnp-primary)] tabular-nums">
              {loggedInEmployee.empCode}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {loggedInDeptCat && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--mnp-surface-muted)] text-[var(--mnp-text-secondary)] text-[10px] font-bold truncate max-w-[160px]">
                {language === 'hi' ? loggedInDeptCat.labelHi : loggedInDeptCat.labelEn}
              </span>
            )}
            <span className="px-2 py-0.5 rounded-full bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] text-[10px] font-bold uppercase">
              {officerRole?.replace('_', ' ')}
            </span>
          </div>
        </div>
      )}

      <PullToRefreshContainer
        onRefresh={() => refreshAppData()}
        language={language}
        className="flex-1 overflow-y-auto phone-scroll bg-[var(--mnp-bg)] flex flex-col"
      >
        {!isAuthenticated ? (
          <div className="p-4 lg:p-8 max-w-md mx-auto w-full my-auto space-y-4">
            {/* Employee & Officer Sign-In Card */}
            <form onSubmit={handleLoginSubmit} className={`${UI.card} p-5 lg:p-6 space-y-4`}>
              <div className="text-center space-y-2">
                <div className="w-14 h-14 mx-auto rounded-full bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] flex items-center justify-center">
                  <ShieldCheck className="w-7 h-7" />
                </div>
                <div className="space-y-0.5">
                  <h2 className="text-[18px] font-bold text-[var(--mnp-text)]">
                    {t.employeeLoginTitle}
                  </h2>
                  <p className={UI.mutedText}>{t.employeeLoginSubtitle}</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--mnp-primary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="emp-id-input"
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      setError('');
                    }}
                    placeholder={t.empIdOrMobilePlaceholder}
                    aria-label={t.empIdOrMobileLabel}
                    className={`${UI.input} pl-10 uppercase shadow-xs`}
                  />
                </div>

                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--mnp-primary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="emp-pin-input"
                    type="password"
                    autoComplete="current-password"
                    value={pin}
                    onChange={(e) => {
                      setPin(e.target.value);
                      setError('');
                    }}
                    placeholder={t.empPinPlaceholder}
                    aria-label={t.empPinLabel}
                    className={`${UI.input} pl-10 shadow-xs`}
                  />
                </div>
              </div>

              {error && (
                <p className={UI.errorText} role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`${UI.btnPrimary} w-full flex items-center justify-center gap-2 disabled:opacity-60`}
              >
                <LogIn className="w-4 h-4" />
                <span>{t.empLoginBtn}</span>
              </button>
            </form>

            {CAN_SWITCH_PORTAL && (
              <button
                type="button"
                onClick={() => setAppMode('citizen')}
                className={`${UI.btnOutline} w-full text-xs`}
              >
                {t.switchToCitizenLogin}
              </button>
            )}
          </div>
        ) : showNotifications ? (
          <>
            <OfficerNotificationsBackGate onClose={() => setShowNotifications(false)} />
            <NotificationsView
              mode="officer"
              onBack={() => setShowNotifications(false)}
              onOpenComplaint={(id) => {
                setShowNotifications(false);
                setFocusedComplaint({ id, seq: Date.now() });
              }}
              onReportNew={() => setShowNotifications(false)}
            />
          </>
        ) : officerRole === 'field_staff' ? (
          <FieldStaffView focusedComplaint={focusedComplaint} />
        ) : officerRole === 'dept_officer' ? (
          <DeptOfficerView focusedComplaint={focusedComplaint} />
        ) : officerRole === 'cmo' ? (
          <CmoDashboardView role="cmo" focusedComplaint={focusedComplaint} />
        ) : officerRole === 'mayor' ? (
          <CmoDashboardView role="mayor" focusedComplaint={focusedComplaint} />
        ) : (
          <AdminPortalView focusedComplaint={focusedComplaint} />
        )}
      </PullToRefreshContainer>
    </div>
    </OfficerBackProvider>
  );
};
