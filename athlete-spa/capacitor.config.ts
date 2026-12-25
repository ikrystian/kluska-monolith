import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'leniwakluska.com',
  appName: 'LeniwaKluska',
  webDir: 'dist',
  plugins: {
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
