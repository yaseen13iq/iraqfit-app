// يقرأ app.json، ويضيف إعدادات الاختبار بس لما نبني نسخة اختبار (IQF_E2E=1)
module.exports = ({ config }) => {
  if (process.env.IQF_E2E === '1') config.plugins = [...(config.plugins || []), './plugins/withE2E'];
  return config;
};
