import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kurolam.bombliss1010',
  appName: '1010! Bombliss',
  webDir: 'dist',
  android: {
    backgroundColor: '#050510',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
