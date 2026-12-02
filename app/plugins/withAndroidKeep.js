// قواعد ProGuard/R8 لنسخة الأندرويد النهائية: مكتبة WebRTC (المكالمات) تحتاج تبقى كاملة
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const RULES = `
# --- عراق فيت: المكالمات (react-native-webrtc) ---
-keep class org.webrtc.** { *; }
-dontwarn org.webrtc.**
-keep class com.oney.WebRTCModule.** { *; }
-dontwarn com.oney.WebRTCModule.**
`;

module.exports = function withAndroidKeep(config) {
  return withDangerousMod(config, ['android', async (cfg) => {
    const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    let cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (!cur.includes('org.webrtc.**')) fs.writeFileSync(file, cur + RULES);
    return cfg;
  }]);
};
