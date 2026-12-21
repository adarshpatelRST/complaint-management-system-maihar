import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { initNativeShell, isNativeApp } from './utils/nativeBridge';

if (isNativeApp()) {
  void initNativeShell();
} else if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  // Register PWA service worker for web browser caching only (skip inside Capacitor WebView)
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(<App />);
