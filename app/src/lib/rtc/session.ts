// جلسة مكالمة: صوت وصورة مباشرة بين المدرب والمشترك (WebRTC)
// المدرب يرسل العرض (offer) بعد ما يوصله «جاهز» من المشترك، وإشارات الربط تمر عبر الاتصال اللحظي
import { Platform } from 'react-native';
import { api } from '../api';
import { realtime } from '../realtime';
import { RTCPeerConnection, RTCSessionDescription, RTCIceCandidate, mediaDevices, audio } from './webrtc';
import { tr } from '../i18n';

export type CallStatus = 'preparing' | 'waiting' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'ended';
export type CallState = {
  status: CallStatus;
  local: any | null;
  remote: any | null;
  mic: boolean;
  cam: boolean;
  front: boolean;
  speaker: boolean;
  peerMic: boolean;
  peerCam: boolean;
  error: string | null;
};

type Role = 'caller' | 'callee';

export class CallSession {
  state: CallState;
  private pc: any = null;
  private listeners = new Set<(s: CallState) => void>();
  private off: (() => void) | null = null;
  private pending: any[] = [];
  private remoteSet = false;
  private offered = false;
  private gotOffer = false;
  private readyTimer: ReturnType<typeof setInterval> | null = null;
  private failTimer: ReturnType<typeof setTimeout> | null = null;
  private restarts = 0;
  private closed = false;
  private audioSender: any = null;

  constructor(private callId: string, private role: Role, private video: boolean, private memberId: string) {
    this.state = { status: 'preparing', local: null, remote: null, mic: true, cam: video, front: true, speaker: video, peerMic: true, peerCam: video, error: null };
  }

  // جودة الاتصال الحية: زمن الرحلة، نسبة الفقد، ودقة وسرعة الفيديو الواصل
  private lastLoss = { lost: 0, recv: 0 };
  async quality(): Promise<{ level: 1 | 2 | 3 | 4; rtt: number | null; loss: number; height: number | null; fps: number | null } | null> {
    const pc = this.pc;
    if (!pc || this.closed || typeof pc.getStats !== 'function') return null;
    try {
      const report: any = await pc.getStats();
      let rtt: number | null = null; let lost = 0; let recv = 0; let height: number | null = null; let fps: number | null = null;
      report.forEach((x: any) => {
        if (x.type === 'candidate-pair' && x.state === 'succeeded' && (x.nominated || x.selected) && x.currentRoundTripTime != null) rtt = Math.round(x.currentRoundTripTime * 1000);
        if (x.type === 'inbound-rtp' && !x.isRemote) {
          lost += x.packetsLost || 0; recv += x.packetsReceived || 0;
          if ((x.kind || x.mediaType) === 'video') { if (x.frameHeight) height = x.frameHeight; if (x.framesPerSecond != null) fps = Math.round(x.framesPerSecond); }
        }
      });
      const dl = Math.max(0, lost - this.lastLoss.lost); const dr = Math.max(0, recv - this.lastLoss.recv);
      this.lastLoss = { lost, recv };
      const loss = dl + dr > 0 ? (dl / (dl + dr)) * 100 : 0;
      const r = rtt ?? 120;
      const level = r < 160 && loss < 2 ? 4 : r < 320 && loss < 5 ? 3 : r < 650 && loss < 12 ? 2 : 1;
      return { level, rtt, loss: Math.round(loss * 10) / 10, height, fps };
    } catch { return null; }
  }

  subscribe(fn: (s: CallState) => void) {
    this.listeners.add(fn);
    fn(this.state);
    return () => { this.listeners.delete(fn); };
  }
  private set(p: Partial<CallState>) {
    this.state = { ...this.state, ...p };
    this.listeners.forEach((fn) => fn(this.state));
  }

  private send(data: any) {
    const ev = { type: 'call.signal', callId: this.callId, memberId: this.memberId, data };
    if (realtime.connected) realtime.send(ev);
    else api(`/calls/${this.callId}/signal`, { method: 'POST', body: data }).catch(() => {});
  }

