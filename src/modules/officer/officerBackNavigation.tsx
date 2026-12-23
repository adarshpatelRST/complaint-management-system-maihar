import React, { createContext, useContext, useEffect, useRef } from 'react';
import { App as CapApp } from '@capacitor/app';
import { isNativeApp } from '../../utils/nativeBridge';

export type OfficerBackHandler = () => boolean;

interface RegisteredHandler {
  id: number;
  priority: number;
  handlerRef: React.MutableRefObject<OfficerBackHandler>;
}

interface OfficerBackRegistry {
  register: (
    handlerRef: React.MutableRefObject<OfficerBackHandler>,
    priority: number
  ) => () => void;
}

const OfficerBackContext = createContext<OfficerBackRegistry | null>(null);

/**
 * Centralized Android physical back-button manager for the Officer App.
 * Maintains a single native Capacitor listener and dispatches back presses to the
 * highest-priority / most-recently-mounted Officer view before allowing app exit.
 */
export const OfficerBackProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const handlersRef = useRef<RegisteredHandler[]>([]);
  const nextIdRef = useRef(1);

  useEffect(() => {
    if (!isNativeApp()) return;
    let disposed = false;
    let handle: { remove: () => Promise<void> } | null = null;

    void CapApp.addListener('backButton', () => {
      const ordered = [...handlersRef.current].sort((a, b) =>
        a.priority !== b.priority ? a.priority - b.priority : a.id - b.id
      );
      for (let i = ordered.length - 1; i >= 0; i -= 1) {
        if (ordered[i].handlerRef.current()) {
          return;
        }
      }
      void CapApp.exitApp();
    }).then((h) => {
      if (disposed) {
        void h.remove();
      } else {
        handle = h;
      }
    });

    return () => {
      disposed = true;
      void handle?.remove();
    };
  }, []);

  const registryRef = useRef<OfficerBackRegistry>({
    register: (handlerRef, priority) => {
      const id = nextIdRef.current++;
      handlersRef.current = [...handlersRef.current, { id, priority, handlerRef }];
      return () => {
        handlersRef.current = handlersRef.current.filter((entry) => entry.id !== id);
      };
    },
  });

  return (
    <OfficerBackContext.Provider value={registryRef.current}>
      {children}
    </OfficerBackContext.Provider>
  );
};

/**
 * Registers an Officer App back-button handler for the lifetime of the caller.
 * Return `true` to consume the back press, or `false` to fall through to parent/exit.
 */
export function useOfficerBackHandler(handler: OfficerBackHandler, priority = 0): void {
  const ctx = useContext(OfficerBackContext);
  const handlerRef = useRef<OfficerBackHandler>(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!ctx) return;
    return ctx.register(handlerRef, priority);
  }, [ctx, priority]);
}
