import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.nihongomocktest.app',
  appName: 'Nihongo Mock Test',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
