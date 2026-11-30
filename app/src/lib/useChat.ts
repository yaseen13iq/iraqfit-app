// منطق المحادثة: تحميل الرسائل، الإرسال، الرفع، «يكتب الآن»، و«شوهدت»
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, uploadFile, type Message } from './api';
import { realtime } from './realtime';

type Mode = 'member' | 'coach';
export type Outgoing = { kind: Message['kind']; body?: string; uri?: string; contentType?: string; name?: string; duration?: number; width?: number; height?: number; replyTo?: string | null };

export function useChat(mode: Mode, memberId: string) {
  const base = mode === 'member' ? '' : `/coach/members/${memberId}`;
  const listPath = mode === 'member' ? '/messages' : `${base}/messages`;
  const sendPath = listPath;
  const uploadPath = mode === 'member' ? '/media' : `${base}/media`;
  const readPath = mode === 'member' ? '/messages/read' : `${base}/read`;

  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [peerReadAt, setPeerReadAt] = useState(0);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSent = useRef(0);

  const upsert = useCallback((m: Message) => {
    setMessages((prev) => {
      const i = prev.findIndex((x) => x.id === m.id);
      if (i >= 0) { const c = prev.slice(); c[i] = m; return c; }
      return [...prev, m].sort((a, b) => a.createdAt - b.createdAt);
    });
  }, []);

  const markRead = useCallback(() => { api(readPath, { method: 'POST' }).catch(() => {}); }, [readPath]);

  const load = useCallback(async () => {
    try {
      const r = await api<any>(listPath);
      setError(null);
      setMessages(r.messages);
      setHasMore(r.hasMore);
      setPeerReadAt(mode === 'member' ? r.coachReadAt : r.memberReadAt);
      setPinnedId(r.pinnedId);
      markRead();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [listPath, mode, markRead]);

  const loadOlder = useCallback(async () => {
    if (!hasMore || !messages.length) return;
    const r = await api<any>(`${listPath}?before=${messages[0].createdAt}`);
    setMessages((prev) => [...r.messages, ...prev]);
    setHasMore(r.hasMore);
  }, [hasMore, messages, listPath]);

  // التحميل الأول (بعد الرسم، والتحميل من جديد إذا تغيّرت المحادثة)
  useEffect(() => { let alive = true; Promise.resolve().then(() => { if (alive) load(); }); return () => { alive = false; }; }, [load]);

  useEffect(() => realtime.on((ev) => {
    if (ev.type === 'message' && ev.message.memberId === memberId) {
      upsert(ev.message);
      const fromPeer = mode === 'member' ? ev.message.fromCoach : !ev.message.fromCoach;
      if (fromPeer) { setTyping(false); markRead(); }
    } else if (ev.type === 'typing' && ((mode === 'coach' && ev.memberId === memberId && ev.from === 'member') || (mode === 'member' && ev.from === 'coach'))) {
      setTyping(true);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTyping(false), 4000);
    } else if (ev.type === 'read' && ((mode === 'member' && ev.by === 'coach') || (mode === 'coach' && ev.by === 'member' && ev.memberId === memberId))) {
      setPeerReadAt(ev.at);
    } else if (ev.type === 'pin') {
      if (mode === 'member') setPinnedId(ev.message ? ev.message.id : null);
    } else if (ev.type === 'message.deleted') {
      setMessages((prev) => prev.map((m) => (m.id === ev.id ? { ...m, deleted: true, body: '', mediaUrl: undefined } : m)));
    }
  }), [memberId, mode, upsert, markRead]);

  // إعادة التحميل بعد رجوع الاتصال حتى ما تضيع رسائل
  useEffect(() => realtime.onStatus((c) => { if (c) load(); }), [load]);

  const notifyTyping = useCallback(() => {
    const t = Date.now();
    if (t - lastTypingSent.current < 2500) return;
    lastTypingSent.current = t;
    realtime.send(mode === 'member' ? { type: 'typing' } : { type: 'typing', memberId });
  }, [mode, memberId]);

  const send = useCallback(async (o: Outgoing) => {
    const tempId = 'tmp-' + Date.now() + Math.random().toString(36).slice(2, 6);
    const temp: Message = {
      id: tempId, memberId, senderId: mode === 'member' ? memberId : 'coach', fromCoach: mode === 'coach', kind: o.kind, body: o.body || '',
      replyTo: o.replyTo || null, createdAt: Date.now(), mediaUrl: o.uri, media: { type: o.contentType, name: o.name, duration: o.duration, width: o.width, height: o.height }, pending: true
    };
    upsert(temp);
    try {
      let mediaKey: string | undefined;
      if (o.uri && o.kind !== 'text') mediaKey = (await uploadFile(uploadPath, o.uri, o.contentType || 'application/octet-stream', o.name)).key;
      const saved = await api<Message>(sendPath, { method: 'POST', body: { kind: o.kind, body: o.body, mediaKey, duration: o.duration, width: o.width, height: o.height, replyTo: o.replyTo } });
      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== tempId && m.id !== saved.id);
        return [...withoutTemp, saved].sort((a, b) => a.createdAt - b.createdAt);
      });
      return saved;
    } catch (e: any) {
      setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m)));
      throw e;
    }
  }, [memberId, mode, sendPath, uploadPath, upsert]);

  const retry = useCallback(async (m: Message) => {
    setMessages((prev) => prev.filter((x) => x.id !== m.id));
    await send({ kind: m.kind, body: m.body, uri: m.mediaUrl, contentType: m.media?.type, name: m.media?.name, duration: m.media?.duration, replyTo: m.replyTo });
  }, [send]);

  const markDeleted = useCallback((id: string) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, deleted: true, body: '', mediaUrl: undefined } : m)));
  }, []);

  return { markDeleted, messages, loading, error, hasMore, loadOlder, reload: load, send, retry, typing, notifyTyping, peerReadAt, pinnedId, setPinnedId, upsert };
}
