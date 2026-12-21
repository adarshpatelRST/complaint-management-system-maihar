import React, { useState } from 'react';
import {
  Droplets,
  ExternalLink,
  Home,
  Info,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { ICON_CIRCLE_THEMES, UI } from '../../theme/tokens';
import { useApp } from '../../store/AppContext';
import { E_NAGARPALIKA_PORTAL_URL } from '../../constants';
import { openExternalUrl } from '../../utils/nativeBridge';

// Official MP e-Nagarpalika portal view for Property & Water tax payments
export const BillsView: React.FC = () => {
  const { language, t } = useApp();
  const [showElecInfo, setShowElecInfo] = useState(false);

  const openOfficialPortal = () => {
    void openExternalUrl(E_NAGARPALIKA_PORTAL_URL);
  };

  return (
    <div className="p-4 lg:p-6 max-w-4xl mx-auto w-full space-y-4">
      {/* Official MP e-Nagarpalika Direct Portal Banner */}
      <div className="rounded-[16px] p-5 bg-gradient-to-r from-[#1976D2] to-[#0D47A1] text-white shadow-md space-y-3">
        <div className="flex items-center gap-2">
          <ExternalLink className="w-5 h-5 shrink-0 text-yellow-300" />
          <h2 className="text-base font-bold">
            {language === 'hi'
              ? 'म.प्र. ई-नगरपालिका आधिकारिक पोर्टल'
              : 'MP e-Nagarpalika Official Portal'}
          </h2>
        </div>
        <p className="text-xs text-blue-100 leading-relaxed">
          {language === 'hi'
            ? 'मैहर नगर पालिका के संपत्ति कर एवं जल कर का ऑनलाइन भुगतान मध्य प्रदेश शासन के आधिकारिक ई-नगरपालिका पोर्टल (enagarpalika.mp.gov.in) पर सुरक्षित रूप से किया जाता है।'
            : 'Online payment of Property Tax and Water Tax for Maihar Nagar Palika is securely processed on the Government of Madhya Pradesh e-Nagarpalika official portal (enagarpalika.mp.gov.in).'}
        </p>
        <button
          type="button"
          onClick={openOfficialPortal}
          className="w-full py-3 px-4 rounded-[10px] bg-white text-[#0D47A1] hover:bg-blue-50 text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-transform active:scale-[0.98]"
        >
          <span>
            {language === 'hi'
              ? 'ई-नगरपालिका पोर्टल खोलें और कर भुगतान करें'
              : 'Open MP e-Nagarpalika Portal to Pay Tax'}
          </span>
          <ExternalLink className="w-4 h-4 shrink-0" />
        </button>
      </div>

      {/* Supported Municipal Tax Services */}
      <div className="grid sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={openOfficialPortal}
          className={`${UI.cardInteractive} p-4 text-left space-y-2`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="w-10 h-10 rounded-full bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] flex items-center justify-center shrink-0">
              <Home className="w-5 h-5" />
            </span>
            <ExternalLink className="w-4 h-4 text-[var(--mnp-text-muted)]" />
          </div>
          <h3 className="text-sm font-bold text-[var(--mnp-text)]">{t.propertyTax}</h3>
          <p className="text-xs text-[var(--mnp-text-secondary)] leading-relaxed">
            {language === 'hi'
              ? 'अपनी प्रॉपर्टी आईडी दर्ज कर बकाया संपत्ति कर देखें और आधिकारिक रसीद डाउनलोड करें।'
              : 'Check property tax dues by Property ID and download official payment receipts.'}
          </p>
        </button>

        <button
          type="button"
          onClick={openOfficialPortal}
          className={`${UI.cardInteractive} p-4 text-left space-y-2`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="w-10 h-10 rounded-full bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] flex items-center justify-center shrink-0">
              <Droplets className="w-5 h-5" />
            </span>
            <ExternalLink className="w-4 h-4 text-[var(--mnp-text-muted)]" />
          </div>
          <h3 className="text-sm font-bold text-[var(--mnp-text)]">{t.waterTax}</h3>
          <p className="text-xs text-[var(--mnp-text-secondary)] leading-relaxed">
            {language === 'hi'
              ? 'नल कनेक्शन आईडी के माध्यम से जल कर का ऑनलाइन भुगतान एवं बकाया जांच करें।'
              : 'View and pay municipal water supply charges online using your consumer ID.'}
          </p>
        </button>
      </div>

      {/* Security Verification Note */}
      <div className={`${UI.card} p-3.5 flex items-start gap-2.5 text-xs text-[var(--mnp-text-secondary)]`}>
        <ShieldCheck className="w-4 h-4 text-[var(--mnp-success)] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {language === 'hi'
            ? 'सभी ऑनलाइन कर भुगतान सीधे MP e-Nagarpalika सरकारी गेटवे के माध्यम से संसाधित होते हैं। किसी भी अनधिकृत लिंक से भुगतान न करें।'
            : 'All online municipal tax payments are processed exclusively through the official Government of MP e-Nagarpalika gateway.'}
        </p>
      </div>

      {/* Electricity Info-Only Tile */}
      <div className={`${UI.card} overflow-hidden`}>
        <button
          type="button"
          onClick={() => setShowElecInfo((v) => !v)}
          className="w-full min-h-[60px] p-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--mnp-surface-muted)] transition-colors"
        >
          <div className="flex items-center gap-3">
            <span
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${ICON_CIRCLE_THEMES.amber}`}
            >
              <Zap className="w-5 h-5" />
            </span>
            <span className="text-sm font-bold text-[var(--mnp-text)]">
              {t.electricityInfoTile}
            </span>
          </div>
          <Info className="w-4 h-4 text-[var(--mnp-text-muted)] shrink-0" />
        </button>
        {showElecInfo && (
          <div className="px-4 pb-4 pt-2 border-t border-[var(--mnp-border)] bg-[var(--mnp-surface-muted)] text-xs text-[var(--mnp-text-secondary)] space-y-1.5 leading-relaxed">
            <p>{t.electricityInfoDesc}</p>
            <p className="font-bold text-[var(--mnp-primary)]">{t.electricityPortalNote}</p>
          </div>
        )}
      </div>
    </div>
  );
};
