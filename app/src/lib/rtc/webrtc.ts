// WebRTC على المتصفح (النسخة التجريبية على الويب)
const g: any = globalThis as any;
export const RTCPeerConnection = g.RTCPeerConnection;
export const RTCSessionDescription = g.RTCSessionDescription;
export const RTCIceCandidate = g.RTCIceCandidate;
export const MediaStream = g.MediaStream;
export const mediaDevices = g.navigator?.mediaDevices;

// نغمة رنين بسيطة بالمتصفح
let ctx: any = null;
let timer: any = null;
function beep(pattern: 'ring' | 'back') {
  try {
    ctx = ctx || new g.AudioContext();
    const o = ctx.createOscillator();
    const gain = ctx.createGain();
    o.frequency.value = pattern === 'ring' ? 880 : 425;
    gain.gain.value = 0.06;
    o.connect(gain); gain.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + (pattern === 'ring' ? 0.5 : 1));
  } catch {}
}
export const audio = {
  startCall(_video: boolean) {},
  stopCall() { if (timer) { clearInterval(timer); timer = null; } },
  speaker(_on: boolean) {},
  ringtone(on: boolean) { if (timer) { clearInterval(timer); timer = null; } if (on) { beep('ring'); timer = setInterval(() => beep('ring'), 1500); } },
  ringback(on: boolean) { if (timer) { clearInterval(timer); timer = null; } if (on) { beep('back'); timer = setInterval(() => beep('back'), 3000); } }
};
