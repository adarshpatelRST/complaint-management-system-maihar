import { Capacitor, registerPlugin } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Geolocation } from '@capacitor/geolocation';
import { Browser } from '@capacitor/browser';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export async function initNativeShell(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#1976D2' });
  } catch {
    // Ignore on platforms where StatusBar API is unavailable
  }
  try {
    await SplashScreen.hide();
  } catch {
    // Ignore if already hidden
  }
}

/**
 * Strictly opens device camera (never photo gallery) on native Android/iOS.
 */
export async function captureLiveCameraPhoto(): Promise<string> {
  const perms = await Camera.checkPermissions();
  if (perms.camera !== 'granted') {
    const req = await Camera.requestPermissions({ permissions: ['camera'] });
    if (req.camera !== 'granted') {
      const err = new Error('Camera permission denied') as Error & { code?: number };
      err.code = 1;
      throw err;
    }
  }

  const photo = await Camera.getPhoto({
    source: CameraSource.Camera,
    resultType: CameraResultType.DataUrl,
    quality: 75,
    width: 1280,
    correctOrientation: true,
    saveToGallery: false,
  });

  if (!photo.dataUrl) {
    throw new Error('No photo captured');
  }
  return photo.dataUrl;
}

/**
 * Picks a photo on native Android/iOS using Camera, Photo Library, or Prompt.
 */
export async function pickPhotoFromDevice(
  mode: 'prompt' | 'camera' | 'photos' = 'prompt'
): Promise<string> {
  if (mode === 'camera' || mode === 'prompt') {
    const perms = await Camera.checkPermissions();
    if (perms.camera !== 'granted') {
      const req = await Camera.requestPermissions({ permissions: ['camera'] });
      if (mode === 'camera' && req.camera !== 'granted') {
        const err = new Error('Camera permission denied') as Error & { code?: number };
        err.code = 1;
        throw err;
      }
    }
  }

  const source =
    mode === 'camera'
      ? CameraSource.Camera
      : mode === 'photos'
        ? CameraSource.Photos
        : CameraSource.Prompt;

  const photo = await Camera.getPhoto({
    source,
    resultType: CameraResultType.DataUrl,
    quality: 75,
    width: 1280,
    correctOrientation: true,
    saveToGallery: false,
  });

  if (!photo.dataUrl) {
    throw new Error('No photo selected');
  }
  return photo.dataUrl;
}

/**
 * Fetches high-accuracy GPS coordinates via Capacitor Geolocation on native apps
 * and falls back cleanly to browser navigator.geolocation on web.
 */
export async function getCurrentGpsPosition(): Promise<{
  lat: number;
  lng: number;
  accuracy?: number;
}> {
  if (Capacitor.isNativePlatform()) {
    const perms = await Geolocation.checkPermissions();
    if (perms.location !== 'granted' && perms.coarseLocation !== 'granted') {
      const req = await Geolocation.requestPermissions();
      if (req.location !== 'granted' && req.coarseLocation !== 'granted') {
        const err = new Error('Location permission denied') as Error & { code?: number };
        err.code = 1;
        throw err;
      }
    }

    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 0,
    });
    return {
      lat: Number(pos.coords.latitude.toFixed(5)),
      lng: Number(pos.coords.longitude.toFixed(5)),
      accuracy: pos.coords.accuracy ? Math.round(pos.coords.accuracy) : undefined,
    };
  }

  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      const err = new Error('Geolocation not supported') as Error & { code?: number };
      err.code = 0;
      reject(err);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
          accuracy: pos.coords.accuracy ? Math.round(pos.coords.accuracy) : undefined,
        });
      },
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });
}

export async function openExternalUrl(url: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await Browser.open({ url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

interface VoiceInputPlugin {
  listen(options: { lang: string; prompt: string }): Promise<{ text: string }>;
}

interface FileExportPlugin {
  shareCsv(options: { filename: string; content: string }): Promise<{ uri: string }>;
}

const VoiceInput = registerPlugin<VoiceInputPlugin>('VoiceInput');
const FileExport = registerPlugin<FileExportPlugin>('FileExport');

/**
 * Triggers Android's native speech-to-text dialog inside Capacitor WebView.
 */
export async function listenNativeSpeech(language: 'hi' | 'en'): Promise<string> {
  const res = await VoiceInput.listen({
    lang: language === 'hi' ? 'hi-IN' : 'en-IN',
    prompt:
      language === 'hi'
        ? 'कृपया अपनी शिकायत का विवरण स्पष्ट रूप से बोलें...'
        : 'Speak clearly to describe your issue...',
  });
  return (res.text || '').trim();
}

/**
 * Exports a CSV file: opens Android native share/save sheet on Capacitor,
 * or triggers a standard browser download on Web.
 */
export async function exportCsvFile(filename: string, csvContent: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await FileExport.shareCsv({ filename, content: csvContent });
    return;
  }

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
