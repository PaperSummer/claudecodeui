import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cloudcli.mobile',
  appName: 'CloudCLI',
  webDir: 'dist',
  server: {
    androidScheme: 'http',
    allowNavigation: ['*'],
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
