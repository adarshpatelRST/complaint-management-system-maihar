import React from 'react';
import {
  ClipboardList,
  Compass,
  Droplets,
  Grid2X2,
  HardHat,
  Home,
  Landmark,
  MapPin,
  Newspaper,
  PhoneCall,
  PlusCircle,
  Trophy,
  User,
} from 'lucide-react';
import { WARDS } from '../constants';
import { useApp } from '../store/AppContext';
import { CitizenScreen, CitizenTab } from '../types';

interface CitizenDesktopSidebarProps {
  activeScreen: CitizenScreen;
  activeTab: CitizenTab;
  onNavigate: (screen: CitizenScreen) => void;
  onSelectTab: (tab: CitizenTab) => void;
}

export const CitizenDesktopSidebar: React.FC<CitizenDesktopSidebarProps> = ({
  activeScreen,
  activeTab,
  onNavigate,
  onSelectTab,
}) => {
  const { citizen, language, t } = useApp();
  const wardObj = WARDS.find((w) => w.id === citizen.ward);

  const primaryTabs: {
    id: CitizenTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'home', label: t.navHome, icon: Home },
    { id: 'report', label: t.navReport, icon: PlusCircle },
    { id: 'services', label: t.navServices, icon: Grid2X2 },
    { id: 'nearby', label: t.navNearby, icon: Compass },
    { id: 'profile', label: t.navProfile, icon: User },
  ];

  const quickLinks: {
    screen: CitizenScreen;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { screen: 'complaints', label: t.trackComplaintsTitle, icon: ClipboardList },
    { screen: 'tanker_booking', label: t.tankerBookingTitle, icon: Droplets },
    { screen: 'jcb_booking', label: t.jcbBookingTitle, icon: HardHat },
    { screen: 'achievements', label: t.achievementsTitle, icon: Trophy },
    { screen: 'news', label: t.newsTitle, icon: Newspaper },
    { screen: 'temple', label: t.templeTitle, icon: Landmark },
    { screen: 'helplines', label: t.helplinesTitle, icon: PhoneCall },
  ];

  return (
    <aside
      aria-label="Desktop Navigation"
      className="hidden lg:flex w-64 shrink-0 flex-col bg-[var(--mnp-surface)] border-r border-[var(--mnp-border)] overflow-y-auto phone-scroll"
    >
      <div className="p-3.5 space-y-5 flex-1">
        <div className="space-y-1">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-[var(--mnp-text-muted)]">
            {language === 'hi' ? 'मुख्य मेनू' : 'Main Menu'}
          </p>
          <div className="space-y-1">
            {primaryTabs.map((item) => {
              const Icon = item.icon;
              const isActive = activeScreen === item.id || (activeTab === item.id && activeScreen === item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[42px] px-3 rounded-[12px] flex items-center gap-3 text-sm font-bold transition-colors ${
                    isActive
                      ? 'bg-[var(--mnp-primary)] text-white shadow-xs'
                      : 'text-[var(--mnp-text-secondary)] hover:bg-[var(--mnp-surface-muted)] hover:text-[var(--mnp-text)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1 pt-2 border-t border-[var(--mnp-border)]">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-[var(--mnp-text-muted)]">
            {language === 'hi' ? 'त्वरित सेवाएं' : 'Quick Services'}
          </p>
          <div className="space-y-1">
            {quickLinks.map((item) => {
              const Icon = item.icon;
              const isActive = activeScreen === item.screen;
              return (
                <button
                  key={item.screen}
                  type="button"
                  onClick={() => onNavigate(item.screen)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[40px] px-3 rounded-[10px] flex items-center gap-3 text-[13px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] font-bold'
                      : 'text-[var(--mnp-text-secondary)] hover:bg-[var(--mnp-surface-muted)] hover:text-[var(--mnp-text)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate text-left">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Citizen Account Footer Card */}
      <div className="p-3 border-t border-[var(--mnp-border)] bg-[var(--mnp-surface-muted)]/60">
        <button
          type="button"
          onClick={() => onSelectTab('profile')}
          className="w-full text-left flex items-center gap-2.5 p-2 rounded-[10px] hover:bg-[var(--mnp-surface)] transition-colors"
        >
          <span className="w-9 h-9 rounded-full bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] flex items-center justify-center shrink-0">
            <User className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--mnp-text)] truncate">{citizen.name}</p>
            <p className="text-[11px] text-[var(--mnp-text-muted)] flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 text-[var(--mnp-primary)] shrink-0" />
              <span className="truncate">
                {wardObj
                  ? language === 'hi'
                    ? wardObj.nameHi
                    : wardObj.nameEn
                  : `${t.wardLabel} ${citizen.ward}`}
              </span>
            </p>
          </div>
        </button>
      </div>
    </aside>
  );
};
