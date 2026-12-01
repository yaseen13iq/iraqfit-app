// يضمن استمرار صوت المكالمة لما التطبيق يروح للخلفية بالآيفون
// (إضافة expo-video تشيل وضع audio إذا ما فعّلنا تشغيل الفيديو بالخلفية)
const { withInfoPlist } = require('expo/config-plugins');

module.exports = function withCallAudio(config) {
  return withInfoPlist(config, (cfg) => {
    const modes = new Set(cfg.modResults.UIBackgroundModes || []);
    modes.add('audio');
    modes.add('remote-notification');
    cfg.modResults.UIBackgroundModes = [...modes];
    return cfg;
  });
};
