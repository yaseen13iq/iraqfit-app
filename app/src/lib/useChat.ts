// منطق المحادثة: تحميل الرسائل، الإرسال، الرفع، «يكتب الآن»، و«شوهدت»
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, uploadFile, type Message } from './api';
import { prepareImage, prepareVideo } from './compress';
import { localThumb } from './media';
import { releaseLocal } from './cleanup';
import { myStickerById } from './stickers';
import { realtime } from './realtime';

type Mode = 'member' | 'coach';
export type Outgoing = { kind: Message['kind']; body?: string; uri?: string; contentType?: string; name?: string; duration?: number; width?: number; height?: number; replyTo?: string | null; lat?: number; lng?: number; label?: string; exerciseId?: string };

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
  const [receipts, setReceipts] = useState(true);
  // عند فتح رسالة من البحث: نعرض نافذة حولها ونحدد الرسالة
  const [detached, setDetached] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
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
      setReceipts(r.receipts !== false);
      setDetached(false);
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
      // الرسالة المحذوفة تختفي من الطرفين
      setMessages((prev) => prev.filter((m) => m.id !== ev.id));
    } else if (ev.type === 'message.updated' && ev.message.memberId === memberId) {
      setMessages((prev) => prev.map((m) => (m.id === ev.message.id ? ev.message : m)));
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
    if (o.kind === 'location' || o.kind === 'exercise') {
      const saved = await api<Message>(sendPath, { method: 'POST', body: { kind: o.kind, lat: o.lat, lng: o.lng, label: o.label, exerciseId: o.exerciseId, replyTo: o.replyTo } });
      upsert(saved);
      return saved;
    }
    const custom = o.kind === 'sticker' && o.body?.startsWith('custom:') ? myStickerById(o.body.slice(7)) : undefined;
    const temp: Message = {
      id: tempId, memberId, senderId: mode === 'member' ? memberId : 'coach', fromCoach: mode === 'coach', kind: custom ? 'image' : o.kind === 'sticker' ? 'text' : o.kind, body: o.kind === 'sticker' ? '' : o.body || '',
      replyTo: o.replyTo || null, createdAt: Date.now(), mediaUrl: custom ? custom.url : o.uri,
      media: custom ? { sticker: 'custom', caption: custom.caption, color: custom.color, outline: custom.outline } : o.kind === 'sticker' ? { sticker: o.body } : { type: o.contentType, name: o.name, duration: o.duration, width: o.width, height: o.height }, pending: true
    };
    upsert(temp);
    try {
      let mediaKey: string | undefined;
      let coverKey: string | undefined;
      if (o.uri && o.kind !== 'text') {
        let uri = o.uri, type = o.contentType || 'application/octet-stream';
        // نصغّر الصورة/الفيديو قبل الرفع، وللفيديو نرفع صورة غلاف حتى يبين بسرعة عند الطرف الثاني
        if (o.kind === 'image') ({ uri, mime: type } = await prepareImage(uri, type));
        if (o.kind === 'video') {
          ({ uri, mime: type } = await prepareVideo(uri, type));
          const cover = await localThumb(uri);
          if (cover) coverKey = (await uploadFile(uploadPath, cover, 'image/jpeg').catch(() => null))?.key;
        }
        mediaKey = (await uploadFile(uploadPath, uri, type, o.name)).key;
        if (uri !== o.uri) releaseLocal(o.uri);
      }
      const saved = await api<Message>(sendPath, { method: 'POST', body: { kind: o.kind, body: o.body, mediaKey, coverKey, duration: o.duration, width: o.width, height: o.height, replyTo: o.replyTo } });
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

  const editPath = (id: string) => (mode === 'member' ? `/messages/${id}` : `/coach/messages/${id}`);
  const edit = useCallback(async (id: string, body: string) => {
    const m = await api<Message>(editPath(id), { method: 'PATCH', body: { body } });
    upsert(m);
    return m;
  }, [mode, upsert]); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = useCallback(async (id: string) => {
    let removed: Message | undefined;
    setMessages((prev) => { removed = prev.find((m) => m.id === id); return prev.filter((m) => m.id !== id); });
    try { await api(editPath(id), { method: 'DELETE' }); }
    catch (e) { const r = removed; if (r) upsert(r); throw e; }
  }, [mode, upsert]); // eslint-disable-line react-hooks/exhaustive-deps
  // تفاعل (إيموجي) على رسالة: نفس الإيموجي مرة ثانية يشيله
  const react = useCallback(async (m: Message, emoji: string | null) => {
    const side = mode === 'coach' ? 'coach' : 'member';
    const cur = m.reactions?.[side];
    const next = emoji && cur !== emoji ? emoji : null;
    const reactions = { ...(m.reactions || {}) };
    if (next) reactions[side] = next; else delete reactions[side];
    upsert({ ...m, reactions });
    const path = mode === 'member' ? `/messages/${m.id}/react` : `/coach/messages/${m.id}/react`;
    try { upsert(await api<Message>(path, { method: 'POST', body: { emoji: next } })); } catch { upsert(m); }
  }, [mode, upsert]);
  const search = useCallback(async (q: string) => {
    const r = await api<{ items: Message[] }>(`${mode === 'member' ? '/messages/search' : `${base}/search`}?q=${encodeURIComponent(q)}`);
    return r.items;
  }, [mode, base]);
  const jumpTo = useCallback(async (m: Message) => {
    const r = await api<any>(`${listPath}?around=${m.createdAt}`);
    setMessages(r.messages);
    setHasMore(r.hasMore);
    setDetached(!!r.hasNewer);
    setHighlight(m.id);
    setTimeout(() => setHighlight(null), 2500);
  }, [listPath]);

  const markDeleted = useCallback((id: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== id));
  }, []);

  return { receipts, react, edit, remove, search, jumpTo, detached, highlight, markDeleted, messages, loading, error, hasMore, loadOlder, reload: load, send, retry, typing, notifyTyping, peerReadAt, pinnedId, setPinnedId, upsert };
}
