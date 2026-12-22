import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  ClipboardList,
  FileText,
  Globe,
  HelpCircle,
  Info,
  LogOut,
  MapPin,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { WARDS } from '../../constants';
import { UI } from '../../theme/tokens';
import { useApp } from '../../store/AppContext';
import { CitizenScreen } from '../../types';

interface ProfileViewProps {
  onOpenMyComplaints: () => void;
  onNavigate: (screen: CitizenScreen) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  onOpenMyComplaints,
  onNavigate,
}) => {
  const {
    citizen,
    complaints,
    language,
    setLanguage,
    darkMode,
    toggleDarkMode,
    updateCitizenWard,
    signOutCitizen,
    deleteCitizenAccount,
    t,
  } = useApp();

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const handleConfirmDeleteAccount = async () => {
    setDeletingAccount(true);
    setDeleteError('');
    try {
      await deleteCitizenAccount();
      setShowDeleteConfirm(false);
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : language === 'hi'
            ? 'खाता हटाने में त्रुटि हुई। कृपया पुनः प्रयास करें।'
            : 'Unable to delete account. Please try again.'
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  const myCount = complaints.filter((c) => c.mobile === citizen.mobile).length;

  return (
    <div className="p-4 lg:p-6 max-w-3xl mx-auto w-full space-y-4">
      {/* Clean Avatar & Identity Fields */}
      <div className={`${UI.card} p-4 space-y-3`}>
        <div className="flex items-center gap-3.5 pb-2 border-b border-[var(--mnp-border)]">
          <div className="w-14 h-14 rounded-full bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] flex items-center justify-center shrink-0">
            <User className="w-7 h-7" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[16px] font-bold text-[var(--mnp-text)] truncate">
              {citizen.name}
            </h2>
            <p className="text-xs text-[var(--mnp-text-muted)] flex items-center gap-1 mt-0.5 tabular-nums">
              <Phone className="w-3.5 h-3.5 text-[var(--mnp-primary)]" />
              <span>+91 {citizen.mobile}</span>
            </p>
          </div>
        </div>

        {/* Ward Selector */}
        <div className="space-y-1.5">
          <label
            htmlFor="profile-ward"
            className="block text-xs font-bold text-[var(--mnp-text-secondary)]"
          >
            {t.selectWard}
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-[var(--mnp-primary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              id="profile-ward"
              value={citizen.ward}
              onChange={(e) => updateCitizenWard(Number(e.target.value))}
              className={`${UI.input} pl-10`}
            >
              {WARDS.map((w) => (
                <option key={w.id} value={w.id}>
                  {language === 'hi' ? w.nameHi : w.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Clean Floating Action & Preference Rows */}
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={onOpenMyComplaints}
          className={`${UI.cardInteractive} w-full min-h-[60px] px-4 flex items-center justify-between gap-3 text-left`}
        >
          <span className="flex items-center gap-3 text-sm font-bold text-[var(--mnp-text)]">
            <span className="w-9 h-9 rounded-[10px] bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </span>
            <span>{t.myComplaintsLink}</span>
          </span>
          <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--mnp-primary)] tabular-nums">
            <span>{myCount}</span>
            <ChevronRight className="w-4 h-4 text-[var(--mnp-text-muted)]" />
          </span>
        </button>

        {/* Language Toggle */}
        <div className={`${UI.card} min-h-[60px] px-4 py-2 flex items-center justify-between gap-3`}>
          <span className="flex items-center gap-3 text-sm font-bold text-[var(--mnp-text)]">
            <span className="w-9 h-9 rounded-[10px] bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4" />
            </span>
            <span>{t.languageLabel}</span>
          </span>
          <div className="inline-flex rounded-full bg-[var(--mnp-surface-muted)] p-0.5 border border-[var(--mnp-border)]">
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold transition-colors ${
                language === 'hi'
                  ? 'bg-[var(--mnp-primary)] text-white'
                  : 'text-[var(--mnp-text-secondary)]'
              }`}
            >
              हिन्दी
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold transition-colors ${
                language === 'en'
                  ? 'bg-[var(--mnp-primary)] text-white'
                  : 'text-[var(--mnp-text-secondary)]'
              }`}
            >
              EN
            </button>
          </div>
        </div>

        {/* Dark Mode Toggle */}
        <button
          type="button"
          onClick={toggleDarkMode}
          className={`${UI.cardInteractive} w-full min-h-[60px] px-4 flex items-center justify-between gap-3 text-left`}
        >
          <span className="flex items-center gap-3 text-sm font-bold text-[var(--mnp-text)]">
            <span className="w-9 h-9 rounded-[10px] bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] flex items-center justify-center shrink-0">
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </span>
            <span>{darkMode ? t.lightModeLabel : t.darkModeLabel}</span>
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--mnp-primary-soft)] text-[11px] font-bold text-[var(--mnp-primary)]">
            {darkMode ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>

      {/* Information & Legal Section (About Us, FAQs, Terms of Use, Privacy Policy) */}
      <section className="space-y-2">
        <h3 className="px-1 text-xs font-bold text-[var(--mnp-text-muted)] uppercase tracking-wide">
          {t.infoAndLegalSection}
        </h3>
        <div className={`${UI.card} divide-y divide-[var(--mnp-border)] overflow-hidden`}>
          {(
            [
              { screen: 'about' as const, label: t.aboutTitle, sub: t.aboutSub, icon: Info },
              { screen: 'faq' as const, label: t.faqTitle, sub: t.faqSub, icon: HelpCircle },
              { screen: 'terms' as const, label: t.termsTitle, sub: t.termsSub, icon: FileText },
              {
                screen: 'privacy' as const,
                label: t.privacyTitle,
                sub: t.privacySub,
                icon: ShieldCheck,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.screen}
                type="button"
                onClick={() => onNavigate(item.screen)}
                className="w-full min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--mnp-surface-muted)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--mnp-primary)]"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-[10px] bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[var(--mnp-text)] leading-snug">
                      {item.label}
                    </span>
                    <span className="block text-[11px] text-[var(--mnp-text-muted)] truncate">
                      {item.sub}
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-[var(--mnp-text-muted)] shrink-0" />
              </button>
            );
          })}
        </div>
      </section>

      {/* Sign Out & Account Deletion */}
      <div className="pt-1 space-y-2.5">
        <button
          type="button"
          onClick={signOutCitizen}
          className={`${UI.btnOutline} w-full text-xs flex items-center justify-center gap-2`}
        >
          <LogOut className="w-4 h-4" />
          <span>{t.signOutDemo}</span>
        </button>

        {!showDeleteConfirm ? (
          <button
            type="button"
            onClick={() => {
              setDeleteError('');
              setShowDeleteConfirm(true);
            }}
            className="w-full min-h-[44px] px-4 rounded-[12px] border border-[var(--mnp-danger)]/35 bg-[var(--mnp-danger-bg)]/60 hover:bg-[var(--mnp-danger-bg)] text-[var(--mnp-danger)] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>{language === 'hi' ? 'मेरा खाता स्थायी रूप से हटाएं' : 'Delete My Account'}</span>
          </button>
        ) : (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={language === 'hi' ? 'खाता हटाने की पुष्टि' : 'Confirm Account Deletion'}
            className={`${UI.card} border-[var(--mnp-danger)]/40 bg-[var(--mnp-danger-bg)]/40 p-4 space-y-3`}
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-[var(--mnp-danger)] shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-bold text-[var(--mnp-text)]">
                  {language === 'hi'
                    ? 'क्या आप वाकई अपना खाता हटाना चाहते हैं?'
                    : 'Permanently delete your account?'}
                </p>
                <p className="text-[var(--mnp-text-secondary)] leading-relaxed">
                  {language === 'hi'
                    ? 'यह क्रिया वापस नहीं ली जा सकती। आपका प्रोफ़ाइल और व्यक्तिगत लॉगिन डेटा हटा दिया जाएगा।'
                    : 'This action cannot be undone. Your profile and personal account access will be permanently removed.'}
                </p>
              </div>
            </div>
            {deleteError && (
              <p className={UI.errorText} role="alert">
                {deleteError}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setShowDeleteConfirm(false)}
                className={`${UI.btnOutline} text-xs`}
              >
                {language === 'hi' ? 'रद्द करें' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={handleConfirmDeleteAccount}
                className={`${UI.btnOutline} min-h-[44px] px-4 rounded-[12px] bg-[var(--mnp-danger)] hover:opacity-90 text-dark text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-60`}
              >
                <Trash2 className="w-4 h-4" />
                <span>
                  {deletingAccount
                    ? language === 'hi'
                      ? 'हटाया जा रहा है...'
                      : 'Deleting...'
                    : language === 'hi'
                      ? 'हाँ, खाता हटाएं'
                      : 'Confirm Delete'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="text-center text-[11px] text-[var(--mnp-text-muted)] pt-1">
        {t.appVersionNote}
      </p>
    </div>
  );
};
