import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.syntheticae.batman",
  appName: "Batman",
  webDir: "dist",
  backgroundColor: "#050505",
  ios: {
    contentInset: "never",
    preferredContentMode: "mobile",
  },
  plugins: {
    LocalNotifications: {
      smallIcon: "ic_stat_icon",
    },
  },
};

export default config;
