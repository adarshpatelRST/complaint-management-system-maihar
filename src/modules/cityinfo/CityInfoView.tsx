import React, { useState } from 'react';
import {
  Building2,
  ExternalLink,
  FileCheck,
  FileText,
  Phone,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { E_NAGARPALIKA_PORTAL_URL } from '../../constants';
import { UI } from '../../theme/tokens';
import { useApp } from '../../store/AppContext';
import { formatDate } from '../../utils/format';
import { openExternalUrl } from '../../utils/nativeBridge';

export const CityInfoView: React.FC = () => {
  const { notices, contacts, wardDirectory, language, t, showToast } = useApp();
  const [tab, setTab] = useState<'contacts' | 'wards' | 'notices' | 'certs'>('contacts');

  const tabs: {
    id: 'contacts' | 'wards' | 'notices' | 'certs';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'contacts', label: t.tabContacts, icon: Building2 },
    { id: 'wards', label: t.tabWards, icon: Users },
    { id: 'notices', label: t.tabNotices, icon: FileText },
    { id: 'certs', label: t.tabCertificates, icon: FileCheck },
  ];

  return (
    <div className="p-4 lg:p-6 max-w-5xl mx-auto w-full space-y-4">
      {/* Choice Chips Sub-tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`${active ? UI.chipActive : UI.chipInactive} inline-flex items-center gap-1.5`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Department Contacts */}
      {tab === 'contacts' && (
        <div className="space-y-2.5">
          {contacts.map((c) => (
            <div key={c.id} className={`${UI.card} p-3.5 space-y-2.5`}>
              <div>
                <h3 className="text-sm font-bold text-[var(--mnp-text)] leading-snug">
                  {language === 'hi' ? c.departmentHi : c.departmentEn}
                </h3>
                <p className={`${UI.secondaryText} mt-0.5`}>
                  {language === 'hi' ? c.officerNameHi : c.officerNameEn} ·{' '}
                  {language === 'hi' ? c.designationHi : c.designationEn}
                </p>
                <p className="text-[11px] text-[var(--mnp-text-muted)] mt-0.5">
                  {language === 'hi' ? c.officeHoursHi : c.officeHoursEn}
                </p>
              </div>
              <a
                href={`tel:${c.phone}`}
                onClick={() =>
                  showToast(
                    language === 'hi' ? c.departmentHi : c.departmentEn,
                    `${t.simulatedCallNotice} ${c.phone}`,
                    'Info'
                  )
                }
                className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--mnp-border-strong)] bg-[var(--mnp-primary-soft)] text-xs font-bold text-[var(--mnp-primary)] inline-flex items-center gap-1.5 tabular-nums"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{c.phone}</span>
              </a>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Ward-wise Councillors & Officers */}
      {tab === 'wards' && (
        <div className="space-y-2.5">
          {wardDirectory.map((w) => (
            <div key={w.ward} className={`${UI.card} p-3.5 space-y-1.5 text-xs`}>
              <div className="text-sm font-bold text-[var(--mnp-primary)]">
                {t.wardLabel} {w.ward} — {language === 'hi' ? w.areaHi : w.areaEn}
              </div>
              <div className="flex justify-between gap-2 pt-1">
                <span className="text-[var(--mnp-text-muted)]">{t.councillorLabel}:</span>
                <span className="font-bold text-[var(--mnp-text)] text-right">
                  {language === 'hi' ? w.councillorHi : w.councillorEn}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--mnp-text-muted)]">{t.wardOfficerLabel}:</span>
                <span className="font-bold text-[var(--mnp-text)] text-right">
                  {language === 'hi' ? w.wardOfficerHi : w.wardOfficerEn}
                </span>
              </div>
              {w.phone && (
                <div className="pt-1.5">
                  <a
                    href={`tel:${w.phone}`}
                    onClick={() =>
                      showToast(
                        `${t.wardLabel} ${w.ward}`,
                        `${t.simulatedCallNotice} ${w.phone}`,
                        'Info'
                      )
                    }
                    className="text-xs font-bold text-[var(--mnp-primary)] inline-flex items-center gap-1 tabular-nums"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{w.phone}</span>
                  </a>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: Notices & Tenders */}
      {tab === 'notices' && (
        <div className="space-y-2.5">
          {notices.map((n) => (
            <article key={n.id} className={`${UI.card} p-3.5 space-y-1.5`}>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--mnp-text-muted)] tabular-nums">
                <span className="font-bold text-[var(--mnp-primary)]">{n.refNo}</span>
                <span>{formatDate(n.date, language)}</span>
              </div>
              <h3 className="text-sm font-bold text-[var(--mnp-text)] leading-snug">
                {language === 'hi' ? n.titleHi : n.titleEn}
              </h3>
              <p className="text-xs text-[var(--mnp-text-secondary)] leading-relaxed">
                {language === 'hi' ? n.bodyHi : n.bodyEn}
              </p>
            </article>
          ))}
        </div>
      )}

      {/* Tab 4: Certificates & Building Permission */}
      {tab === 'certs' && (
        <div className="space-y-3.5">
          <div className={`${UI.card} p-4 space-y-2.5 text-xs leading-relaxed`}>
            <h3 className="text-sm font-bold text-[var(--mnp-text)]">{t.certInfoTitle}</h3>
            <p className="text-[var(--mnp-text-secondary)]">{t.certBirthDeathInfo}</p>
            <p className="text-[var(--mnp-text-secondary)]">{t.certBuildingInfo}</p>
          </div>

          <div className={`${UI.card} p-4 space-y-3`}>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[var(--mnp-primary)] shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <h4 className="font-bold text-[var(--mnp-text)]">
                  {language === 'hi'
                    ? 'आधिकारिक प्रमाण-पत्र आवेदन एवं स्थिति जांच (MP e-Nagarpalika)'
                    : 'Official Certificate Verification & Building Permission Portal'}
                </h4>
                <p className="text-[var(--mnp-text-secondary)] leading-relaxed">
                  {language === 'hi'
                    ? 'जन्म, मृत्यु, विवाह प्रमाण-पत्र तथा भवन निर्माण अनुमति की लाइव आवेदन स्थिति और प्रमाण-पत्र डाउनलोड के लिए मध्य प्रदेश शासन के ई-नगरपालिका पोर्टल का उपयोग करें।'
                    : 'Check live application status, apply, or download verified Birth, Death, Marriage certificates and Building Permissions on the official Government of MP e-Nagarpalika portal.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void openExternalUrl(E_NAGARPALIKA_PORTAL_URL)}
              className={`${UI.btnPrimary} w-full text-xs flex items-center justify-center gap-2`}
            >
              <span>
                {language === 'hi'
                  ? 'ई-नगरपालिका पोर्टल पर स्थिति जांचें'
                  : 'Check Status on MP e-Nagarpalika'}
              </span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
