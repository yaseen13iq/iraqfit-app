// صوت المكالمات:
// 1) يضمن استمرار صوت المكالمة لما التطبيق يروح للخلفية بالآيفون
//    (إضافة expo-video تشيل وضع audio إذا ما فعّلنا تشغيل الفيديو بالخلفية)
// 2) يضيف نغمة الانتظار (رنين شبكة الاتصالات 425Hz) داخل التطبيق لآيفون وأندرويد
const fs = require('fs');
const path = require('path');
const { withInfoPlist, withXcodeProject, withDangerousMod, IOSConfig } = require('expo/config-plugins');

const SOUND = 'incallmanager_ringback.mp3';

function withBackgroundAudio(config) {
  return withInfoPlist(config, (cfg) => {
    const modes = new Set(cfg.modResults.UIBackgroundModes || []);
    modes.add('audio');
    modes.add('remote-notification');
    cfg.modResults.UIBackgroundModes = [...modes];
    return cfg;
  });
}

function withIosRingback(config) {
  return withXcodeProject(config, (cfg) => {
    const root = cfg.modRequest.projectRoot;
    const name = IOSConfig.XcodeUtils.getProjectName(root);
    const dest = path.join(cfg.modRequest.platformProjectRoot, name, SOUND);
    fs.copyFileSync(path.join(root, 'assets', 'sounds', SOUND), dest);
    const project = cfg.modResults;
    if (!project.hasFile(`${name}/${SOUND}`)) {
      IOSConfig.XcodeUtils.addResourceFileToGroup({ filepath: `${name}/${SOUND}`, groupName: name, isBuildFile: true, project });
    }
    return cfg;
  });
}

function withAndroidRingback(config) {
  return withDangerousMod(config, ['android', async (cfg) => {
    const raw = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'raw');
    fs.mkdirSync(raw, { recursive: true });
    fs.copyFileSync(path.join(cfg.modRequest.projectRoot, 'assets', 'sounds', SOUND), path.join(raw, SOUND));
    return cfg;
  }]);
}

module.exports = function withCallAudio(config) {
  return withAndroidRingback(withIosRingback(withBackgroundAudio(config)));
};
