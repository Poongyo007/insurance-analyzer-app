import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.poongyo.insuranceanalyzer',
  appName: 'AI 보험분석기',
  webDir: 'dist',
  android: {
    allowMixedContent: true
  }
};

export default config;