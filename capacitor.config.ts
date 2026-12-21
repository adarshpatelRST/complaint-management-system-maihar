import type { CapacitorConfig } from '@capacitor/cli';

const flavor = (process.env.VITE_APP_FLAVOR || 'citizen').toLowerCase();
const isOfficer = flavor === 'officer';

const config: CapacitorConfig = {
  appId: isOfficer ? 'in.mp.maihar.officer' : 'in.mp.maihar.citizen',
  appName: isOfficer ? 'Maihar Seva Officer' : 'Maihar Nagar Palika Seva',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    // Route fetch/XHR in native Android WebView through CapacitorHttp so requests to
    // Amplify backend bypass WebView CORS restrictions on https://localhost origin.
    CapacitorHttp: {
      enabled: true,
    },
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 1500,
      backgroundColor: '#1976D2',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#1976D2',
    },
  },
};

export default config;
