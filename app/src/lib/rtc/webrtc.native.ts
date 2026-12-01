// WebRTC على الموبايل (يحتاج نسخة التطبيق المبنية، ما يشتغل داخل Expo Go)
import { RTCPeerConnection, RTCSessionDescription, RTCIceCandidate, mediaDevices, MediaStream } from 'react-native-webrtc';
import InCallManager from 'react-native-incall-manager';

export { RTCPeerConnection, RTCSessionDescription, RTCIceCandidate, mediaDevices, MediaStream };

// الصوت: سماعة خارجية، رنين، ومستشعر القرب
// نغمة الانتظار (_BUNDLE_) = رنين شبكة الاتصالات 425Hz مضاف للتطبيق عبر plugins/withCallAudio.js
export const audio = {
  startCall(video: boolean) { try { InCallManager.start({ media: video ? 'video' : 'audio' }); InCallManager.setKeepScreenOn(true); if (!video) InCallManager.startProximitySensor(); } catch {} },
  stopCall() { try { InCallManager.stopProximitySensor(); InCallManager.setKeepScreenOn(false); InCallManager.stop(); } catch {} },
  speaker(on: boolean) { try { InCallManager.setForceSpeakerphoneOn(on); } catch {} },
  ringtone(on: boolean) { try { if (on) InCallManager.startRingtone('_DEFAULT_', [0, 600, 900], 'playback', 45); else InCallManager.stopRingtone(); } catch {} },
  ringback(on: boolean) { try { if (on) InCallManager.startRingback('_BUNDLE_'); else InCallManager.stopRingback(); } catch {} }
};
