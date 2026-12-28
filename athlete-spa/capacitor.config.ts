import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'leniwakluska.com',
  appName: 'LeniwaKluska',
  webDir: 'dist',
  // Match @color/splash_background so Android's WebView doesn't flash white before the first paint.
  backgroundColor: '#20232A',
  plugins: {
    // Light system bar icons on the dark splash / default dark theme, even when the device is in light mode.
    SystemBars: {
      style: 'DARK',
    },
    // Show a push in the system tray also while the app is open (iOS and Android).
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    // res/drawable/ic_stat_notification.xml, tinted with the brand orange.
    LocalNotifications: {
      smallIcon: 'ic_stat_notification',
      iconColor: '#FF6A29',
    },
  },
};

export default config;
