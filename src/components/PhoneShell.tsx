import React from 'react';

interface PhoneShellProps {
  children: React.ReactNode;
}

/**
 * Full-viewport responsive application shell for both Mobile (including Capacitor Android/iOS)
 * and Desktop web browsers.
 */
export const PhoneShell: React.FC<PhoneShellProps> = ({ children }) => {
  return (
    <div className="min-h-[100dvh] h-[100dvh] w-full bg-[var(--mnp-bg)] flex flex-col overflow-hidden">
      {/* Safe-area top fill matching primary header on notched mobile devices */}
      <div className="safe-top bg-[#2196F3] dark:bg-[#1565C0] shrink-0" aria-hidden="true" />

      {/* Thin saffron-white-green civic tricolor accent strip */}
      <div className="w-full flex h-[3px] shrink-0" aria-hidden="true">
        <div className="flex-1 bg-[#FF9933]" />
        <div className="flex-1 bg-white" />
        <div className="flex-1 bg-[#138808]" />
      </div>

      {/* Main full-width responsive app container */}
      <div className="relative flex-1 w-full min-h-0 flex flex-col overflow-hidden">
        {children}
      </div>
    </div>
  );
};