  // تجهيز الكاميرا والمايك (يصير قبل الرد حتى تبين الصورة بسرعة)
  async preview() {
    if (this.state.local) return this.state.local;
    try {
      const stream = await mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } as any,
        video: this.video ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } } : false
      });
      this.set({ local: stream });
      return stream;
    } catch (e: any) {
      this.set({ status: 'failed', error: tr('اسمح للتطبيق باستخدام ') + (this.video ? tr('الكاميرا والمايكروفون') : tr('المايكروفون')) + tr(' من الإعدادات') });
      throw e;
    }
  }

  async start() {
    audio.startCall(this.video);
    audio.speaker(this.video);
    const stream = await this.preview();
    const ice = await api<{ iceServers: any[] }>(`/calls/${this.callId}/ice`).catch(() => ({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] }));
    if (this.closed) return;
    const pc = new RTCPeerConnection({ iceServers: ice.iceServers, bundlePolicy: 'max-bundle', iceCandidatePoolSize: 2 });
    this.pc = pc;
    stream.getTracks().forEach((t: any) => pc.addTrack(t, stream));
    // في حالة مكالمة صوتية نطلب استقبال صوت فقط
    pc.addEventListener('icecandidate', (e: any) => { if (e.candidate) this.send({ type: 'candidate', candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); });
    pc.addEventListener('track', (e: any) => {
      const remote = e.streams && e.streams[0] ? e.streams[0] : this.state.remote;
      if (remote) this.set({ remote });
    });
    pc.addEventListener('connectionstatechange', () => this.onConnState(pc.connectionState));
    pc.addEventListener('iceconnectionstatechange', () => {
      // بعض الأجهزة ما تدعم connectionState
      if (pc.connectionState === undefined) {
        const m: any = { connected: 'connected', completed: 'connected', disconnected: 'disconnected', failed: 'failed', checking: 'connecting' };
        this.onConnState(m[pc.iceConnectionState] || pc.iceConnectionState);
      }
    });
    this.off = realtime.on((ev) => { if (ev.type === 'call.signal' && ev.callId === this.callId) this.onSignal(ev.data); });
    this.set({ status: this.role === 'caller' ? 'waiting' : 'connecting' });
    if (this.role === 'callee') {
      // نبلّغ المدرب إننا جاهزين، ونكرر لحد ما يوصل العرض
      let n = 0;
      const ready = () => { if (this.gotOffer || n++ > 15) { if (this.readyTimer) clearInterval(this.readyTimer); return; } this.send({ type: 'ready' }); };
      ready();
      this.readyTimer = setInterval(ready, 2000);
    }
  }

  private async onSignal(d: any) {
    const pc = this.pc;
    if (!pc || !d || this.closed) return;
    try {
      if (d.type === 'ready' && this.role === 'caller') {
        if (!this.offered) {
          this.offered = true;
          this.set({ status: 'connecting' });
          const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: this.video });
          await pc.setLocalDescription(offer);
          this.send({ type: 'offer', sdp: pc.localDescription.sdp });
        } else if (this.state.status !== 'connected' && pc.localDescription) {
          this.send({ type: 'offer', sdp: pc.localDescription.sdp });
        }
      } else if (d.type === 'offer' && this.role === 'callee') {
        if (this.gotOffer && !d.restart) return;
        this.gotOffer = true;
        if (this.readyTimer) { clearInterval(this.readyTimer); this.readyTimer = null; }
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: d.sdp }));
        this.remoteSet = true;
        await this.flush();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.send({ type: 'answer', sdp: pc.localDescription.sdp });
      } else if (d.type === 'answer' && this.role === 'caller') {
        if (pc.signalingState !== 'have-local-offer') return;
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: d.sdp }));
        this.remoteSet = true;
        await this.flush();
      } else if (d.type === 'candidate' && d.candidate) {
        if (this.remoteSet) await pc.addIceCandidate(new RTCIceCandidate(d.candidate)).catch(() => {});
        else this.pending.push(d.candidate);
      } else if (d.type === 'state') {
        this.set({ peerMic: d.mic !== false, peerCam: d.cam !== false });
      }
    } catch (e) {
      console.warn('call signal', e);
    }
  }

  private async flush() {
    const list = this.pending.splice(0);
    for (const c of list) await this.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
  }

  private onConnState(s: string) {
    if (this.closed) return;
    if (s === 'connected') {
      if (this.failTimer) { clearTimeout(this.failTimer); this.failTimer = null; }
      this.restarts = 0;
      this.set({ status: 'connected', error: null });
      this.send({ type: 'state', mic: this.state.mic, cam: this.state.cam });
    } else if (s === 'disconnected') {
      this.set({ status: 'reconnecting' });
      if (this.failTimer) clearTimeout(this.failTimer);
      this.failTimer = setTimeout(() => this.restart(), 4000);
    } else if (s === 'failed') {
      this.restart();
    }
  }

  // إعادة الربط إذا تغيّرت الشبكة (مثلاً من واي فاي لبيانات)
  private async restart() {
    if (this.closed || !this.pc) return;
    if (this.restarts >= 3) { this.set({ status: 'failed', error: tr('انقطع الاتصال') }); return; }
    this.restarts++;
    this.set({ status: 'reconnecting' });
    if (this.role === 'caller') {
      try {
        const offer = await this.pc.createOffer({ iceRestart: true });
        await this.pc.setLocalDescription(offer);
        this.send({ type: 'offer', sdp: this.pc.localDescription.sdp, restart: true });
      } catch {}
    }
    if (this.failTimer) clearTimeout(this.failTimer);
    this.failTimer = setTimeout(() => { if (this.state.status !== 'connected') this.restart(); }, 8000);
  }

  toggleMic() {
    const on = !this.state.mic;
    const track = this.state.local?.getAudioTracks()[0];
    const sender = this.pc?.getSenders?.().find((x: any) => (x.track && x.track.kind === 'audio') || x === this.audioSender);
    if (Platform.OS !== 'web' && sender && track) {
      // بالموبايل نفصل المايك من الإرسال بدل ما نطفّي المسار، حتى ما يطلع صوت الكتم بالآيفون
      this.audioSender = sender;
      if (on) track.enabled = true;
      sender.replaceTrack(on ? track : null).catch(() => { track.enabled = on; });
    } else {
      this.state.local?.getAudioTracks().forEach((t: any) => { t.enabled = on; });
    }
    this.set({ mic: on });
    this.send({ type: 'state', mic: on, cam: this.state.cam });
  }
  toggleCam() {
    if (!this.video) return;
    const on = !this.state.cam;
    this.state.local?.getVideoTracks().forEach((t: any) => { t.enabled = on; });
    this.set({ cam: on });
    this.send({ type: 'state', mic: this.state.mic, cam: on });
  }
  toggleSpeaker() {
    const on = !this.state.speaker;
    audio.speaker(on);
    this.set({ speaker: on });
  }
  async flipCamera() {
    const track = this.state.local?.getVideoTracks()[0];
    if (!track) return;
    const front = !this.state.front;
    if (Platform.OS !== 'web') {
      try { await track.applyConstraints({ facingMode: front ? 'user' : 'environment' }); }
      catch { try { track._switchCamera(); } catch {} }
      this.set({ front });
      return;
    }
    try {
      const s = await mediaDevices.getUserMedia({ video: { facingMode: front ? 'user' : 'environment' } });
      const nt = s.getVideoTracks()[0];
      const sender = this.pc?.getSenders().find((x: any) => x.track && x.track.kind === 'video');
      if (sender) await sender.replaceTrack(nt);
      this.state.local.removeTrack(track);
      track.stop();
      this.state.local.addTrack(nt);
      this.set({ front, local: this.state.local });
    } catch {}
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    if (this.readyTimer) clearInterval(this.readyTimer);
    if (this.failTimer) clearTimeout(this.failTimer);
    this.off?.();
    try { this.state.local?.getTracks().forEach((t: any) => t.stop()); } catch {}
    try { this.pc?.close(); } catch {}
    this.pc = null;
    audio.ringback(false);
    audio.ringtone(false);
    audio.stopCall();
    this.set({ status: 'ended' });
  }
}
