// للاختبار فقط (IQF_E2E=1): يسمح للتطبيق يكلم خادم الاختبار المحلي على http
// ما ينضاف أبداً لنسخ المشتركين
const { withAndroidManifest, withInfoPlist } = require('expo/config-plugins');

module.exports = function withE2E(config) {
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application[0];
    app.$['android:usesCleartextTraffic'] = 'true';
    return cfg;
  });
  config = withInfoPlist(config, (cfg) => {
    cfg.modResults.NSAppTransportSecurity = { ...(cfg.modResults.NSAppTransportSecurity || {}), NSAllowsLocalNetworking: true, NSAllowsArbitraryLoads: true };
    return cfg;
  });
  return config;
};
