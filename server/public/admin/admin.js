/* لوحة تحكم عراق فيت — بدون مكتبات خارجية */
'use strict';
(() => {
  const API = '/admin/api';
  // replaceChildren يكتب null كنص، فنفلترها
  const _rc = Element.prototype.replaceChildren;
  Element.prototype.replaceChildren = function (...k) { return _rc.apply(this, k.flat(3).filter((x) => x !== null && x !== undefined && x !== false)); };
  const $app = document.getElementById('app');
  const S = { staff: null, meta: null, view: 'home', param: null, cleanups: [], live: null };

  // ---------- أدوات ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElementNS(tag === 'svg' || tag === 'path' || tag === 'circle' || tag === 'polyline' || tag === 'line' || tag === 'rect' || tag === 'polygon' ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.setAttribute('class', v);
      else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value' && 'value' in el) el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat(3)) {
      if (k === null || k === undefined || k === false) continue;
      el.append(k instanceof Node ? k : document.createTextNode(String(k)));
    }
    return el;
  }
  const P = {
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
    home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
    badge: 'M12 2l2.4 2.1 3.2-.3.9 3.1 2.8 1.6-1.2 3 1.2 3-2.8 1.6-.9 3.1-3.2-.3L12 22l-2.4-2.1-3.2.3-.9-3.1-2.8-1.6 1.2-3-1.2-3 2.8-1.6.9-3.1 3.2.3zM8.5 12l2.4 2.4 4.6-4.8',
    scale: 'M12 3v18M5 21h14M6 7h12M6 7l-3 7a3.5 3.5 0 0 0 6 0zM18 7l-3 7a3.5 3.5 0 0 0 6 0z',
    toggle: 'M8 6h8a6 6 0 0 1 0 12H8A6 6 0 0 1 8 6zM16 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    update: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
    bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
    pulse: 'M3 12h4l3-8 4 16 3-8h4',
    sparkle: 'M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.4l-1.8-4.9L5 9.7l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
    megaphone: 'M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14',
    disk: 'M22 12H2M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11zM6 16h.01M10 16h.01',
    crown: 'M3 18h18M4 7l4 4 4-6 4 6 4-4-2 9H6z',
    shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
    moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
    search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
    send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
    clip: 'M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48',
    x: 'M18 6 6 18M6 6l12 12',
    play: 'M6 4l14 8-14 8z',
    pause: 'M7 4h3v16H7zM14 4h3v16h-3z',
    trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
    check: 'M20 6 9 17l-5-5',
    plus: 'M12 5v14M5 12h14',
    menu: 'M3 6h18M3 12h18M3 18h18',
    back: 'M9 18l6-6-6-6',
    image: 'M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
    video: 'M23 7l-7 5 7 5zM14 5H3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z',
    mic: 'M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v4',
    file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
    lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
    refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15',
    full: 'M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3',
    vol: 'M11 5 6 9H2v6h4l5 4zM15.54 8.46a5 5 0 0 1 0 7.07',
    forum: 'M17 8h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-2v4l-4-4H9a2 2 0 0 1-2-2v-1M15 4H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2v4l4-4h4a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z',
    edit: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z'
  };
  const ic = (n, size) => { const s = h('svg', { class: 'i', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: P[n] || P.x })); if (size) { s.style.width = size + 'px'; s.style.height = size + 'px'; } return s; };

  // شارة التوثيق: وردة ملونة بداخلها علامة صح (والمؤسس تاج)
  function rosette(r1, r2, n) {
    let d = '';
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 ? r2 : r1; const a = (Math.PI * i) / n - Math.PI / 2;
      d += (i ? 'L' : 'M') + (12 + r * Math.cos(a)).toFixed(2) + ',' + (12 + r * Math.sin(a)).toFixed(2);
    }
    return d + 'Z';
  }
  const ROS = rosette(11, 9, 12);
  function badgeIcon(b, size = 17) {
    const t = (S.meta && S.meta.badges || []).find((x) => x.type === b.type) || b;
    const svg = h('svg', { class: 'badge-ic', viewBox: '0 0 24 24', role: 'img', 'aria-label': t.label || '' },
      h('path', { d: ROS, fill: t.color || '#1D9BF0' }),
      b.type === 'founder'
        ? h('path', { d: 'M6.5 15.5h11M7 9.5l2.6 2.4L12 8l2.4 3.9L17 9.5l-1 4.8H8z', fill: 'none', stroke: '#fff', 'stroke-width': '1.6', 'stroke-linejoin': 'round' })
        : h('path', { d: 'M7.8 12.3l2.7 2.7 5.7-6', fill: 'none', stroke: '#fff', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    svg.style.width = size + 'px'; svg.style.height = size + 'px';
    const tt = h('title'); tt.textContent = t.label || ''; svg.prepend(tt);
    return svg;
  }

  const nf = new Intl.NumberFormat('en-US');
  const num = (n) => h('span', { class: 'num' }, nf.format(n || 0));
  function size(b) {
    if (!b) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; let v = b;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return (v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)) + ' ' + u[i];
  }
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function bgd(t) { return new Date(t + 3 * 3600000); }
  function date(t, time) {
    if (!t) return '—';
    const d = bgd(t);
    let s = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    if (time) { let hh = d.getUTCHours(); const pm = hh >= 12; hh = hh % 12 || 12; s += ` · ${hh}:${String(d.getUTCMinutes()).padStart(2, '0')} ${pm ? 'م' : 'ص'}`; }
    return s;
  }
  function clock(t) { const d = bgd(t); let hh = d.getUTCHours(); const pm = hh >= 12; hh = hh % 12 || 12; return `${hh}:${String(d.getUTCMinutes()).padStart(2, '0')} ${pm ? 'م' : 'ص'}`; }
  function ago(t) {
    if (!t) return '—';
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 60) return 'الآن';
    if (s < 3600) return `قبل ${Math.floor(s / 60)} د`;
    if (s < 86400) return `قبل ${Math.floor(s / 3600)} س`;
    if (s < 30 * 86400) return `قبل ${Math.floor(s / 86400)} يوم`;
    return date(t);
  }
  let regionNames = null;
  try { regionNames = new Intl.DisplayNames(['ar'], { type: 'region' }); } catch {}
  const flag = (cc) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((ch) => 127397 + ch.charCodeAt(0))) : '🌐');
  const country = (cc) => (cc && cc !== 'unknown' ? `${flag(cc)} ${(regionNames && regionNames.of(cc)) || cc}` : 'غير معروف');
  const initials = (n) => (String(n || '؟').trim()[0] || '؟');
  function avatar(u, cls) {
    return h('div', { class: 'av' + (cls ? ' ' + cls : '') }, u.avatarUrl ? h('img', { src: u.avatarUrl, alt: '', loading: 'lazy' }) : initials(u.name), u.online ? h('i', { class: 'on' }) : null);
  }
  function nameWithBadge(u) {
    const b = (u.badges || [])[0];
    return h('span', { class: 't' }, h('span', { class: 'nm' }, u.name || '—'), b ? badgeIcon(b) : null);
  }
  const SUB = { active: ['فعّال', 'ok'], expired: ['منتهي', 'bad'], paused: ['موقوف', 'warn'], upcoming: ['قادم', 'info'], none: ['بدون اشتراك', ''], coach: ['الكابتن', 'accent'] };
  const subTag = (s) => { const [l, c] = SUB[s.state] || [s.state, '']; return h('span', { class: 'tag ' + c }, l, s.state === 'active' ? [' · ', h('span', { class: 'num' }, String(s.daysLeft)), ' يوم'] : null); };
  const PLAN_OPTS = [['3m', '3 أشهر'], ['6m', '6 أشهر'], ['12m', 'سنة'], ['vip', 'VIP (شهر)']];
  const PLAN_LABEL = Object.fromEntries(PLAN_OPTS);
  const PLAT = { ios: 'آيفون', android: 'أندرويد', web: 'المتصفح', unknown: 'غير معروف' };
  const LANG = { ar: 'العربية', en: 'English', ckb: 'سوراني', kmr: 'بادیني' };
  const GEN = { m: 'ذكر', f: 'أنثى', unknown: 'غير محدد', x: 'غير محدد' };

  async function api(path, opts = {}) {
    const init = { method: opts.method || 'GET', headers: {}, credentials: 'same-origin' };
    if (opts.file) { init.body = opts.file; init.headers['content-type'] = opts.file.type || 'application/octet-stream'; }
    else if (opts.body !== undefined) { init.body = JSON.stringify(opts.body); init.headers['content-type'] = 'application/json'; }
    const res = await fetch(API + path, init);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !path.startsWith('/login')) { S.staff = null; renderLogin(); throw new Error(data.message || 'سجّل الدخول'); }
    if (!res.ok) { const e = new Error(data.message || 'صار خطأ'); e.data = data; e.status = res.status; throw e; }
    return data;
  }
  function toast(msg, bad) {
    const t = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: 'status' }, msg);
    document.body.append(t);
    setTimeout(() => t.remove(), 2800);
  }
  const fail = (e) => toast(e.message || 'صار خطأ', true);

  // نافذة تأكيد: ترجع true/false ، و typeWord يطلب كتابة كلمة معيّنة
  function confirmBox({ title, text, ok = 'تأكيد', danger, typeWord, input, inputLabel, inputValue }) {
    return new Promise((resolve) => {
      const inp = input || typeWord ? h(input === 'area' ? 'textarea' : 'input', { class: 'input', value: inputValue || '', placeholder: typeWord ? `اكتب «${typeWord}»` : '', 'aria-label': inputLabel || title }) : null;
      const okBtn = h('button', { class: 'btn ' + (danger ? 'danger' : ''), type: 'button' }, ok);
      const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(false); } };
      const close = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey, true); resolve(v); };
      const wrap = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('div', { class: 'scrim', onclick: () => close(false) }),
        h('div', { class: 'box', style: { position: 'relative', zIndex: 51 } },
          h('h4', null, title), text ? h('p', null, text) : null,
          inp ? h('div', { class: 'field', style: { marginBottom: '16px' } }, inputLabel ? h('span', null, inputLabel) : null, inp) : null,
          h('div', { class: 'row end' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => close(false) }, 'إلغاء'), okBtn)));
      okBtn.onclick = () => {
        if (typeWord && inp.value.trim() !== typeWord) { inp.focus(); toast(`اكتب «${typeWord}» بالضبط`, true); return; }
        close(input ? inp.value : true);
      };
      document.addEventListener('keydown', onKey, true);
      document.body.append(wrap);
      (inp || okBtn).focus();
    });
  }
  function drawer(title, body, onClose) {
    let closed = false;
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.modal')) close(); };
    const close = () => {
      if (closed) return; closed = true;
      wrap.remove(); document.removeEventListener('keydown', onKey); window.removeEventListener('hashchange', close);
      onClose && onClose();
    };
    const closeBtn = h('button', { class: 'icon-btn', type: 'button', onclick: close, 'aria-label': 'إغلاق' }, ic('x'));
    const wrap = h('div', null, h('div', { class: 'scrim', onclick: close }),
      h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('div', { class: 'dh' }, closeBtn, h('b', { style: { fontSize: '17px' } }, title)),
        body));
    document.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', close);
    document.body.append(wrap);
    closeBtn.focus();
    return { close, wrap };
  }
  function sw(checked, onchange, label) {
    return h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked), 'aria-label': label || '' }), h('i'));
  }
  const field = (label, el, hint) => h('label', { class: 'field' }, h('span', null, label), el, hint ? h('small', null, hint) : null);
  const can = (p) => S.staff && (S.staff.kind === 'owner' || S.staff.perms[p]);

  // مشغل فيديو بتحكم كامل: تشغيل، تقديم وتأخير، سرعة، ملء الشاشة
  function playVideo(url, title) {
    const v = h('video', { src: url, playsinline: true, preload: 'metadata' });
    const playB = h('button', { type: 'button', 'aria-label': 'تشغيل' }, ic('play', 18));
    const bar = h('input', { type: 'range', min: '0', max: '1000', value: '0', 'aria-label': 'التقدم' });
    const tm = h('span', { class: 'tm' }, '0:00 / 0:00');
    const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const speeds = [0.5, 1, 1.5, 2].map((sp) => h('button', { type: 'button', class: sp === 1 ? 'on' : '', onclick: (e) => { v.playbackRate = sp; [...e.target.parentNode.querySelectorAll('.sp')].forEach((x) => x.classList.toggle('on', x === e.target)); } }, sp + 'x'));
    speeds.forEach((b) => b.classList.add('sp'));
    v.addEventListener('timeupdate', () => { if (v.duration) { bar.value = String(Math.round((v.currentTime / v.duration) * 1000)); tm.textContent = `${fmtT(v.currentTime)} / ${fmtT(v.duration)}`; } });
    v.addEventListener('loadedmetadata', () => { tm.textContent = `0:00 / ${fmtT(v.duration)}`; });
    v.addEventListener('play', () => { playB.replaceChildren(ic('pause', 18)); });
    v.addEventListener('pause', () => { playB.replaceChildren(ic('play', 18)); });
    playB.onclick = () => (v.paused ? v.play() : v.pause());
    v.onclick = () => (v.paused ? v.play() : v.pause());
    bar.oninput = () => { if (v.duration) v.currentTime = (Number(bar.value) / 1000) * v.duration; };
    const back = h('button', { type: 'button', 'aria-label': 'رجوع 10 ثواني', onclick: () => { v.currentTime = Math.max(0, v.currentTime - 10); } }, '-10');
    const fwd = h('button', { type: 'button', 'aria-label': 'تقديم 10 ثواني', onclick: () => { v.currentTime = Math.min(v.duration || 0, v.currentTime + 10); } }, '+10');
    const full = h('button', { type: 'button', 'aria-label': 'ملء الشاشة', onclick: () => (v.requestFullscreen ? v.requestFullscreen() : v.webkitEnterFullscreen && v.webkitEnterFullscreen()) }, ic('full', 18));
    const close = () => { v.pause(); wrap.remove(); };
    const wrap = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'فيديو' },
      h('div', { class: 'scrim', onclick: close }),
      h('div', { class: 'box wide', style: { position: 'relative', zIndex: 51 } },
        h('div', { class: 'player-title' }, h('b', null, title || 'فيديو'), h('button', { class: 'icon-btn', type: 'button', onclick: close, 'aria-label': 'إغلاق', style: { background: '#1c1c22', borderColor: '#2a2a33', color: '#fff' } }, ic('x'))),
        h('div', { class: 'player' }, v),
        h('div', { class: 'player-bar' }, playB, back, fwd, bar, tm, ...speeds, full)));
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
      if (e.key === ' ') { e.preventDefault(); playB.click(); }
      if (e.key === 'ArrowRight') v.currentTime += 5;
      if (e.key === 'ArrowLeft') v.currentTime -= 5;
    });
    document.body.append(wrap);
    playB.focus();
    v.play().catch(() => {});
  }

  function pickFile(accept) {
    return new Promise((resolve) => {
      const i = h('input', { type: 'file', accept: accept || '*/*', style: { display: 'none' } });
      i.onchange = () => { resolve(i.files[0] || null); i.remove(); };
      document.body.append(i);
      i.click();
    });
  }

  // ---------- الثيم ----------
  function applyTheme() {
    const pref = localStorage.getItem('iqf_admin_theme') || 'auto';
    const dark = pref === 'dark' || (pref === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  applyTheme();

  // ---------- الدخول ----------
  function renderLogin() {
    clearTimers();
    const user = h('input', { class: 'input ltr', autocomplete: 'username', value: 'owner', dir: 'ltr', required: true });
    const pass = h('input', { class: 'input ltr', type: 'password', autocomplete: 'current-password', dir: 'ltr', required: true });
    const errEl = h('div', { class: 'login-err', role: 'alert' });
    const btn = h('button', { class: 'btn', type: 'submit' }, 'دخول');
    const form = h('form', { class: 'login-card', onsubmit: async (e) => {
      e.preventDefault();
      btn.disabled = true; errEl.textContent = '';
      try {
        const r = await api('/login', { method: 'POST', body: { username: user.value.trim(), password: pass.value } });
        S.staff = r.staff; pass.value = '';
        await boot();
      } catch (x) { errEl.textContent = x.message; } finally { btn.disabled = false; }
    } },
      h('img', { src: 'icon.png', alt: '' }),
      h('h1', null, 'لوحة تحكم عراق فيت'),
      h('p', null, 'للمالك وفريق الإشراف فقط'),
      field('اسم المستخدم', user), field('كلمة السر', pass), btn, errEl);
    $app.replaceChildren(h('div', { class: 'login' }, form));
    pass.focus();
  }

  // ---------- الهيكل ----------
  const NAV = [
    ['home', 'الرئيسية', 'home', 'overview'],
    ['users', 'المستخدمين', 'users', 'users'],
    ['monitor', 'المراقبة والإنذارات', 'pulse', 'monitor'],
    ['support', 'الدعم المباشر', 'chat', 'support'],
    ['badges', 'التوثيق والشارات', 'badge', 'badges'],
    ['appeals', 'الطعون', 'scale', 'appeals'],
    ['features', 'إظهار وإخفاء الميزات', 'toggle', 'features'],
    ['forum', 'المنتدى وومضات', 'forum', 'forum'],
    ['update', 'شاشة التحديث', 'update', 'update'],
    ['announce', 'الإعلانات', 'megaphone', 'update'],
    ['notify', 'الإشعارات', 'bell', 'notify'],
    ['storage', 'التخزين', 'disk', 'storage'],
    'sep',
    ['founder', 'حساب المؤسس', 'crown', 'owner'],
    ['staff', 'فريق الإشراف', 'shield', 'owner'],
    ['log', 'سجل العمليات', 'list', 'log']
  ];
  function clearTimers() { S.cleanups.forEach((f) => { try { f(); } catch {} }); S.cleanups = []; }
  function every(ms, fn) { const id = setInterval(() => { if (!document.hidden) fn(); }, ms); S.cleanups.push(() => clearInterval(id)); }

  async function boot() {
    try {
      const me = await api('/me');
      S.staff = me.staff; S.meta = me;
    } catch { return renderLogin(); }
    window.addEventListener('hashchange', route);
    route();
    // عدادات القائمة الجانبية (الدعم، الطلبات، الطعون) تتحدث لحالها
    if (can('overview')) { refreshCounts(); setInterval(() => { if (!document.hidden && S.staff) refreshCounts(); }, 8000); }
  }
  async function refreshCounts() {
    try { S.live = await api('/live'); paintCounts(); } catch {}
  }
  function paintCounts() {
    if (!S.live) return;
    const map = { support: S.live.supportUnread, badges: S.live.badgeRequests, appeals: S.live.appeals, forum: S.live.reports };
    for (const [k, n] of Object.entries(map)) {
      const el = document.querySelector(`[data-count="${k}"]`);
      if (el) { el.textContent = n > 99 ? '99+' : String(n || ''); el.hidden = !n; }
    }
    document.title = (S.live.supportUnread ? `(${S.live.supportUnread}) ` : '') + 'لوحة تحكم عراق فيت';
  }

  function route() {
    const [v, p] = (location.hash.slice(1) || 'home').split('/');
    const item = NAV.find((n) => n !== 'sep' && n[0] === v && can(n[3]));
    S.view = item ? v : (NAV.find((n) => n !== 'sep' && can(n[3])) || ['home'])[0];
    S.param = p ? decodeURIComponent(p) : null;
    render();
  }
  function go(v, p) { location.hash = p ? `${v}/${encodeURIComponent(p)}` : v; }

  function render() {
    clearTimers();
    const side = h('nav', { class: 'side', 'aria-label': 'الأقسام' },
      h('div', { class: 'brand' }, h('img', { src: 'icon.png', alt: '' }), h('div', null, h('b', null, 'عراق فيت'), h('span', null, 'لوحة التحكم'))),
      NAV.filter((n) => n === 'sep' || can(n[3])).map((n) => n === 'sep' ? h('div', { class: 'nav-sep' }) :
        h('a', { class: 'nav' + (S.view === n[0] ? ' on' : ''), href: '#' + n[0], 'aria-current': S.view === n[0] ? 'page' : null, onclick: () => side.classList.remove('open') }, ic(n[2]), n[1],
          ['support', 'badges', 'appeals', 'forum'].includes(n[0]) ? h('span', { class: 'count num', 'data-count': n[0], hidden: true }) : null)),
      h('div', { class: 'side-foot' },
        h('div', { class: 'av sm' }, initials(S.staff.name)),
        h('div', { class: 'who' }, h('b', null, S.staff.name), h('span', null, S.staff.kind === 'owner' ? 'المالك' : 'مشرف')),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'الوضع الليلي', title: 'الوضع الليلي', onclick: () => {
          const cur = document.documentElement.dataset.theme; localStorage.setItem('iqf_admin_theme', cur === 'dark' ? 'light' : 'dark'); applyTheme(); render();
        } }, ic(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'تسجيل الخروج', title: 'تسجيل الخروج', onclick: async () => { await api('/logout', { method: 'POST' }).catch(() => {}); S.staff = null; renderLogin(); } }, ic('logout'))));
    const main = h('main', { class: 'main' });
    $app.replaceChildren(h('div', { class: 'shell' }, side, main));
    const title = (NAV.find((n) => n !== 'sep' && n[0] === S.view) || [])[1];
    const top = h('div', { class: 'top' },
      h('button', { class: 'icon-btn menu-btn', type: 'button', 'aria-label': 'القائمة', onclick: () => side.classList.toggle('open') }, ic('menu')),
      h('div', { class: 'grow' }, h('h2', null, title)));
    main.append(top);
    const views = { forum: viewForum, home: viewHome, users: viewUsers, support: viewSupport, badges: viewBadges, appeals: viewAppeals, features: viewFeatures, update: viewUpdate, announce: viewAnnounce, notify: viewNotify, monitor: viewMonitor, storage: viewStorage, founder: viewFounder, staff: viewStaff, log: viewLog };
    (views[S.view] || viewHome)(main, top);
    paintCounts();
  }

  // ---------- الرئيسية ----------
  function bars(series, color) {
    const max = Math.max(1, ...series.map((x) => x.n));
    return h('div', null,
      h('div', { class: 'bars' }, series.map((x) => h('i', { class: 'b', style: { height: `${(x.n / max) * 100}%`, background: color || '' }, 'data-tip': `${x.d.slice(5)} · ${x.n}` }))),
      h('div', { class: 'bars-x' }, h('span', null, series[0] ? series[0].d.slice(5) : ''), h('span', null, series.length ? series[series.length - 1].d.slice(5) : '')));
  }
  function hbars(rows, label) {
    const total = rows.reduce((a, r) => a + r.n, 0) || 1;
    const max = Math.max(1, ...rows.map((r) => r.n));
    if (!rows.length) return h('div', { class: 'empty small' }, 'ماكو بيانات بعد');
    return h('div', null, rows.slice(0, 8).map((r) => h('div', { class: 'hbar' }, h('span', { title: label(r.k) }, label(r.k)), h('div', { class: 'tr' }, h('i', { style: { width: `${(r.n / max) * 100}%` } })), h('span', { class: 'n num' }, `${Math.round((r.n / total) * 100)}%`))));
  }
  const PALETTE = ['#4F46E5', '#0EA5E9', '#14B8A6', '#F97316', '#A855F7', '#EC4899', '#84CC16', '#64748B'];
  function split(rows, label) {
    const total = rows.reduce((a, r) => a + r.n, 0);
    if (!total) return h('div', { class: 'empty small' }, 'ماكو بيانات بعد');
    return h('div', null,
      h('div', { class: 'split' }, rows.map((r, i) => h('i', { style: { width: `${(r.n / total) * 100}%`, background: PALETTE[i % PALETTE.length] } }))),
      h('div', { class: 'legend' }, rows.map((r, i) => h('span', { style: { '--c': PALETTE[i % PALETTE.length] } }, `${label(r.k)} `, h('b', { class: 'num' }, nf.format(r.n))))));
  }

  function viewHome(main, top) {
    const livePill = h('span', { class: 'live-pill' }, h('i', { class: 'dot' }), 'مباشر');
    top.append(livePill);
    const kpis = h('div', { class: 'kpis' });
    const onlineCard = h('div', { class: 'card' }, h('h3', null, 'المتصلين الآن'), h('div', { class: 'empty small' }, '...'));
    const statsBox = h('div', { class: 'grid' }, h('div', { class: 'card empty' }, 'دا نحمّل الإحصائيات...'));
    main.append(kpis, h('div', { class: 'grid g2', style: { marginBottom: '16px' } }, onlineCard, h('div', { class: 'card', id: 'subs-card' }, h('h3', null, 'الاشتراكات'), h('div', { class: 'empty small' }, '...'))), statsBox);

    const kpi = (lbl, val, foot, onclick, cls) => h('div', { class: 'card kpi' + (onclick ? ' clickable' : ''), onclick, role: onclick ? 'link' : null, tabindex: onclick ? '0' : null }, h('span', { class: 'lbl' }, lbl), h('span', { class: 'val num ' + (cls || '') }, nf.format(val || 0)), foot ? h('span', { class: 'foot' }, foot) : null);
    async function live() {
      try {
        const L = await api('/live');
        S.live = L; paintCounts();
        kpis.replaceChildren(
          kpi(h('span', { style: { color: 'var(--ok)', display: 'inline-flex' } }, h('i', { class: 'dot' })), L.onlineNow, 'مشترك فاتح التطبيق', () => go('users', 'online'), 'ok'),
          kpi('رسائل اليوم', L.messagesToday, 'بين الكابتن والمشتركين'),
          kpi('مكالمات اليوم', L.callsToday),
          kpi('الدعم المفتوح', L.supportOpen, L.supportUnread ? `${L.supportUnread} بانتظار الرد` : 'كلها مردود عليها', can('support') ? () => go('support') : null),
          kpi('طلبات التوثيق', L.badgeRequests, 'بانتظار المراجعة', can('badges') ? () => go('badges') : null),
          kpi('الطعون', L.appeals, 'بانتظار المراجعة', can('appeals') ? () => go('appeals') : null),
          kpi('بلاغات المنتدى', L.reports, 'بانتظار المراجعة', can('forum') ? () => go('forum', 'reports') : null));
        kpis.firstChild.querySelector('.lbl').append(' متصل الآن');
        onlineCard.replaceChildren(h('h3', null, 'المتصلين الآن', h('span', { class: 'grow' }), h('span', { class: 'tag ' + (L.coach.online ? 'ok' : '') }, L.coach.online ? 'الكابتن متصل' : L.coach.lastSeenAt ? `الكابتن ${ago(L.coach.lastSeenAt)}` : 'الكابتن غير متصل')),
          L.onlineList.length ? h('div', { class: 'list' }, L.onlineList.map((u) => h('div', { class: 'li click', onclick: () => openUser(u.id) }, avatar({ ...u, online: true }, 'sm'), h('div', { class: 'grow' }, h('div', { class: 't' }, u.name)), h('span', { class: 'small muted' }, country(u.country)))))
            : h('div', { class: 'empty small' }, 'ماكو أحد متصل هسه'));
      } catch (e) { if (e.status !== 401) kpis.replaceChildren(h('div', { class: 'card empty' }, e.message)); }
    }
    live();
    every(5000, live);

    api('/stats').then((st) => {
      const s = st.subscriptions;
      document.getElementById('subs-card')?.replaceChildren(h('h3', null, 'الاشتراكات', h('span', { class: 'grow' }), h('span', { class: 'muted small' }, 'المجموع ', num(st.members))),
        split([{ k: 'active', n: s.active }, { k: 'expired', n: s.expired }, { k: 'paused', n: s.paused }, { k: 'none', n: s.none + (s.upcoming || 0) }].filter((x) => x.n), (k) => ({ active: 'فعّال', expired: 'منتهي', paused: 'موقوف', none: 'بدون' })[k]),
        h('div', { class: 'row', style: { marginTop: '12px' } }, h('span', { class: 'tag warn' }, 'يخلص خلال 7 أيام: ', h('span', { class: 'num' }, String(s.expiring))), h('span', { class: 'tag' }, 'الرسائل الكلية: ', num(st.totals.messages)), h('span', { class: 'tag' }, 'المكالمات: ', num(st.totals.calls))));
      statsBox.replaceChildren(
        h('div', { class: 'grid g2' },
          h('div', { class: 'card' }, h('h3', null, 'الرسائل', h('span', { class: 'grow' }), h('span', { class: 'muted small' }, 'آخر 30 يوم')), bars(st.messages30)),
          h('div', { class: 'card' }, h('h3', null, 'المشتركين الجدد', h('span', { class: 'grow' }), h('span', { class: 'muted small' }, 'آخر 30 يوم')), bars(st.joins30, '#14B8A6'))),
        h('div', { class: 'grid g3' },
          h('div', { class: 'card' }, h('h3', null, 'من وين المشتركين؟'), hbars(st.countries, country)),
          h('div', { class: 'card' }, h('h3', null, 'ذكر وأنثى'), split(st.gender, (k) => GEN[k] || k), h('p', { class: 'small muted', style: { marginBottom: 0 } }, 'المشترك يختار جنسه من ملفه (اختياري).'),
            h('div', { class: 'sep' }), h('h3', null, 'الأجهزة'), split(st.platforms, (k) => PLAT[k] || k)),
          h('div', { class: 'card' }, h('h3', null, 'لغة التطبيق'), hbars(st.languages, (k) => LANG[k] || k), h('div', { class: 'sep' }), h('h3', null, 'إصدار التطبيق'), hbars(st.versions, (k) => (k === 'unknown' ? 'قديم' : 'v' + k)))),
        h('p', { class: 'small muted' }, `آخر تحديث للإحصائيات: ${clock(st.at)} · تتحدث كل 5 دقايق`));
    }).catch((e) => statsBox.replaceChildren(h('div', { class: 'card empty' }, e.message)));
  }

  // ---------- المستخدمين ----------
  function viewUsers(main) {
    const FILTERS = [['all', 'الكل'], ['online', 'متصل الآن'], ['active', 'اشتراك فعّال'], ['expiring', 'يخلص قريباً'], ['expired', 'منتهي'], ['banned', 'محظور']];
    let filter = S.param && FILTERS.some((f) => f[0] === S.param) ? S.param : 'all';
    let q = '';
    const search = h('input', { class: 'input', type: 'search', placeholder: 'ابحث بالاسم أو الانستغرام أو الرقم', 'aria-label': 'بحث' });
    const chips = h('div', { class: 'chips' });
    const list = h('div', { class: 'list' }, h('div', { class: 'empty' }, '...'));
    const count = h('span', { class: 'muted small' });
    const addBtn = can('users_edit') ? h('button', { class: 'btn', type: 'button', onclick: () => addMember(load) }, ic('plus'), 'إضافة مشترك') : null;
    main.append(h('div', { class: 'card' }, h('div', { class: 'row', style: { marginBottom: '12px' } }, h('div', { style: { flex: '1 1 260px' } }, search), count, addBtn), chips, h('div', { class: 'sep' }), list));
    const paintChips = () => chips.replaceChildren(...FILTERS.map(([k, l]) => h('button', { class: 'chip' + (filter === k ? ' on' : ''), type: 'button', onclick: () => { filter = k; paintChips(); load(); } }, l)));
    paintChips();
    let t;
    search.oninput = () => { clearTimeout(t); t = setTimeout(() => { q = search.value.trim(); load(); }, 250); };
    async function load() {
      try {
        const r = await api(`/users?filter=${filter}&q=${encodeURIComponent(q)}`);
        count.textContent = `${r.items.length} مستخدم`;
        if (!r.items.length) return list.replaceChildren(h('div', { class: 'empty' }, 'ماكو نتائج'));
        list.replaceChildren(...r.items.map((u) => h('div', { class: 'li click', role: 'button', tabindex: '0', onclick: () => openUser(u.id, load), onkeydown: (e) => { if (e.key === 'Enter') openUser(u.id, load); } },
          avatar(u),
          h('div', { class: 'grow' }, nameWithBadge(u), h('div', { class: 's' }, [u.instagram ? '@' + u.instagram : null, country(u.country), PLAT[u.platform] || null, u.online ? 'متصل الآن' : `آخر ظهور ${ago(u.lastSeenAt)}`].filter(Boolean).join(' · '))),
          u.ban ? h('span', { class: 'tag bad' }, 'محظور') : null,
          subTag(u.sub))));
      } catch (e) { list.replaceChildren(h('div', { class: 'empty' }, e.message)); }
    }
    load();
    every(15000, load);
  }

  // إضافة مشترك من اللوحة: يطلع كود الدعوة جاهز للنسخ
  function addMember(onDone) {
    const name = h('input', { class: 'input', placeholder: 'اسم المشترك' });
    const phone = h('input', { class: 'input ltr', placeholder: '07xxxxxxxxx', inputmode: 'tel' });
    const insta = h('input', { class: 'input ltr', placeholder: 'username' });
    const plan = h('select', { class: 'input' }, PLAN_OPTS.map(([v, l]) => h('option', { value: v }, l)));
    const out = h('div');
    const body = h('div', { style: { padding: '16px', display: 'grid', gap: '14px' } },
      field('الاسم', name), h('div', { class: 'grid g2' }, field('الهاتف (اختياري)', phone), field('انستغرام (اختياري)', insta)), field('الباقة', plan), out,
      h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: async (e) => {
        e.target.disabled = true;
        try {
          const r = await api('/members', { method: 'POST', body: { name: name.value.trim(), phone: phone.value.trim(), instagram: insta.value.trim().replace(/^@/, ''), plan: plan.value } });
          out.replaceChildren(h('div', { class: 'card', style: { textAlign: 'center', background: 'var(--accent-soft)' } }, h('div', { class: 'small muted' }, 'كود الدعوة (يدخل بيه المشترك للتطبيق)'),
            h('div', { class: 'num ltr', style: { fontSize: '30px', fontWeight: 800, letterSpacing: '6px', margin: '6px 0' } }, r.invite.code),
            h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { navigator.clipboard.writeText(r.invite.code).then(() => toast('انسخ الكود')); } }, 'نسخ الكود')));
          toast('انضاف المشترك'); onDone && onDone();
        } catch (er) { fail(er); e.target.disabled = false; }
      } }, 'إضافة')));
    drawer('إضافة مشترك', body);
  }

  async function openUser(id, onChange) {
    const body = h('div', { class: 'db' }, h('div', { class: 'empty' }, '...'));
    const d = drawer('ملف المستخدم', body, onChange);
    async function load() {
      let u;
      try { u = await api('/users/' + encodeURIComponent(id)); } catch (e) { return body.replaceChildren(h('div', { class: 'empty' }, e.message)); }
      const sections = [];
      sections.push(h('div', { class: 'card' },
        h('div', { class: 'row', style: { gap: '14px', alignItems: 'center' } }, avatar(u, 'lg'),
          h('div', { class: 'grow', style: { minWidth: 0 } }, h('div', { style: { fontSize: '20px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' } }, u.name, (u.badgesAll.find((b) => b.status === 'active' && !b.expired)) ? badgeIcon(u.badgesAll.find((b) => b.status === 'active' && !b.expired), 20) : null),
            h('div', { class: 'row', style: { marginTop: '4px' } }, subTag(u.sub), u.online ? h('span', { class: 'tag ok' }, 'متصل الآن') : h('span', { class: 'tag' }, `آخر ظهور ${ago(u.lastSeenAt)}`), u.ban ? h('span', { class: 'tag bad' }, 'محظور') : null))),
        h('div', { class: 'sep' }),
        h('dl', { class: 'kv' },
          h('dt', null, 'انضم'), h('dd', null, date(u.createdAt)),
          h('dt', null, 'البلد'), h('dd', null, country(u.country)),
          h('dt', null, 'الجنس'), h('dd', null, GEN[u.gender || 'unknown']),
          h('dt', null, 'الجهاز'), h('dd', null, `${PLAT[u.platform] || 'غير معروف'}${u.appVersion ? ' · v' + u.appVersion : ''}`),
          u.instagram ? [h('dt', null, 'انستغرام'), h('dd', { class: 'ltr' }, '@' + u.instagram)] : null,
          u.phone ? [h('dt', null, 'الهاتف'), h('dd', { class: 'ltr' }, u.phone)] : null,
          u.city ? [h('dt', null, 'المدينة'), h('dd', null, u.city)] : null,
          u.goal ? [h('dt', null, 'الهدف'), h('dd', null, u.goal)] : null,
          h('dt', null, 'الرسائل'), h('dd', null, num(u.counts.messages)),
          h('dt', null, 'تسجيلات الوزن'), h('dd', null, num(u.counts.checkins)),
          h('dt', null, 'المكالمات'), h('dd', null, num(u.counts.calls)))));

      // بيانات المشترك واشتراكه (تعديل من اللوحة، وكل عملية تنسجل)
      if (u.role === 'member' && can('users_edit')) {
        const f = {};
        const inp = (k, ph, cls) => { f[k] = h('input', { class: 'input' + (cls ? ' ' + cls : ''), value: u[k] || '', placeholder: ph || '' }); return f[k]; };
        const note = h('textarea', { class: 'input', rows: '2', placeholder: 'ملاحظة داخلية' }); note.value = u.note || '';
        sections.push(h('div', { class: 'card' }, h('h3', null, ic('users'), 'بيانات المشترك'),
          h('div', { class: 'grid g2' }, field('الاسم', inp('name')), field('الهاتف', inp('phone', '07xxxxxxxxx', 'ltr')), field('انستغرام', inp('instagram', 'username', 'ltr')), field('المدينة', inp('city')), field('الهدف', inp('goal'))),
          h('div', { style: { marginTop: '12px' } }, field('ملاحظة', note)),
          h('div', { class: 'row end', style: { marginTop: '12px' } },
            u.avatarUrl ? h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => { if (!(await confirmBox({ title: 'شيل صورة الملف؟', ok: 'شيل' }))) return; try { await api('/users/' + u.id, { method: 'PATCH', body: { removeAvatar: true } }); toast('انشالت الصورة'); load(); } catch (e) { fail(e); } } }, 'شيل الصورة') : null,
            h('button', { class: 'btn', type: 'button', onclick: async () => {
              try { const r = await api('/users/' + u.id, { method: 'PATCH', body: { name: f.name.value.trim(), phone: f.phone.value.trim(), instagram: f.instagram.value.trim().replace(/^@/, ''), city: f.city.value.trim(), goal: f.goal.value.trim(), note: note.value } }); toast(Object.keys(r.changes).length ? 'انحفظت التعديلات' : 'ماكو تغيير'); load(); } catch (e) { fail(e); }
            } }, 'حفظ'))));
        const st = u.sub.state;
        const act = async (body, msg) => { try { await api(`/users/${u.id}/subscription`, { method: 'POST', body }); toast(msg); load(); } catch (e) { fail(e); } };
        const days = h('input', { class: 'input num', type: 'number', min: '1', max: '400', value: '7', style: { width: '90px' } });
        const plan = h('select', { class: 'input', style: { width: 'auto' } }, PLAN_OPTS.map(([v, l]) => h('option', { value: v }, l)));
        sections.push(h('div', { class: 'card' }, h('h3', null, ic('update'), 'الاشتراك'),
          h('div', { class: 'row', style: { marginBottom: '12px' } }, subTag(u.sub), u.sub.endsAt ? h('span', { class: 'small muted' }, (st === 'expired' ? 'انتهى ' : 'ينتهي ') + date(u.sub.endsAt)) : null),
          h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '8px' } },
            st === 'active' || st === 'paused' ? [h('span', { class: 'small' }, 'تمديد'), days, h('span', { class: 'small' }, 'يوم'), h('button', { class: 'btn ghost sm', type: 'button', onclick: () => act({ action: 'extend', days: Number(days.value) }, 'انمدّد الاشتراك') }, 'تمديد')] : null,
            st === 'active' ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => act({ action: 'pause' }, 'انجمّد الاشتراك') }, 'تجميد') : null,
            st === 'paused' ? h('button', { class: 'btn ok sm', type: 'button', onclick: () => act({ action: 'resume' }, 'رجع الاشتراك') }, 'استئناف') : null,
            st === 'active' || st === 'paused' ? h('button', { class: 'btn soft-danger sm', type: 'button', onclick: async () => { if (await confirmBox({ title: 'إنهاء الاشتراك الآن؟', text: 'يبقى بالسجل وبالأرشيف، وتكدر تجدده بعدين.', ok: 'إنهاء', danger: true })) act({ action: 'end' }, 'انتهى الاشتراك'); } }, 'إنهاء') : null),
          h('div', { class: 'sep' }),
          h('div', { class: 'row', style: { gap: '8px' } }, h('span', { class: 'small' }, st === 'active' ? 'تجديد بعد نهايته بباقة' : 'تجديد بباقة'), plan, h('button', { class: 'btn sm', type: 'button', onclick: () => act({ plan: plan.value }, 'انجدد الاشتراك') }, 'تجديد')),
          u.subscriptions.length ? [h('div', { class: 'sep' }), h('div', { class: 'small', style: { fontWeight: 700, marginBottom: '6px' } }, 'أرشيف الاشتراكات'),
            h('div', { class: 'list' }, u.subscriptions.map((x, i) => h('div', { class: 'li' }, h('div', { class: 'grow' }, h('div', { class: 't' }, PLAN_LABEL[x.plan] || x.plan, i === 0 ? h('span', { class: 'tag accent', style: { marginInlineStart: '6px' } }, 'الحالي') : null), h('div', { class: 's' }, `${date(x.startsAt)} ← ${date(x.endsAt)}${x.pausedAt ? ' · مجمّد' : ''}`)))))] : null));
        sections.push(h('div', { class: 'card' }, h('h3', null, ic('lock'), 'الدخول'),
          h('p', { class: 'small muted', style: { marginTop: 0 } }, 'كود جديد يلغي أي كود قديم ما انستخدم. استخدمه إذا المشترك غيّر تلفونه.'),
          h('div', { class: 'row end' }, h('button', { class: 'btn ghost', type: 'button', onclick: async (e) => {
            try { const r = await api(`/users/${u.id}/invite`, { method: 'POST' }); e.target.replaceWith(h('div', { class: 'row' }, h('span', { class: 'num ltr', style: { fontSize: '22px', fontWeight: 800, letterSpacing: '4px' } }, r.code), h('button', { class: 'btn ghost sm', type: 'button', onclick: () => navigator.clipboard.writeText(r.code).then(() => toast('انسخ الكود')) }, 'نسخ'))); } catch (er) { fail(er); }
          } }, 'كود دخول جديد'))));
        if (S.staff.kind === 'owner') sections.push(h('div', { class: 'card', style: { borderColor: 'var(--bad)' } }, h('h3', { style: { color: 'var(--bad)' } }, 'حذف الحساب نهائياً'),
          h('p', { class: 'small muted', style: { marginTop: 0 } }, 'ينحذف المشترك من التطبيق كله: المحادثة والملفات والقياسات والتمارين. ما يرجع أبداً.'),
          h('div', { class: 'row end' }, h('button', { class: 'btn soft-danger', type: 'button', onclick: async () => {
            if (!(await confirmBox({ title: `حذف ${u.name} نهائياً؟`, text: 'كل بياناته تنحذف وما ترجع.', ok: 'حذف نهائي', danger: true, typeWord: 'حذف' }))) return;
            try { await api('/users/' + u.id, { method: 'DELETE' }); toast('انحذف الحساب'); d.close(); onChange && onChange(); } catch (e) { fail(e); }
          } }, 'حذف نهائي'))));
      }

      // الأجهزة الداخلة للحساب
      if (can('users_edit') && u.sessions) {
        const endS = async (sid, all) => {
          if (!(await confirmBox({ title: all ? 'إنهاء كل الأجهزة؟' : 'إنهاء جلسة هذا الجهاز؟', text: u.role === 'member' ? 'يطلع من حسابه ويحتاج كود دخول جديد.' : 'يطلع من حسابه.', ok: 'إنهاء', danger: true }))) return;
          try { await api(`/users/${u.id}/sessions${sid ? '/' + sid : ''}`, { method: 'DELETE' }); toast('انتهت الجلسة'); load(); } catch (e) { fail(e); }
        };
        sections.push(h('div', { class: 'card' }, h('h3', null, ic('lock'), `الأجهزة (${u.sessions.length})`),
          u.sessions.length ? h('div', { class: 'list' }, u.sessions.map((x) => h('div', { class: 'li' }, h('div', { class: 'grow' }, h('div', { class: 't' }, x.device || PLAT[x.platform] || 'جهاز'), h('div', { class: 's' }, [PLAT[x.platform] || null, x.appVersion ? 'v' + x.appVersion : null, country(x.country), 'آخر استخدام ' + ago(x.lastUsedAt)].filter(Boolean).join(' · '))),
            h('button', { class: 'btn ghost sm', type: 'button', onclick: () => endS(x.id) }, 'إنهاء')))) : h('p', { class: 'muted small' }, 'ماكو أجهزة داخلة'),
          u.sessions.length > 1 ? h('div', { class: 'row end', style: { marginTop: '10px' } }, h('button', { class: 'btn soft-danger sm', type: 'button', onclick: () => endS(null, true) }, 'إنهاء كل الأجهزة')) : null));
      }

      // الشارات
      if (can('badges')) {
        const allowed = (S.meta.badges || []).filter((b) => S.staff.badgeTypes.includes(b.type)).sort((a, b) => (a.type === 'founder') - (b.type === 'founder'));
        const typeSel = h('select', { class: 'input' }, allowed.map((b) => h('option', { value: b.type }, b.label)));
        const daysSel = h('select', { class: 'input' }, [['0', 'بدون انتهاء'], ['30', 'شهر'], ['90', '3 أشهر'], ['180', '6 أشهر'], ['365', 'سنة']].map(([v, l]) => h('option', { value: v }, l)));
        let showChat = true, showForum = true;
        sections.push(h('div', { class: 'card' }, h('h3', null, ic('badge'), 'الشارات'),
          u.badgesAll.length ? h('div', { class: 'list' }, u.badgesAll.map((b) => badgeRow(b, load))) : h('p', { class: 'muted small' }, 'ماكو شارات'),
          allowed.length ? [h('div', { class: 'sep' }), h('div', { class: 'grid g2' }, field('منح شارة', typeSel), field('المدة', daysSel)),
            h('div', { class: 'row', style: { margin: '12px 0' } }, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { showChat = e.target.checked; } }), 'تبين بالمحادثات وللكابتن'), h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { showForum = e.target.checked; } }), 'تبين بالمنتدى والفيديوهات')),
            h('button', { class: 'btn', type: 'button', onclick: async () => {
              try { await api(`/users/${u.id}/badges`, { method: 'POST', body: { type: typeSel.value, days: Number(daysSel.value), showChat, showForum } }); toast('انمنحت الشارة'); load(); } catch (e) { fail(e); }
            } }, ic('plus'), 'منح')] : null));
      }

      // الحظر
      if (can('users_edit')) {
        if (u.ban) {
          sections.push(h('div', { class: 'card', style: { borderColor: 'var(--bad)' } }, h('h3', { style: { color: 'var(--bad)' } }, ic('lock'), u.ban.scope === 'forum' ? 'محظور من المنتدى' : 'الحساب محظور'),
            h('dl', { class: 'kv' }, h('dt', null, 'السبب'), h('dd', null, u.ban.reason || '—'), h('dt', null, 'لحد'), h('dd', null, u.ban.until ? date(u.ban.until, true) : 'للأبد'), h('dt', null, 'من'), h('dd', null, date(u.ban.at, true))),
            h('div', { class: 'row end', style: { marginTop: '12px' } }, h('button', { class: 'btn ok', type: 'button', onclick: async () => { try { await api(`/users/${u.id}/ban`, { method: 'DELETE' }); toast('انرفع الحظر'); load(); } catch (e) { fail(e); } } }, 'رفع الحظر'))));
        } else {
          const scope = h('select', { class: 'input' }, h('option', { value: 'app' }, 'كل التطبيق'), h('option', { value: 'forum' }, 'المنتدى بس'));
          const days = h('select', { class: 'input' }, [['1', 'يوم'], ['3', '3 أيام'], ['7', 'أسبوع'], ['30', 'شهر'], ['0', 'للأبد']].map(([v, l]) => h('option', { value: v }, l)));
          const reason = h('input', { class: 'input', placeholder: 'مثلاً: إساءة لمشترك' });
          sections.push(h('div', { class: 'card' }, h('h3', null, ic('lock'), 'حظر الحساب'),
            h('div', { class: 'grid g2' }, field('من وين', scope), field('المدة', days)), h('div', { style: { marginTop: '12px' } }, field('السبب (يبين له)', reason)),
            h('div', { class: 'row end', style: { marginTop: '12px' } }, h('button', { class: 'btn soft-danger', type: 'button', onclick: async () => {
              if (!(await confirmBox({ title: `حظر ${u.name}؟`, text: 'يطلع له سبب الحظر ويقدر يقدّم طعن.', ok: 'حظر', danger: true }))) return;
              try { await api(`/users/${u.id}/ban`, { method: 'POST', body: { scope: scope.value, days: Number(days.value), reason: reason.value } }); toast('انحظر الحساب'); load(); } catch (e) { fail(e); }
            } }, 'حظر'))));
        }
        // إخفاء ميزات عنه
        const feat = h('select', { class: 'input' }, (S.meta.features || []).map((f) => h('option', { value: f.key }, f.label)));
        const fdays = h('select', { class: 'input' }, [['1', 'يوم'], ['7', 'أسبوع'], ['30', 'شهر'], ['0', 'لحد ما أرجعها']].map(([v, l]) => h('option', { value: v }, l)));
        const freason = h('input', { class: 'input', placeholder: 'السبب (يبين له لما يحاول يستخدمها)' });
        sections.push(h('div', { class: 'card' }, h('h3', null, ic('toggle'), 'إخفاء ميزة عنه'),
          u.blocks.length ? h('div', { class: 'list' }, u.blocks.map((b) => h('div', { class: 'li' }, h('div', { class: 'grow' }, h('div', { class: 't' }, (S.meta.features.find((f) => f.key === b.feature) || {}).label || b.feature), h('div', { class: 's' }, `${b.until ? 'لحد ' + date(b.until, true) : 'لحد ما ترجعها'}${b.reason ? ' · ' + b.reason : ''}`)),
            h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => { try { await api('/blocks/' + b.id, { method: 'DELETE' }); toast('رجعت الميزة'); load(); } catch (e) { fail(e); } } }, 'إرجاع')))) : h('p', { class: 'muted small' }, 'كل الميزات ظاهرة له'),
          h('div', { class: 'sep' }), h('div', { class: 'grid g2' }, field('الميزة', feat), field('المدة', fdays)), h('div', { style: { marginTop: '12px' } }, freason),
          h('div', { class: 'row end', style: { marginTop: '12px' } }, h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
            try { await api(`/users/${u.id}/blocks`, { method: 'POST', body: { feature: feat.value, days: Number(fdays.value), reason: freason.value } }); toast('انخفت الميزة عنه'); load(); } catch (e) { fail(e); }
          } }, 'إخفاء'))));
      }
      if (u.appeals.length) sections.push(h('div', { class: 'card' }, h('h3', null, ic('scale'), 'الطعون'), h('div', { class: 'list' }, u.appeals.map((a) => h('div', { class: 'li' }, h('div', { class: 'grow' }, h('div', null, a.text), h('div', { class: 's' }, date(a.created_at, true))), h('span', { class: 'tag ' + ({ pending: 'warn', accepted: 'ok', rejected: 'bad' }[a.status]) }, { pending: 'قيد المراجعة', accepted: 'مقبول', rejected: 'مرفوض' }[a.status]))))));
      if (u.support.length && can('support')) sections.push(h('div', { class: 'card' }, h('h3', null, ic('chat'), 'محادثات الدعم'), h('div', { class: 'list' }, u.support.map((t) => h('div', { class: 'li click', onclick: () => { d.close(); go('support', t.id); } }, h('div', { class: 'grow' }, h('div', { class: 't' }, t.last_preview || '—'), h('div', { class: 's' }, ago(t.last_message_at))), h('span', { class: 'tag ' + (t.status === 'open' ? 'ok' : '') }, t.status === 'open' ? 'مفتوحة' : 'مسكّرة'))))));
      body.replaceChildren(...sections);
    }
    load();
  }

  function badgeRow(b, reload, extra) {
    const st = b.expired ? ['منتهية', 'bad'] : { active: ['فعّالة', 'ok'], suspended: ['معلّقة', 'warn'], revoked: ['ملغية', ''] }[b.status] || [b.status, ''];
    const act = async (body, msg) => { try { await api('/badges/' + b.id, { method: 'PATCH', body }); toast(msg); reload(); } catch (e) { fail(e); } };
    const canEdit = S.staff.badgeTypes.includes(b.type);
    return h('div', { class: 'li' }, badgeIcon(b, 22),
      h('div', { class: 'grow' }, h('div', { class: 't' }, extra || null, b.label), h('div', { class: 's' }, `منذ ${date(b.grantedAt)} · ${b.expiresAt ? 'تنتهي ' + date(b.expiresAt) : 'بدون انتهاء'}${b.showChat ? '' : ' · مخفية بالمحادثات'}`)),
      h('span', { class: 'tag ' + st[1] }, st[0]),
      canEdit && b.status !== 'revoked' ? h('div', { class: 'row' },
        b.status === 'active' ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => act({ status: 'suspended' }, 'انعلّقت الشارة') }, 'تعليق') : h('button', { class: 'btn ghost sm', type: 'button', onclick: () => act({ status: 'active' }, 'رجعت الشارة') }, 'تفعيل'),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => act({ showChat: !b.showChat }, b.showChat ? 'انخفت من المحادثات' : 'تبين بالمحادثات') }, b.showChat ? 'إخفاء بالمحادثات' : 'إظهار بالمحادثات'),
        h('button', { class: 'btn soft-danger sm', type: 'button', onclick: async () => { if (await confirmBox({ title: 'إلغاء الشارة؟', ok: 'إلغاء الشارة', danger: true })) act({ status: 'revoked' }, 'انلغت الشارة'); } }, 'إلغاء')) : null);
  }

  // ---------- الدعم المباشر ----------
  function viewSupport(main) {
    let status = 'open', current = S.param, lastAt = 0;
    const listItems = h('div', { class: 'items' });
    const chips = h('div', { class: 'chips' });
    const chat = h('section', { class: 'sup-chat' }, h('div', { class: 'empty', style: { margin: 'auto' } }, 'اختار محادثة'));
    const prof = h('aside', { class: 'sup-prof' });
    const wrap = h('div', { class: 'card support noprof' + (current ? ' chatting' : '') }, h('div', { class: 'sup-list' }, h('div', { class: 'hd' }, chips), listItems), chat, prof);
    main.append(wrap);
    const paintChips = () => chips.replaceChildren(...[['open', 'المفتوحة'], ['closed', 'المسكّرة'], ['all', 'الكل']].map(([k, l]) => h('button', { class: 'chip' + (status === k ? ' on' : ''), type: 'button', onclick: () => { status = k; paintChips(); loadList(); } }, l)),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'مدار', title: 'مدار: المساعد الذكي', style: { marginInlineStart: 'auto' }, onclick: madarSettings }, ic('sparkle')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'إعدادات الدعم', title: 'إعدادات الدعم', onclick: supportSettings }, ic('settings')));
    // مدار: تشغيل وإطفاء، والدليل اللي يجاوب منه
    async function madarSettings() {
      let st;
      try { st = await api('/madar'); } catch (e) { return fail(e); }
      const owner = S.staff.kind === 'owner';
      const rows = h('div', { class: 'grid', style: { gap: '10px' } });
      const guide = st.guide.map((g) => ({ ...g }));
      const paintGuide = () => rows.replaceChildren(...guide.map((g, i) => h('div', { class: 'card', style: { padding: '12px', display: 'grid', gap: '8px' } },
        h('input', { class: 'input', value: g.q, placeholder: 'السؤال، مثلاً: وين ألكى كود الدعوة؟', disabled: !owner, oninput: (e) => { g.q = e.target.value; } }),
        (() => { const t = h('textarea', { class: 'input', rows: '2', placeholder: 'الجواب بالضبط مثل ما تريده يوصل', disabled: !owner, oninput: (e) => { g.a = e.target.value; } }); t.value = g.a; return t; })(),
        owner ? h('div', { class: 'row end' }, h('button', { class: 'btn soft-danger sm', type: 'button', onclick: () => { guide.splice(i, 1); paintGuide(); } }, 'حذف')) : null)));
      paintGuide();
      const pct = Math.min(100, Math.round((st.usage.today / st.usage.cap) * 100));
      const body = h('div', { style: { padding: '16px', display: 'grid', gap: '16px' } },
        h('p', { class: 'hint', style: { margin: 0 } }, 'مدار يرتّب محادثات الدعم حسب نوعها، ويقترح عليك رد، ويلخّص المحادثة الطويلة. ويجاوب الأسئلة البسيطة فوراً بس من هذا الدليل، وتحت جوابه زر «التحدّث مع فريق الدعم». إذا ما متأكد، أو خلصت حصة اليوم المجانية، يحوّل المحادثة لكم بدون ما يخترع.'),
        st.available ? null : h('div', { class: 'tag bad' }, 'الذكاء الاصطناعي غير مربوط بالخادم'),
        h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', null, 'تشغيل مدار'), h('div', { class: 'small muted' }, 'التصنيف واقتراح الرد والتلخيص')), sw(st.enabled, (v) => { st.enabled = v; }, 'تشغيل مدار')),
        h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', null, 'الجواب الفوري من الدليل'), h('div', { class: 'small muted' }, 'قبل ما يدخل أحد منكم للمحادثة')), sw(st.autoAnswer, (v) => { st.autoAnswer = v; }, 'الجواب الفوري')),
        h('div', null, h('div', { class: 'row' }, h('b', { class: 'grow' }, 'استخدام اليوم'), h('span', { class: 'num small' }, `${st.usage.today} / ${st.usage.cap}`)),
          h('div', { style: { height: '8px', borderRadius: '99px', background: 'var(--line)', marginTop: '6px', overflow: 'hidden' } }, h('div', { style: { width: pct + '%', height: '100%', background: 'var(--accent)' } })),
          h('div', { class: 'small muted', style: { marginTop: '4px' } }, 'ضمن الحصة المجانية. إذا خلصت، مدار يتوقف لحد باجر بدون أي مبلغ.')),
        h('div', { class: 'row' }, h('b', { class: 'grow' }, `دليل التطبيق (${guide.length})`), owner ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { guide.push({ q: '', a: '' }); paintGuide(); } }, 'إضافة سؤال') : null),
        rows,
        owner ? h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
          try { await api('/madar', { method: 'PUT', body: { enabled: st.enabled, autoAnswer: st.autoAnswer, guide: guide.map((g) => ({ q: g.q.trim(), a: g.a.trim() })) } }); toast('انحفظت إعدادات مدار'); d.close(); } catch (e) { fail(e); }
        } }, 'حفظ')) : h('div', { class: 'small muted' }, 'يعدّله المالك فقط'));
      const d = drawer('مدار: المساعد الذكي', body);
    }
    // الرد التلقائي وإعلان دخول المشرف للمحادثة
    async function supportSettings() {
      let st;
      try { st = await api('/support-settings'); } catch (e) { return fail(e); }
      const owner = S.staff.kind === 'owner';
      const text = h('textarea', { class: 'input', rows: 3, value: st.autoText, disabled: !owner });
      const body = h('div', { class: 'stack', style: { padding: '16px', display: 'grid', gap: '16px' } },
        h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', null, 'الرد التلقائي'), h('div', { class: 'small muted' }, 'يوصل للشخص أول ما يكتب، مع إشعار')), sw(st.autoReply, (v) => { st.autoReply = v; }, 'الرد التلقائي')),
        field('نص الرد التلقائي', text, owner ? null : 'يعدّله المالك فقط'),
        h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', null, 'إعلان «انضم فلان إلى المحادثة»'), h('div', { class: 'small muted' }, 'للكل (المالك فقط)')), sw(st.joinNotice, (v) => { st.joinNotice = v; }, 'إعلان الدخول للكل')),
        h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', null, 'إعلان دخولي أنا'), h('div', { class: 'small muted' }, 'إطفاؤه يخلّيك ترد بدون ما يظهر اسمك يدخل')), sw(st.myJoinNotice, (v) => { st.myJoinNotice = v; }, 'إعلان دخولي')),
        h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
          try { await api('/support-settings', { method: 'PUT', body: { autoReply: st.autoReply, autoText: text.value.trim(), joinNotice: st.joinNotice, myJoinNotice: st.myJoinNotice } }); toast('انحفظت إعدادات الدعم'); d.close(); } catch (e) { fail(e); }
        } }, 'حفظ')));
      const d = drawer('إعدادات الدعم', body);
    }
    paintChips();
    async function loadList() {
      try {
        const r = await api('/support?sort=priority&status=' + status);
        if (!r.items.length) return listItems.replaceChildren(h('div', { class: 'empty small' }, 'ماكو محادثات'));
        listItems.replaceChildren(...r.items.map((t) => h('div', { class: 'li click' + (t.id === current ? ' on' : ''), style: t.id === current ? { background: 'var(--accent-soft)' } : null, onclick: () => open(t.id) },
          avatar(t, 'sm'),
          h('div', { class: 'grow' }, h('div', { class: 't' }, h('span', { class: 'nm' }, t.name), t.visitor ? h('span', { class: 'tag info' }, 'زائر') : t.role === 'coach' ? h('span', { class: 'tag accent' }, 'الكابتن') : null),
            h('div', { class: 's' }, t.preview || 'محادثة جديدة'),
            t.categoryLabel || t.needsHuman ? h('div', { class: 'row', style: { gap: '4px', marginTop: '4px', flexWrap: 'wrap' } },
              t.urgent ? h('span', { class: 'tag bad' }, 'عاجل') : null,
              t.categoryLabel ? h('span', { class: 'tag ' + ({ technical: 'warn', subscription: 'accent', complaint: 'bad', general: '' }[t.category] || '') }, t.categoryLabel) : null,
              t.needsHuman ? h('span', { class: 'tag info' }, 'يريد إنسان') : null) : null),
          h('div', { style: { textAlign: 'end' } }, h('div', { class: 'small muted' }, ago(t.lastMessageAt)), t.unread ? h('span', { class: 'tag bad', style: { marginTop: '4px' } }, 'جديد') : null))));
      } catch (e) { listItems.replaceChildren(h('div', { class: 'empty small' }, e.message)); }
    }
    function open(id) { current = id; lastAt = 0; history.replaceState(null, '', '#support/' + id); wrap.classList.add('chatting'); loadChat(true); loadList(); }
    let msgsEl = null;
    function msgEl(m) {
      const media = m.mediaUrl ? (m.kind === 'image' ? h('img', { src: m.mediaUrl, alt: 'صورة', loading: 'lazy', style: { cursor: 'zoom-in' }, onclick: () => window.open(m.mediaUrl, '_blank', 'noopener') })
        : m.kind === 'video' ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => playVideo(m.mediaUrl, 'فيديو من الدعم') }, ic('play', 16), 'تشغيل الفيديو')
          : m.kind === 'audio' ? h('audio', { src: m.mediaUrl, controls: true, preload: 'none' })
            : h('a', { href: m.mediaUrl, target: '_blank', rel: 'noopener', class: 'row' }, ic('file', 16), m.body || 'ملف')) : null;
      if (m.kind === 'join') return h('div', { class: 'small muted', style: { textAlign: 'center', margin: '6px auto', padding: '4px 12px', borderRadius: '999px', background: 'var(--accent-soft)', color: 'var(--accent)', width: 'fit-content' } }, m.body);
      if (m.kind === 'madar') return h('div', { class: 'msg me', style: { opacity: 0.85 } }, h('div', { class: 'small', style: { fontWeight: 600, marginBottom: '2px', display: 'flex', gap: '4px', alignItems: 'center' } }, ic('sparkle', 13), 'مدار (جواب من الدليل)'), m.body, h('div', { class: 'meta' }, h('span', { class: 'num' }, clock(m.createdAt))));
      if (m.kind === 'auto') return h('div', { class: 'msg me', style: { opacity: 0.75 } }, h('div', { class: 'small', style: { fontWeight: 600, marginBottom: '2px' } }, 'رد تلقائي'), m.body, h('div', { class: 'meta' }, h('span', { class: 'num' }, clock(m.createdAt))));
      return h('div', { class: 'msg' + (m.fromStaff ? ' me' : '') }, media, m.kind === 'text' || (m.body && m.kind !== 'file') ? m.body : null,
        h('div', { class: 'meta' }, m.fromStaff ? (m.staffName || '') : null, h('span', { class: 'num' }, clock(m.createdAt))));
    }
    async function loadChat(full) {
      if (!current) return;
      try {
        const r = await api(`/support/${encodeURIComponent(current)}${full ? '' : '?after=' + lastAt}`);
        const th = r.thread;
        if (full) {
          msgsEl = h('div', { class: 'msgs', 'aria-live': 'polite' });
          const ta = h('textarea', { class: 'input', placeholder: 'اكتب ردك...', rows: '1', 'aria-label': 'الرد' });
          const sendBtn = h('button', { class: 'btn', type: 'button', 'aria-label': 'إرسال' }, ic('send', 18));
          const attach = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'إرفاق ملف', title: 'إرفاق صورة أو ملف' }, ic('clip'));
          const send = async () => {
            const body = ta.value.trim(); if (!body) return;
            sendBtn.disabled = true;
            try { const m = await api(`/support/${current}/messages`, { method: 'POST', body: { body } }); ta.value = ''; ta.style.height = ''; msgsEl.append(msgEl(m)); lastAt = Math.max(lastAt, m.createdAt); msgsEl.scrollTop = msgsEl.scrollHeight; loadList(); } catch (e) { fail(e); } finally { sendBtn.disabled = false; ta.focus(); }
          };
          sendBtn.onclick = send;
          const suggestBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'اقتراح رد من مدار', title: 'اقتراح رد من مدار' }, ic('sparkle'));
          suggestBtn.onclick = async () => {
            suggestBtn.disabled = true; suggestBtn.style.opacity = '.5';
            try { const r = await api(`/support/${current}/madar/suggest`, { method: 'POST' }); ta.value = r.text; ta.dispatchEvent(new Event('input')); ta.focus(); toast('راجع الرد وعدّله إذا تحتاج، بعدها إرسال'); } catch (e) { fail(e); } finally { suggestBtn.disabled = false; suggestBtn.style.opacity = ''; }
          };
          const sumBox = h('div');
          const showSum = (text) => sumBox.replaceChildren(h('div', { style: { margin: '10px 12px 0', padding: '10px 12px', borderRadius: '12px', background: 'var(--accent-soft)', whiteSpace: 'pre-wrap', fontSize: '14px' } }, h('div', { class: 'small', style: { fontWeight: 700, color: 'var(--accent)', marginBottom: '4px', display: 'flex', gap: '4px', alignItems: 'center' } }, ic('sparkle', 13), 'ملخص مدار'), text));
          if (th.summary && th.summaryAt >= th.lastMessageAt) showSum(th.summary);
          const sumBtn = h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => {
            sumBtn.disabled = true;
            try { const r = await api(`/support/${current}/madar/summary`, { method: 'POST' }); showSum(r.summary); } catch (e) { fail(e); } finally { sumBtn.disabled = false; }
          } }, ic('sparkle', 14), 'تلخيص المشكلة');
          ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
          ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; });
          attach.onclick = async () => {
            const f = await pickFile('image/*,video/mp4,video/quicktime,application/pdf,audio/*');
            if (!f) return;
            if (f.size > 25 * 1024 * 1024) return toast('الملف أكبر من 25 ميغا', true);
            try {
              toast('دا يترفع...');
              const up = await api(`/support/${current}/media`, { method: 'POST', file: f });
              const m = await api(`/support/${current}/messages`, { method: 'POST', body: { mediaKey: up.key, name: f.name } });
              msgsEl.append(msgEl(m)); lastAt = Math.max(lastAt, m.createdAt); msgsEl.scrollTop = msgsEl.scrollHeight;
            } catch (e) { fail(e); }
          };
          const stBtn = h('button', { class: 'btn ' + (th.status === 'open' ? 'ghost' : 'ok') + ' sm', type: 'button', onclick: async () => {
            try { await api(`/support/${current}/status`, { method: 'POST', body: { status: th.status === 'open' ? 'closed' : 'open' } }); toast(th.status === 'open' ? 'تسكّرت المحادثة' : 'انفتحت المحادثة'); loadChat(true); loadList(); } catch (e) { fail(e); }
          } }, th.status === 'open' ? 'تسكير المحادثة' : 'إعادة فتح');
          chat.replaceChildren(
            h('div', { class: 'hd' }, h('button', { class: 'icon-btn menu-btn', type: 'button', 'aria-label': 'رجوع', onclick: () => { wrap.classList.remove('chatting'); current = null; history.replaceState(null, '', '#support'); } }, ic('back')),
              avatar(th, 'sm'), h('div', { class: 'grow' }, h('div', { class: 't' }, th.name, th.visitor ? h('span', { class: 'tag info' }, 'زائر') : null), h('div', { class: 's small muted' }, [th.categoryLabel, country(th.country), th.device].filter(Boolean).join(' · '))), sumBtn, stBtn),
            sumBox,
            msgsEl,
            th.status === 'open' ? h('div', { class: 'composer' }, attach, suggestBtn, ta, sendBtn) : h('div', { class: 'composer', style: { justifyContent: 'center', color: 'var(--muted)' } }, 'المحادثة مسكّرة. أي رد منك يرجع يفتحها.'));
          if (r.profile) {
            const u = r.profile;
            wrap.classList.remove('noprof');
            prof.replaceChildren(h('div', { style: { textAlign: 'center' } }, h('div', { style: { display: 'grid', placeItems: 'center', marginBottom: '8px' } }, avatar(u, 'lg')), h('div', { style: { fontWeight: 700, fontSize: '17px', display: 'flex', justifyContent: 'center', gap: '6px', alignItems: 'center' } }, u.name, u.badges[0] ? badgeIcon(u.badges[0]) : null), h('div', { style: { margin: '6px 0 14px' } }, subTag(u.sub))),
              h('dl', { class: 'kv' }, h('dt', null, 'انضم'), h('dd', null, date(u.createdAt)), h('dt', null, 'البلد'), h('dd', null, country(u.country)), h('dt', null, 'الجهاز'), h('dd', null, PLAT[u.platform] || '—'), u.instagram ? [h('dt', null, 'انستغرام'), h('dd', { class: 'ltr' }, '@' + u.instagram)] : null, u.phone ? [h('dt', null, 'الهاتف'), h('dd', { class: 'ltr' }, u.phone)] : null),
              can('users') ? h('button', { class: 'btn ghost', type: 'button', style: { width: '100%', marginTop: '16px' }, onclick: () => openUser(u.id) }, 'فتح الملف الكامل') : null);
          } else {
            wrap.classList.add('noprof');
            prof.replaceChildren();
          }
          if (!th.visitor && th.status === 'open') ta.focus();
        }
        for (const m of r.messages) { msgsEl.append(msgEl(m)); lastAt = Math.max(lastAt, m.createdAt); }
        if (r.messages.length) msgsEl.scrollTop = msgsEl.scrollHeight;
        if (full && !r.messages.length) msgsEl.append(h('div', { class: 'empty small' }, 'ماكو رسائل بعد'));
      } catch (e) { chat.replaceChildren(h('div', { class: 'empty', style: { margin: 'auto' } }, e.message)); }
    }
    loadList();
    if (current) loadChat(true);
    every(4000, () => { loadList(); if (current) loadChat(false); });
  }

  // ---------- التوثيق والشارات ----------
  function viewBadges(main) {
    let tab = 'pending';
    const chips = h('div', { class: 'chips' });
    const box = h('div', { class: 'grid' });
    main.append(h('div', { class: 'row', style: { marginBottom: '14px' } }, chips), box);
    const paint = () => chips.replaceChildren(...[['pending', 'طلبات جديدة'], ['granted', 'الشارات الممنوحة'], ['approved', 'المقبولة'], ['rejected', 'المرفوضة'], ['types', 'أنواع الشارات']].map(([k, l]) => h('button', { class: 'chip' + (tab === k ? ' on' : ''), type: 'button', onclick: () => { tab = k; paint(); load(); } }, l)));
    paint();
    async function load() {
      box.replaceChildren(h('div', { class: 'card empty' }, '...'));
      try {
        if (tab === 'types') {
          return box.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'list' }, (S.meta.badges || []).map((b) => h('div', { class: 'li' }, badgeIcon(b, 28), h('div', { class: 'grow' }, h('div', { class: 't' }, b.label, h('span', { class: 'muted small ltr' }, b.en)), h('div', { class: 's', style: { whiteSpace: 'normal' } }, b.desc)),
            h('span', { class: 'tag ' + (b.ownerOnly ? 'accent' : b.manual ? '' : 'info') }, b.ownerOnly ? 'المالك يمنحها بس' : b.manual ? 'تنمنح يدوياً' : 'تنطلب من التطبيق'))))),
          h('p', { class: 'small muted' }, 'تمنح أي شارة يدوياً من ملف المستخدم (قسم المستخدمين). المرفوض ما يقدر يعيد الطلب لمدة 30 يوم، وكل شارة إلها مدة صلاحية ويوصل إشعار لصاحبها لما تخلص.'));
        }
        if (tab === 'granted') {
          const r = await api('/badges');
          if (!r.items.length) return box.replaceChildren(h('div', { class: 'card empty' }, 'ماكو شارات ممنوحة بعد'));
          return box.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'list' }, r.items.map((b) => badgeRow(b, load, h('button', { type: 'button', class: 'link', onclick: () => openUser(b.userId, load) }, b.name, ' · '))))));
        }
        const r = await api('/badge-requests?status=' + (tab === 'pending' ? 'pending' : tab));
        if (!r.items.length) return box.replaceChildren(h('div', { class: 'card empty' }, tab === 'pending' ? 'ماكو طلبات جديدة 👌' : 'ماكو طلبات'));
        box.replaceChildren(...r.items.map((q) => {
          const days = h('select', { class: 'input', style: { width: 'auto' } }, [['365', 'سنة'], ['180', '6 أشهر'], ['90', '3 أشهر'], ['0', 'بدون انتهاء']].map(([v, l]) => h('option', { value: v }, l)));
          const ck = q.checks || {};
          const okTag = (ok, l) => h('span', { class: 'tag ' + (ok ? 'ok' : 'warn') }, ok ? '✓ ' : '! ', l);
          return h('div', { class: 'card' },
            h('div', { class: 'row', style: { gap: '12px' } }, avatar(q), h('div', { class: 'grow' }, h('div', { style: { fontWeight: 700 } }, h('button', { type: 'button', class: 'link', onclick: () => openUser(q.userId) }, q.name)), h('div', { class: 'small muted' }, `طلب ${date(q.createdAt, true)}`)),
              h('span', { class: 'tag accent', style: { gap: '6px' } }, badgeIcon({ type: q.type }, 15), q.label)),
            h('div', { class: 'sep' }),
            h('dl', { class: 'kv' }, h('dt', null, 'رقم الهاتف'), h('dd', { class: 'ltr' }, q.phone || '—'), h('dt', null, 'البريد الإلكتروني'), h('dd', { class: 'ltr' }, q.email || '—'), q.note ? [h('dt', null, 'ملاحظته'), h('dd', null, q.note)] : null),
            h('div', { class: 'row', style: { marginTop: '12px' } }, okTag(ck.accountDays >= 30, `عمر الحساب ${ck.accountDays || 0} يوم`), okTag(ck.activeSub, ck.activeSub ? 'اشتراك فعّال' : 'بدون اشتراك فعّال'), okTag(ck.messages >= 10, `${ck.messages || 0} رسالة`), okTag(ck.checkins >= 2, `${ck.checkins || 0} تسجيل وزن`)),
            q.status === 'pending' ? h('div', { class: 'row end', style: { marginTop: '14px' } },
              h('button', { class: 'btn soft-danger', type: 'button', onclick: async () => {
                const reason = await confirmBox({ title: 'رفض الطلب', text: 'ما يقدر يعيد الطلب قبل 30 يوم.', ok: 'رفض', danger: true, input: 'area', inputLabel: 'السبب (اختياري، يبين له)' });
                if (reason === false) return;
                try { await api('/badge-requests/' + q.id, { method: 'POST', body: { decision: 'reject', reason } }); toast('انرفض الطلب'); load(); refreshCounts(); } catch (e) { fail(e); }
              } }, 'رفض'),
              h('span', { class: 'small muted' }, 'المدة'), days,
              h('button', { class: 'btn ok', type: 'button', onclick: async () => {
                try { await api('/badge-requests/' + q.id, { method: 'POST', body: { decision: 'approve', days: Number(days.value) } }); toast('انقبل الطلب وانمنحت الشارة'); load(); refreshCounts(); } catch (e) { fail(e); }
              } }, ic('check', 18), 'قبول'))
              : h('div', { class: 'row', style: { marginTop: '12px' } }, h('span', { class: 'tag ' + (q.status === 'approved' ? 'ok' : 'bad') }, q.status === 'approved' ? 'مقبول' : 'مرفوض'), h('span', { class: 'small muted' }, `${q.decidedBy ? 'بواسطة ' + q.decidedBy + ' · ' : ''}${date(q.decidedAt, true)}${q.reason ? ' · ' + q.reason : ''}`)));
        }));
      } catch (e) { box.replaceChildren(h('div', { class: 'card empty' }, e.message)); }
    }
    load();
  }


  // ---------- المنتدى وومضات ----------
  const REASON_TAG = { 'إساءة أو تنمّر': 'bad', 'محتوى غير لائق': 'bad', 'إزعاج أو سبام': 'warn', 'معلومات كاذبة': 'warn', 'انتحال شخصية': 'warn', 'غير ذلك': '' };
  const TYPE_LABEL = { post: 'منشور', comment: 'تعليق', story: 'قصة', reel: 'ومضة', user: 'حساب', dm: 'رسالة خاصة' };
  function mediaThumbs(list) {
    return h('div', { class: 'row', style: { marginTop: '8px' } }, (list || []).map((m) => m.type === 'video'
      ? h('button', { class: 'thumb', type: 'button', style: { cursor: 'pointer', border: 0, width: '84px', height: '84px' }, 'aria-label': 'تشغيل', onclick: () => playVideo(m.url, 'فيديو') }, ic('play', 22))
      : h('a', { class: 'thumb', href: m.url, target: '_blank', rel: 'noopener', style: { width: '84px', height: '84px' } }, h('img', { src: m.url, alt: '', loading: 'lazy' }))));
  }
  const who = (a) => (a ? [a.name, ' ', h('span', { class: 'ltr muted small' }, '@' + a.username)] : 'محذوف');
  function viewForum(main) {
    const tabs = [['reports', 'البلاغات'], ['content', 'المحتوى'], ['accounts', 'الحسابات'], ['founder', 'النشر كمؤسس'], ['settings', 'الإعدادات']].filter((t) => t[0] !== 'founder' || S.staff.kind === 'owner');
    let tab = S.param && tabs.some((t) => t[0] === S.param) ? S.param : 'reports';
    const chips = h('div', { class: 'chips' });
    const box = h('div', { class: 'grid' });
    main.append(h('p', { class: 'muted', style: { marginTop: 0 } }, 'المنتدى والقصص وومضات مخفية لحد ما تظهرها من «إظهار وإخفاء الميزات». تقدر تجهّزها وتنشر بيها من هسه.'), h('div', { class: 'row', style: { marginBottom: '14px' } }, chips), box);
    const paint = () => chips.replaceChildren(...tabs.map(([k, l]) => h('button', { class: 'chip' + (tab === k ? ' on' : ''), type: 'button', onclick: () => { tab = k; history.replaceState(null, '', '#forum/' + k); paint(); load(); } }, l)));
    paint();
    async function load() {
      box.replaceChildren(h('div', { class: 'card empty' }, '...'));
      try { await ({ reports, content, accounts, founder, settings })[tab](); } catch (e) { box.replaceChildren(h('div', { class: 'card empty' }, e.message)); }
    }
    let rst = 'open';
    async function reports() {
      const r = await api('/forum/reports?status=' + rst);
      const sub = h('div', { class: 'chips' }, [['open', 'مفتوحة'], ['done', 'تمت معالجتها'], ['all', 'الكل']].map(([k, l]) => h('button', { class: 'chip' + (rst === k ? ' on' : ''), type: 'button', onclick: () => { rst = k; load(); } }, l)));
      if (!r.items.length) return box.replaceChildren(sub, h('div', { class: 'card empty' }, rst === 'open' ? 'ماكو بلاغات 👌' : 'ماكو'));
      box.replaceChildren(sub, ...r.items.map((x) => {
        const days = h('select', { class: 'input', style: { width: 'auto' } }, [['3', '3 أيام'], ['7', 'أسبوع'], ['30', 'شهر'], ['0', 'للأبد']].map(([v, l]) => h('option', { value: v }, l)));
        const act = async (action) => {
          if (action !== 'dismiss' && !(await confirmBox({ title: 'حذف المحتوى؟', text: action === 'delete_ban' ? 'ينحذف المحتوى وينمنع صاحبه من النشر.' : 'ينحذف المحتوى نهائياً.', ok: 'حذف', danger: true }))) return;
          try { await api('/forum/reports/' + x.id, { method: 'POST', body: { action, days: Number(days.value), reason: x.reason } }); toast('تمت المعالجة'); load(); refreshCounts(); } catch (e) { fail(e); }
        };
        return h('div', { class: 'card' },
          h('div', { class: 'row' }, h('span', { class: 'tag accent' }, TYPE_LABEL[x.type] || x.type), h('span', { class: 'tag ' + (REASON_TAG[x.reason] || '') }, x.reason), h('span', { class: 'sp' }), h('span', { class: 'small muted' }, date(x.at, true))),
          h('div', { class: 'small', style: { marginTop: '8px' } }, 'صاحب المحتوى: ', h('b', null, who(x.author)), ' · المبلّغ: ', who(x.reporter)),
          x.note ? h('p', { class: 'small muted' }, 'ملاحظة المبلّغ: ' + x.note) : null,
          x.content ? h('div', { class: 'card', style: { background: 'var(--panel2)', boxShadow: 'none', marginTop: '10px' } }, x.content.deleted ? h('span', { class: 'tag bad' }, 'محذوف') : null, h('div', { style: { whiteSpace: 'pre-wrap' } }, x.content.text || ''), mediaThumbs(x.content.media)) : h('p', { class: 'muted' }, 'المحتوى محذوف'),
          x.status === 'open' ? h('div', { class: 'row end', style: { marginTop: '12px' } },
            h('button', { class: 'btn ghost', type: 'button', onclick: () => act('dismiss') }, 'تجاهل'),
            h('button', { class: 'btn soft-danger', type: 'button', onclick: () => act('delete') }, 'حذف المحتوى'),
            h('span', { class: 'small muted' }, 'ومنع النشر'), days,
            h('button', { class: 'btn danger', type: 'button', onclick: () => act('delete_ban') }, 'حذف ومنع')) : h('div', { class: 'small muted', style: { marginTop: '8px' } }, 'تمت المعالجة ' + date(x.handledAt, true)));
      }));
    }
    let ctype = 'posts', cq = '';
    async function content() {
      const r = await api(`/forum/content?type=${ctype}&q=${encodeURIComponent(cq)}`);
      const search = h('input', { class: 'input', type: 'search', placeholder: 'بحث بالنص', value: cq, onchange: (e) => { cq = e.target.value.trim(); load(); } });
      const sub = h('div', { class: 'row' }, h('div', { class: 'chips' }, [['posts', 'المنشورات'], ['reels', 'ومضات'], ['stories', 'القصص'], ['comments', 'التعليقات']].map(([k, l]) => h('button', { class: 'chip' + (ctype === k ? ' on' : ''), type: 'button', onclick: () => { ctype = k; load(); } }, l))), h('div', { style: { flex: '1 1 220px' } }, search));
      if (!r.items.length) return box.replaceChildren(sub, h('div', { class: 'card empty' }, 'ماكو محتوى'));
      box.replaceChildren(sub, h('div', { class: 'card' }, h('div', { class: 'list' }, r.items.map((x) => h('div', { class: 'li', style: { alignItems: 'flex-start' } },
        h('div', { class: 'grow' },
          h('div', { class: 't' }, x.alias ? [x.alias, h('span', { class: 'tag' }, 'هوية مخفية')] : who(x.author)),
          h('div', { class: 'small', style: { whiteSpace: 'pre-wrap', margin: '4px 0' } }, x.text || ''),
          mediaThumbs(x.media),
          h('div', { class: 'small muted', style: { marginTop: '6px' } }, [date(x.at, true), x.likes ? `❤ ${x.likes}` : null, x.comments ? `💬 ${x.comments}` : null, x.views ? `👁 ${x.views}` : null, x.deleteAt ? 'ينحذف تلقائياً ' + date(x.deleteAt) : null].filter(Boolean).join(' · '))),
        h('button', { class: 'icon-btn', type: 'button', style: { color: 'var(--bad)' }, 'aria-label': 'حذف', onclick: async () => {
          if (!(await confirmBox({ title: 'حذف نهائي؟', ok: 'حذف', danger: true }))) return;
          try { await api('/forum/content/delete', { method: 'POST', body: { type: x.type, id: x.id } }); toast('انحذف'); load(); } catch (e) { fail(e); }
        } }, ic('trash', 18)))))));
    }
    let aq = '';
    async function accounts() {
      const r = await api('/forum/users?q=' + encodeURIComponent(aq));
      const search = h('input', { class: 'input', type: 'search', placeholder: 'ابحث باسم المستخدم', value: aq, onchange: (e) => { aq = e.target.value.trim(); load(); } });
      const SC = { all: 'الكل', posts: 'المنشورات', comments: 'التعليقات', stories: 'القصص', reels: 'ومضات' };
      box.replaceChildren(search, h('div', { class: 'card' }, r.items.length ? h('div', { class: 'list' }, r.items.map((u) => h('div', { class: 'li click', onclick: () => editForumUser(u, load) },
        avatar(u, 'sm'),
        h('div', { class: 'grow' }, h('div', { class: 't' }, u.name, h('span', { class: 'ltr muted small' }, '@' + u.username), u.kind === 'coach' ? h('span', { class: 'tag accent' }, 'الكابتن') : u.kind === 'founder' ? h('span', { class: 'tag accent' }, 'المؤسس') : null),
          h('div', { class: 's' }, `${u.posts} منشور · ${u.reels} ومضة · انضم ${date(u.createdAt)}${u.reported ? ` · ${u.reported} بلاغ` : ''}`)),
        u.postBan ? h('span', { class: 'tag bad' }, 'ممنوع من النشر') : null,
        u.priority ? h('span', { class: 'tag ok' }, 'أولوية: ' + SC[u.priority.scope]) : null,
        u.featured ? h('span', { class: 'tag accent' }, 'مميز') : null))) : h('div', { class: 'empty' }, 'ماكو حسابات منتدى بعد')));
    }
    function editForumUser(u, done) {
      const st = { postBanDays: u.postBan ? undefined : undefined, priorityScope: u.priority ? u.priority.scope : 'all', featured: u.featured };
      const ban = h('select', { class: 'input' }, [['', 'بدون تغيير'], ['0', 'السماح بالنشر'], ['1', 'منع يوم'], ['7', 'منع أسبوع'], ['30', 'منع شهر'], ['-1', 'منع للأبد']].map(([v, l]) => h('option', { value: v }, l)));
      const banReason = h('input', { class: 'input', placeholder: 'سبب المنع (يبين له)' });
      const pr = h('select', { class: 'input' }, [['', 'بدون تغيير'], ['0', 'إلغاء الأولوية'], ['1', 'يوم'], ['7', 'أسبوع'], ['30', 'شهر'], ['-1', 'دائماً']].map(([v, l]) => h('option', { value: v }, l)));
      const scope = h('select', { class: 'input' }, Object.entries({ all: 'الكل', posts: 'المنشورات', comments: 'التعليقات', stories: 'القصص', reels: 'ومضات' }).map(([v, l]) => h('option', { value: v, selected: st.priorityScope === v ? true : null }, l)));
      const pw = h('input', { class: 'input ltr', type: 'text', autocomplete: 'off', placeholder: '8 أحرف على الأقل' });
      const uname = h('input', { class: 'input ltr', type: 'text', autocomplete: 'off', value: u.username, placeholder: 'username' });
      const body = h('div', { class: 'db' },
        h('div', { class: 'card' }, h('div', { class: 'row' }, avatar(u, 'lg'), h('div', null, h('div', { style: { fontWeight: 700, fontSize: '18px' } }, u.name), h('div', { class: 'ltr muted' }, '@' + u.username), u.email ? h('div', { class: 'ltr small muted' }, u.email) : null)),
          u.userId && can('users') ? h('button', { class: 'btn ghost sm', type: 'button', style: { marginTop: '12px' }, onclick: () => openUser(u.userId) }, 'ملف التطبيق (للحظر من المنتدى أو التطبيق)') : null),
        h('div', { class: 'card grid' }, h('h3', null, 'منع النشر'), u.postBan ? h('p', { class: 'small', style: { color: 'var(--bad)', margin: 0 } }, `ممنوع لحد ${date(u.postBan.until, true)}${u.postBan.reason ? ' · ' + u.postBan.reason : ''}`) : null, ban, banReason),
        h('div', { class: 'card grid' }, h('h3', null, 'الأولوية بالنشر'), h('p', { class: 'hint' }, 'منشوراته وتعليقاته وقصصه تطلع للكل أول.'), u.priority ? h('p', { class: 'small', style: { margin: 0, color: 'var(--ok)' } }, u.priority.until ? 'لحد ' + date(u.priority.until, true) : 'دائماً') : null, h('div', { class: 'grid g2' }, field('المدة', pr), field('على', scope)),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: u.featured, onchange: (e) => { st.featured = e.target.checked; } }), 'حساب مميز (قصصه تبين للكل وملفه بتصميم خاص)')),
        u.kind === 'user' ? h('div', { class: 'card grid' }, h('h3', null, 'اسم المستخدم'), h('p', { class: 'hint' }, 'إذا غيّرته، يطلع له تنبيه أول ما يفتح المجتمع: «قام المشرف بتغيير اسم المستخدم الخاص بك».'), uname) : null,
        u.kind === 'founder' ? null : h('div', { class: 'card grid' }, h('h3', null, 'كلمة سر جديدة'), h('p', { class: 'hint' }, 'لما يطلب استرجاع حسابه من الدعم، اكتب كلمة سر جديدة ودزها له. راح ينطلع من كل الأجهزة.'), pw),
        h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
          const payload = { featured: st.featured };
          if (ban.value !== '') { payload.postBanDays = Number(ban.value); payload.postBanReason = banReason.value; }
          if (pr.value !== '') { payload.priorityDays = Number(pr.value); payload.priorityScope = scope.value; }
          if (pw.value) payload.password = pw.value;
          if (u.kind === 'user' && uname.value.trim().toLowerCase().replace(/^@/, '') !== u.username) payload.username = uname.value.trim();
          try { await api('/forum/users/' + u.id, { method: 'PATCH', body: payload }); toast('انحفظ'); d.close(); done(); } catch (e) { fail(e); }
        } }, 'حفظ')),
        u.kind === 'user' ? h('div', { class: 'card grid' }, h('h3', { style: { color: 'var(--bad)' } }, 'حذف حساب المجتمع نهائياً'),
          h('p', { class: 'hint' }, 'ينحذف اليوزر والإيميل وكل منشوراته وقصصه وومضاته وتعليقاته ورسائله الخاصة وملفاتها، بدون استرجاع. حسابه بالتطبيق وملفاته عند المدرب ما تنمس.'),
          h('div', { class: 'row end' }, h('button', { class: 'btn danger', type: 'button', onclick: async () => {
            if (!(await confirmBox({ title: 'حذف حساب المجتمع نهائياً', text: `كل محتوى @${u.username} بالمجتمع ينحذف وما ينسترجع.`, ok: 'حذف نهائياً', danger: true, typeWord: u.username }))) return;
            try { await api('/forum/users/' + u.id, { method: 'DELETE' }); toast('انحذف'); d.close(); done(); } catch (e) { fail(e); }
          } }, 'حذف نهائياً'))) : null);
      const d = drawer('حساب منتدى', body);
    }
    async function founder() {
      const st = { body: '', media: [], hidden: false, alias: '', commentsLocked: false };
      const ta = h('textarea', { class: 'input', rows: '5', placeholder: 'اكتب منشورك...', oninput: (e) => { st.body = e.target.value; } });
      const thumbs = h('div', { class: 'row' });
      const paintThumbs = () => thumbs.replaceChildren(...st.media.map((m, i) => h('div', { class: 'thumb', style: { width: '72px', height: '72px', position: 'relative' } }, m.type === 'video' ? ic('play') : h('img', { src: m.preview, alt: '' }), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'شيل', style: { position: 'absolute', top: '2px', left: '2px', width: '24px', height: '24px' }, onclick: () => { st.media.splice(i, 1); paintThumbs(); } }, ic('x', 14)))));
      const alias = h('input', { class: 'input', placeholder: 'الاسم اللي يطلع (مثلاً: إدارة عراق فيت)', disabled: true, oninput: (e) => { st.alias = e.target.value; } });
      const hid = h('input', { type: 'checkbox', onchange: (e) => { st.hidden = e.target.checked; alias.disabled = !e.target.checked; } });
      const storyText = h('input', { class: 'input', placeholder: 'كتابة على القصة (اختياري)' });
      box.replaceChildren(h('div', { class: 'grid g2' },
        h('div', { class: 'card grid' }, h('h3', null, ic('forum'), 'منشور جديد'), ta, thumbs,
          h('div', { class: 'row' }, h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => {
            const f = await pickFile('image/png,image/jpeg,image/webp,video/mp4'); if (!f) return;
            try { toast('دا يترفع...'); const r = await api('/forum/founder/upload/post', { method: 'POST', file: f }); st.media.push({ key: r.key, type: r.type, preview: URL.createObjectURL(f) }); paintThumbs(); } catch (e) { fail(e); }
          } }, ic('image', 16), 'إضافة صورة أو فيديو'), h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { st.commentsLocked = e.target.checked; } }), 'قفل التعليقات')),
          h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
            try { await api('/forum/founder/post', { method: 'POST', body: { body: st.body, media: st.media.map((m) => ({ key: m.key, type: m.type })), hidden: st.hidden, alias: st.alias, commentsLocked: st.commentsLocked } }); toast('انتشر المنشور'); founder(); } catch (e) { fail(e); }
          } }, 'نشر'))),
        h('div', { class: 'grid' },
          h('div', { class: 'card grid' }, h('h3', null, ic('crown'), 'هوية النشر'), h('label', { class: 'check' }, hid, 'نشر بهوية مخفية'), alias, h('p', { class: 'hint', style: { margin: 0 } }, 'بدون إخفاء: ينشر باسمك وشارة المؤسس. الهوية المخفية تنطبق على المنشور والقصة.')),
          h('div', { class: 'card grid' }, h('h3', null, 'قصة جديدة (24 ساعة)'), storyText, h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
            const f = await pickFile('image/png,image/jpeg,image/webp,video/mp4'); if (!f) return;
            try { toast('دا يترفع...'); const r = await api('/forum/founder/upload/story', { method: 'POST', file: f }); await api('/forum/founder/story', { method: 'POST', body: { key: r.key, type: r.type, text: storyText.value, hidden: st.hidden, alias: st.alias } }); toast('انتشرت القصة'); storyText.value = ''; } catch (e) { fail(e); }
          } }, ic('image', 16), 'اختيار صورة أو فيديو ونشر')))));
    }
    async function settings() {
      const s = await api('/forum/settings');
      const rules = h('textarea', { class: 'input', rows: '8' }); rules.value = s.rules.join('\n');
      const email = h('input', { class: 'input ltr', value: s.supportEmail, placeholder: 'support@example.com' });
      box.replaceChildren(h('div', { class: 'card grid' },
        field('شروط المنتدى (كل سطر شرط)', rules, 'تطلع للمشترك أول ما يدخل المنتدى، ولازم يوافق عليها'),
        field('بريد الدعم لاسترجاع حسابات المنتدى', email, '«نسيت كلمة السر» يفتح رسالة جاهزة لهذا البريد. إذا تركته فارغ، يفتح الدعم المباشر بدالها.'),
        h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: async () => { try { await api('/forum/settings', { method: 'PUT', body: { rules: rules.value.split('\n'), supportEmail: email.value.trim() } }); toast('انحفظ'); } catch (e) { fail(e); } } }, 'حفظ'))));
    }
    load();
  }

  // ---------- الطعون ----------
  function viewAppeals(main) {
    let st = 'pending';
    const chips = h('div', { class: 'chips' });
    const box = h('div', { class: 'grid' });
    main.append(h('div', { class: 'row', style: { marginBottom: '14px' } }, chips), box);
    const paint = () => chips.replaceChildren(...[['pending', 'بانتظار المراجعة'], ['accepted', 'المقبولة'], ['rejected', 'المرفوضة'], ['all', 'الكل']].map(([k, l]) => h('button', { class: 'chip' + (st === k ? ' on' : ''), type: 'button', onclick: () => { st = k; paint(); load(); } }, l)));
    paint();
    async function load() {
      try {
        const r = await api('/appeals?status=' + st);
        if (!r.items.length) return box.replaceChildren(h('div', { class: 'card empty' }, 'ماكو طعون'));
        box.replaceChildren(...r.items.map((a) => {
          const reply = h('textarea', { class: 'input', placeholder: 'ردّك (يبين له)', rows: '2' });
          return h('div', { class: 'card' },
            h('div', { class: 'row' }, h('b', null, h('button', { type: 'button', class: 'link', onclick: () => openUser(a.userId, load) }, a.name)), h('span', { class: 'sp' }), h('span', { class: 'small muted' }, date(a.createdAt, true))),
            a.ban ? h('p', { class: 'small', style: { color: 'var(--bad)', margin: '6px 0' } }, `محظور ${a.ban.until ? 'لحد ' + date(a.ban.until) : 'للأبد'} · السبب: ${a.ban.reason || '—'}`) : h('p', { class: 'small muted', style: { margin: '6px 0' } }, 'الحظر مرفوع'),
            h('div', { class: 'card', style: { background: 'var(--panel2)', boxShadow: 'none', whiteSpace: 'pre-wrap' } }, a.text),
            a.status === 'pending' ? [h('div', { style: { marginTop: '12px' } }, reply), h('div', { class: 'row end', style: { marginTop: '10px' } },
              h('button', { class: 'btn soft-danger', type: 'button', onclick: async () => { try { await api('/appeals/' + a.id, { method: 'POST', body: { decision: 'reject', reply: reply.value } }); toast('انرفض الطعن'); load(); refreshCounts(); } catch (e) { fail(e); } } }, 'رفض الطعن'),
              h('button', { class: 'btn ok', type: 'button', onclick: async () => { try { await api('/appeals/' + a.id, { method: 'POST', body: { decision: 'accept', reply: reply.value } }); toast('انقبل الطعن وانرفع الحظر'); load(); refreshCounts(); } catch (e) { fail(e); } } }, 'قبول ورفع الحظر'))]
              : h('div', { class: 'row', style: { marginTop: '10px' } }, h('span', { class: 'tag ' + (a.status === 'accepted' ? 'ok' : 'bad') }, a.status === 'accepted' ? 'مقبول' : 'مرفوض'), a.reply ? h('span', { class: 'small muted' }, a.reply) : null));
        }));
      } catch (e) { box.replaceChildren(h('div', { class: 'card empty' }, e.message)); }
    }
    load();
  }

  // ---------- الميزات ----------
  async function viewFeatures(main) {
    const box = h('div', { class: 'card' }, h('div', { class: 'empty' }, '...'));
    main.append(h('p', { class: 'muted', style: { marginTop: 0 } }, 'أي ميزة تخفيها تختفي من التطبيق فوراً، إلا عن حسابات الوصول المبكر اللي تختارها للتجربة. ميزات المشتركين ما تنخفي عن الكابتن، والمنتدى والقصص والفيديوهات السريعة تنخفي عن الكل لحد ما تظهرها.'), box);
    let items;
    try { items = (await api('/features')).items; } catch (e) { return box.replaceChildren(h('div', { class: 'empty' }, e.message)); }
    const state = {};
    const rows = Object.entries(items).map(([k, f]) => {
      state[k] = { hidden: f.hidden, reason: f.reason, days: 0 };
      const reason = h('input', { class: 'input', placeholder: 'السبب (اختياري)', value: f.reason || '', oninput: (e) => { state[k].reason = e.target.value; } });
      const days = h('select', { class: 'input', style: { width: '150px' }, onchange: (e) => { state[k].days = Number(e.target.value); } }, [['0', 'لحد ما أرجعها'], ['1', 'يوم'], ['7', 'أسبوع'], ['30', 'شهر'], ['60', 'شهرين']].map(([v, l]) => h('option', { value: v }, l)));
      const early = h('div', { style: { width: '100%' } });
      const paintEarly = (eu) => {
        const pick = h('input', { class: 'input', placeholder: 'ابحث باسم المشترك حتى تضيفه', style: { flex: '1 1 220px' } });
        const res = h('div', { class: 'list' });
        let tm;
        pick.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => {
          const q = pick.value.trim(); if (q.length < 2) return res.replaceChildren();
          try { const r = await api('/users?filter=all&q=' + encodeURIComponent(q)); res.replaceChildren(...r.items.slice(0, 5).map((x) => h('div', { class: 'li click', onclick: async () => { try { const rr = await api(`/features/${k}/early`, { method: 'POST', body: { userId: x.id } }); toast('انضاف للوصول المبكر'); paintEarly(rr.items[k].earlyUsers); } catch (e) { fail(e); } } }, avatar(x, 'sm'), h('div', { class: 'grow' }, x.name), h('span', { class: 'small muted' }, 'إضافة')))); } catch {}
        }, 250); };
        early.replaceChildren(h('div', { class: 'small', style: { fontWeight: 600, margin: '10px 0 6px' } }, 'وصول مبكر: حسابات تشوفها وهي مخفية عن الكل'),
          eu.length ? h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '6px', marginBottom: '8px' } }, eu.map((x) => h('span', { class: 'tag accent' }, x.name, h('button', { type: 'button', 'aria-label': 'شيل ' + x.name, style: { marginInlineStart: '6px', background: 'none', border: 0, color: 'inherit', cursor: 'pointer' }, onclick: async () => { try { const rr = await api(`/features/${k}/early/${x.id}`, { method: 'DELETE' }); paintEarly(rr.items[k].earlyUsers); } catch (e) { fail(e); } } }, '×')))) : null,
          h('div', { class: 'row' }, pick), res);
      };
      paintEarly(f.earlyUsers || []);
      const extra = h('div', { class: 'row', style: { marginTop: '10px', width: '100%', flexWrap: 'wrap' }, hidden: !f.hidden }, h('div', { style: { flex: '1 1 200px' } }, reason), days, early);
      const label = h('span', { class: 'tag ' + (f.hidden ? 'bad' : 'ok') }, f.hidden ? 'مخفية' : 'ظاهرة');
      return h('div', { class: 'li', style: { flexWrap: 'wrap' } },
        h('div', { class: 'grow' }, h('div', { class: 't' }, f.label), h('div', { class: 's' }, (f.scope === 'all' ? 'للكل' : 'للمشتركين') + (f.hidden && f.until ? ` · لحد ${date(f.until, true)}` : ''))),
        label, sw(!f.hidden, (on) => { state[k].hidden = !on; extra.hidden = on; label.textContent = on ? 'ظاهرة' : 'مخفية'; label.className = 'tag ' + (on ? 'ok' : 'bad'); }, f.label), extra);
    });
    box.replaceChildren(h('div', { class: 'list' }, rows), h('div', { class: 'row end', style: { marginTop: '16px' } }, h('button', { class: 'btn', type: 'button', onclick: async () => {
      try { await api('/features', { method: 'PUT', body: state }); toast('انحفظت الميزات'); render(); } catch (e) { fail(e); }
    } }, 'حفظ')));
  }

  // ---------- شاشة التحديث ----------
  async function viewUpdate(main) {
    let u;
    try { u = await api('/update'); } catch (e) { return main.append(h('div', { class: 'card empty' }, e.message)); }
    const st = { ...u };
    const inp = (k, attrs) => h('input', { class: 'input', value: st[k] || '', oninput: (e) => { st[k] = e.target.value; paint(); }, ...attrs });
    const notes = h('textarea', { class: 'input', rows: '6', placeholder: '• ميزة جديدة...\n• تحسينات بالسرعة', oninput: (e) => { st.notes = e.target.value; paint(); } });
    notes.value = st.notes || '';
    const aud = (k) => h('select', { class: 'input', onchange: (e) => { st[k] = e.target.value; paint(); } }, [['none', 'لا أحد'], ['all', 'الكل'], ['members', 'المشتركين بس'], ['coach', 'الكابتن بس']].map(([v, l]) => h('option', { value: v, selected: st[k] === v ? true : null }, l)));
    const img = h('div', { class: 'row' });
    const preview = h('div');
    function paintImg() {
      img.replaceChildren(h('div', { class: 'thumb', style: { width: '64px', height: '64px', borderRadius: '16px' } }, st.imageUrl ? h('img', { src: st.imageUrl, alt: '' }) : h('img', { src: 'icon.png', alt: '' })),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => {
          const f = await pickFile('image/png,image/jpeg,image/webp'); if (!f) return;
          try { const r = await api('/update/image', { method: 'POST', file: f }); st.imageKey = r.key; st.imageUrl = r.url; paintImg(); paint(); } catch (e) { fail(e); }
        } }, ic('image', 16), 'رفع شعار أو صورة'),
        st.imageKey ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { st.imageKey = null; st.imageUrl = null; paintImg(); paint(); } }, 'استخدام الشعار الحالي') : null);
    }
    function paint() {
      preview.replaceChildren(h('div', { class: 'phone' }, h('div', { class: 'upd' },
        h('img', { src: st.imageUrl || 'icon.png', alt: '' }), st.version ? h('span', { class: 'v ltr' }, 'v' + st.version) : null,
        h('h5', null, st.title || 'تحديث جديد'), h('div', { class: 'notes' }, st.notes || 'اكتب شنو الجديد...'),
        h('div', { class: 'go' }, 'تحديث الآن'), st.forceFor === 'none' ? h('div', { class: 'later' }, 'لاحقاً') : h('div', { class: 'later' }, 'التحديث إجباري'))));
    }
    paintImg(); paint();
    const active = (st.showTo !== 'none' || st.forceFor !== 'none') && st.version;
    main.append(h('div', { class: 'grid g2' },
      h('div', { class: 'card' },
        h('h3', null, 'بيانات التحديث', h('span', { class: 'grow' }), h('span', { class: 'tag ' + (active ? 'ok' : '') }, active ? 'شغّالة' : 'متوقفة')),
        h('div', { class: 'grid' },
          h('div', { class: 'grid g2' }, field('رقم الإصدار الجديد', inp('version', { placeholder: '1.3.0', dir: 'ltr', class: 'input ltr' }), 'تطلع الشاشة لأي أحد نسخته أقدم من هذا الرقم'), field('العنوان', inp('title', { placeholder: 'تحديث جديد' }))),
          field('شنو الجديد', notes),
          field('الشعار بالشاشة', img),
          h('div', { class: 'grid g2' }, field('تظهر كاختيارية لـ', aud('showTo')), field('إجبارية لـ', aud('forceFor'), 'الإجبارية ما تنسكّر إلا بالتحديث')),
          field('رابط التحديث للآيفون', inp('iosUrl', { placeholder: 'https://apps.apple.com/...', dir: 'ltr', class: 'input ltr' }), 'رابط App Store، أو رابط المتجر الخارجي اللي تنزل منه النسخة'),
          field('رابط التحديث للأندرويد', inp('androidUrl', { placeholder: 'https://play.google.com/...', dir: 'ltr', class: 'input ltr' })),
          h('div', { class: 'row end' },
            h('button', { class: 'btn ghost', type: 'button', onclick: async () => { try { await api('/update', { method: 'PUT', body: { ...st, showTo: 'none', forceFor: 'none' } }); toast('توقفت شاشة التحديث'); render(); } catch (e) { fail(e); } } }, 'إيقاف الشاشة'),
            h('button', { class: 'btn', type: 'button', onclick: async () => { try { await api('/update', { method: 'PUT', body: st }); toast('انحفظت ونزلت للتطبيق'); render(); } catch (e) { fail(e); } } }, 'حفظ ونشر')))),
      h('div', { class: 'card' }, h('h3', null, 'المعاينة'), preview)));
  }

  // ---------- الإشعارات اليدوية ----------
  async function viewNotify(main) {
    const st = { audience: 'active', userId: null, userName: '' };
    const title = h('input', { class: 'input', maxlength: '80', placeholder: 'مثلاً: تحدي ديسمبر بدأ 🔥' });
    const body = h('textarea', { class: 'input', rows: '3', maxlength: '300', placeholder: 'نص الإشعار' });
    const route = h('select', { class: 'input' }, [['', 'الرئيسية (بدون صفحة)'], ['/journey', 'رحلتي'], ['/progress', 'تقدّمي'], ['/member/schedule', 'جدولي'], ['/member/chat', 'المحادثة ويه المدرب'], ['/files', 'ملفاتي'], ['/support', 'الدعم المباشر']].map(([v, l]) => h('option', { value: v }, l)));
    const when = h('input', { class: 'input ltr', type: 'datetime-local' });
    const count = h('span', { class: 'small muted' });
    const who = h('div');
    const preview = async () => { try { const r = await api('/pushes/preview', { method: 'POST', body: { audience: st.audience, userId: st.userId } }); count.textContent = `يوصل لـ ${r.recipients} شخص`; } catch { count.textContent = ''; } };
    const audSel = h('select', { class: 'input', onchange: (e) => { st.audience = e.target.value; paintWho(); preview(); } },
      [['active', 'المشتركين الفعّالين'], ['members', 'كل المشتركين'], ['all', 'الكل (المشتركين والمدرب)'], ['today', 'المسجّلين اليوم (ترحيب)'], ['expiring', 'اللي اشتراكهم يخلص خلال أسبوع'], ['user', 'شخص واحد']].map(([v, l]) => h('option', { value: v }, l)));
    function paintWho() {
      if (st.audience !== 'user') return who.replaceChildren();
      const q = h('input', { class: 'input', placeholder: 'ابحث باسم الشخص' });
      const res = h('div', { class: 'list' });
      let tm;
      q.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => {
        if (q.value.trim().length < 2) return res.replaceChildren();
        try { const r = await api('/users?filter=all&q=' + encodeURIComponent(q.value.trim())); res.replaceChildren(...r.items.slice(0, 6).map((x) => h('div', { class: 'li click', onclick: () => { st.userId = x.id; st.userName = x.name; paintWho(); preview(); } }, avatar(x, 'sm'), h('div', { class: 'grow' }, x.name)))); } catch {}
      }, 250); };
      who.replaceChildren(st.userId ? h('div', { class: 'row' }, h('span', { class: 'tag accent' }, st.userName), h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { st.userId = null; paintWho(); preview(); } }, 'تغيير')) : h('div', { style: { display: 'grid', gap: '6px' } }, q, res));
    }
    const list = h('div', { class: 'list' });
    async function loadList() {
      try {
        const r = await api('/pushes');
        if (!r.items.length) return list.replaceChildren(h('div', { class: 'empty small' }, 'ما انرسل أي إشعار بعد'));
        list.replaceChildren(...r.items.map((x) => h('div', { class: 'li' },
          h('div', { class: 'grow' }, h('div', { class: 't' }, x.title), h('div', { class: 's' }, x.body), h('div', { class: 's' }, [x.audienceLabel + (x.userName ? ': ' + x.userName : ''), x.status === 'sent' ? `انرسل ${date(x.sentAt, true)} · ${x.recipients} شخص` : x.status === 'scheduled' ? `مجدول ${date(x.sendAt, true)}` : 'ملغي'].join(' · '))),
          h('span', { class: 'tag ' + ({ sent: 'ok', scheduled: 'warn', cancelled: '' }[x.status]) }, { sent: 'انرسل', scheduled: 'مجدول', cancelled: 'ملغي' }[x.status]),
          x.status === 'scheduled' ? h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => { try { await api('/pushes/' + x.id, { method: 'DELETE' }); toast('انلغى'); loadList(); } catch (e) { fail(e); } } }, 'إلغاء') : null)));
      } catch (e) { list.replaceChildren(h('div', { class: 'empty small' }, e.message)); }
    }
    main.append(h('div', { class: 'grid g2' },
      h('div', { class: 'card' }, h('h3', null, ic('bell'), 'إشعار جديد'),
        h('div', { class: 'grid' }, field('لمن', audSel), who, count, field('العنوان', title), field('النص', body), field('لما يضغط عليه يفتح', route), field('الإرسال (اختياري)', when, 'فارغ = هسه. الجدولة تشتغل كل ربع ساعة.'),
          h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: async (e) => {
            const sendAt = when.value ? new Date(when.value).getTime() : 0;
            if (!(await confirmBox({ title: sendAt ? 'جدولة الإشعار؟' : 'إرسال الإشعار هسه؟', text: count.textContent || '', ok: sendAt ? 'جدولة' : 'إرسال' }))) return;
            e.target.disabled = true;
            try { const r = await api('/pushes', { method: 'POST', body: { title: title.value.trim(), body: body.value.trim(), audience: st.audience, userId: st.userId, route: route.value, sendAt } }); toast(r.status === 'sent' ? `انرسل لـ ${r.recipients} شخص` : 'انجدول الإشعار'); title.value = ''; body.value = ''; when.value = ''; loadList(); } catch (er) { fail(er); } finally { e.target.disabled = false; }
          } }, 'إرسال')))),
      h('div', { class: 'card' }, h('h3', null, 'الإشعارات السابقة والمجدولة'), list)));
    paintWho(); preview(); loadList();
    // الإشعارات التلقائية حسب الحدث
    try {
      const ev = await api('/events');
      const card = (k, titleText, hint, hasDays, daysLabel) => {
        const x = ev[k];
        const t = h('input', { class: 'input', value: x.title, maxlength: '80', oninput: (e) => { x.title = e.target.value; } });
        const bd = h('textarea', { class: 'input', rows: '2', maxlength: '240', oninput: (e) => { x.body = e.target.value; } }); bd.value = x.body;
        return h('div', { class: 'card', style: { padding: '14px', display: 'grid', gap: '10px' } },
          h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', null, titleText), h('div', { class: 'small muted' }, hint + (ev.stats[k] ? ` · انرسل ${ev.stats[k]} مرة آخر 30 يوم` : ''))), sw(x.on, (v) => { x.on = v; }, titleText)),
          hasDays ? h('div', { class: 'row' }, h('span', { class: 'small' }, daysLabel), h('input', { class: 'input num', type: 'number', min: '1', max: '60', value: String(x.days), style: { width: '80px' }, oninput: (e) => { x.days = Number(e.target.value); } }), h('span', { class: 'small' }, 'يوم')) : null,
          field('العنوان', t), field('النص', bd, hasDays ? '{days} يتبدل بعدد الأيام' : null));
      };
      const hourSel = h('select', { class: 'input', style: { width: 'auto' }, onchange: (e) => { ev.hour = Number(e.target.value); } }, Array.from({ length: 24 }, (_, i) => h('option', { value: String(i), selected: ev.hour === i ? true : null }, `${String(i).padStart(2, '0')}:00`)));
      main.append(h('div', { class: 'card', style: { marginTop: '16px' } }, h('h3', null, ic('bell'), 'الإشعارات التلقائية حسب الحدث'),
        h('p', { class: 'hint' }, 'تنرسل لحالها لما يصير الحدث، وكل مشترك ياخذ كل إشعار مرة وحدة للحدث نفسه.'),
        h('div', { class: 'grid g2' },
          card('welcome', 'الترحيب', 'أول ما يفعّل المشترك حسابه بالكود'),
          card('expiring', 'قرب نهاية الاشتراك', 'للمشترك نفسه', true, 'قبل النهاية بـ'),
          card('noCheckin', 'ما سجّل وزنه', 'تذكير للمشترك اللي انقطع عن التسجيل', true, 'إذا مرّت')),
        h('div', { class: 'row', style: { marginTop: '12px' } }, h('span', { class: 'small' }, 'وقت الإرسال اليومي (بغداد)'), hourSel, h('span', { class: 'sp' }),
          h('button', { class: 'btn', type: 'button', onclick: async () => { try { await api('/events', { method: 'PUT', body: ev }); toast('انحفظت الإشعارات التلقائية'); } catch (e) { fail(e); } } }, 'حفظ'))));
    } catch {}
  }

  // ---------- المراقبة والإنذارات المبكرة ----------
  async function viewMonitor(main) {
    const box = h('div', { class: 'grid' }, h('div', { class: 'card empty' }, '...'));
    main.append(h('p', { class: 'muted', style: { marginTop: 0 } }, 'كل شي يحتاج تدخل هسه بمكان واحد، والمشتركين اللي تبين عليهم علامات إنهم راح يتركون قبل لا يتركون.'), box);
    const LV = { high: ['خطر عالي', 'bad'], medium: ['متوسط', 'warn'], low: ['منخفض', 'info'] };
    const section = (icon, titleText, items, row, empty) => h('div', { class: 'card' }, h('h3', null, ic(icon), titleText, h('span', { class: 'grow' }), h('span', { class: 'tag ' + (items.length ? 'warn' : 'ok') }, String(items.length))),
      items.length ? h('div', { class: 'list' }, items.map(row)) : h('p', { class: 'muted small' }, empty));
    const person = (x, extra) => h('div', { class: 'li click', onclick: () => openUser(x.id, load) }, h('div', { class: 'grow' }, h('div', { class: 't' }, x.name), h('div', { class: 's' }, x.label)), extra || null);
    async function load() {
      let m;
      try { m = await api('/monitor'); } catch (e) { return box.replaceChildren(h('div', { class: 'card empty' }, e.message)); }
      const c = m.counts;
      const stat = (n, label, cls) => h('div', { class: 'card', style: { textAlign: 'center', padding: '14px' } }, h('div', { class: 'num', style: { fontSize: '26px', fontWeight: 800, color: n ? `var(--${cls})` : 'var(--ok)' } }, String(n)), h('div', { class: 'small muted' }, label));
      box.replaceChildren(
        h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' } },
          stat(c.riskHigh, 'خطر ترك عالي', 'bad'), stat(c.risk, 'علامات ترك', 'warn'), stat(c.coachLate, 'ينتظرون رد المدرب', 'warn'), stat(c.noProgram, 'بدون برنامج', 'warn'), stat(c.subAttention, 'اشتراكات تحتاج تدخل', 'warn'), stat(c.supportLate, 'دعم بدون رد', 'bad')),
        section('pulse', 'الإنذار المبكر: علامات إنهم راح يتركون', m.risk, (x) => h('div', { class: 'li', style: { alignItems: 'flex-start' } },
          h('div', { class: 'grow' }, h('div', { class: 't', style: { cursor: 'pointer' }, onclick: () => openUser(x.id, load) }, x.name), h('div', { class: 's' }, x.signals.join(' · ')),
            x.followup ? h('div', { class: 's', style: { color: 'var(--ok)' } }, `تحت المتابعة من ${date(x.followup.at)} (${x.followup.by})`) : null),
          h('span', { class: 'tag ' + LV[x.level][1] }, LV[x.level][0]),
          x.followup ? null : h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => {
            const note = await confirmBox({ title: `فتح متابعة لـ ${x.name}`, text: 'يوصل للمدرب تذكير بيها، وتنعلّم «تحت المتابعة» أسبوعين.', ok: 'فتح متابعة', input: 'area', inputLabel: 'ملاحظة للمدرب', inputValue: 'تواصل وياه: ' + x.signals.join('، ') });
            if (!note) return;
            try { await api('/monitor/followup', { method: 'POST', body: { memberId: x.id, note: typeof note === 'string' ? note : '' } }); toast('انفتحت حالة متابعة'); load(); } catch (e) { fail(e); }
          } }, 'فتح متابعة')), 'ماكو علامات ترك حالياً 👌'),
        h('div', { class: 'grid g2' },
          section('chat', 'ينتظرون رد المدرب', m.coachLate, (x) => person(x), 'المدرب راد على الكل'),
          section('list', 'ما استلموا برامجهم', m.noProgram, (x) => person(x), 'الكل عنده برنامج'),
          section('update', 'اشتراكات تحتاج تدخل', m.subAttention, (x) => person(x, h('span', { class: 'tag ' + ({ expiring: 'warn', paused: 'info', expired: 'bad' }[x.kind]) }, { expiring: 'يخلص', paused: 'مجمّد', expired: 'منتهي' }[x.kind])), 'ماكو شي'),
          section('chat', 'الدعم بدون رد (أكثر من ساعتين)', m.supportLate, (x) => h('div', { class: 'li click', onclick: () => go('support', x.id) }, h('div', { class: 'grow' }, h('div', { class: 't' }, x.name), h('div', { class: 's' }, x.label))), 'الدعم ماشي تمام')),
        section('lock', 'محاولات وصول مرفوضة (آخر 7 أيام)', m.security || [], (x) => h('div', { class: 'li' }, h('div', { class: 'grow' }, h('div', { class: 't' }, x.label), h('div', { class: 's ltr', style: { textAlign: 'start' } }, `${x.detail || ''} · مصدر ${x.source}`)), h('span', { class: 'small muted' }, ago(x.at)), x.userId ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => openUser(x.userId, load) }, 'الحساب') : null), 'ماكو أي محاولة 👌'),
        h('div', { class: 'card' }, h('h3', null, 'قوائم الانتظار'), h('div', { class: 'list' },
          [['appeals', 'طعون بانتظار القرار', m.queues.appeals], ['badges', 'طلبات توثيق', m.queues.badgeRequests], ['forum', 'بلاغات المجتمع', m.queues.reports]].map(([k, l, q]) => h('div', { class: 'li click', onclick: () => go(k) }, h('div', { class: 'grow' }, h('div', { class: 't' }, l), q.oldest ? h('div', { class: 's' }, 'الأقدم ' + ago(q.oldest)) : null), h('span', { class: 'tag ' + (q.n ? 'warn' : 'ok') }, String(q.n)))))));
    }
    load();
    every(60000, load);
  }

  // ---------- الإعلانات ----------
  async function viewAnnounce(main) {
    let a;
    try { a = await api('/announcement'); } catch (e) { return main.append(h('div', { class: 'card empty' }, e.message)); }
    const st = { ...a };
    const toLocal = (t) => { if (!t) return ''; const d = new Date(t - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
    const fromLocal = (v) => (v ? new Date(v).getTime() : null);
    const inp = (k, attrs) => h('input', { class: 'input', value: st[k] || '', oninput: (e) => { st[k] = e.target.value; paint(); }, ...attrs });
    const body = h('textarea', { class: 'input', rows: '4', placeholder: 'تفاصيل الإعلان...', oninput: (e) => { st.body = e.target.value; paint(); } });
    body.value = st.body || '';
    const sel = (k, opts) => h('select', { class: 'input', onchange: (e) => { st[k] = e.target.value; paint(); } }, opts.map(([v, l]) => h('option', { value: v, selected: st[k] === v ? true : null }, l)));
    const dt = (k) => h('input', { class: 'input ltr', type: 'datetime-local', value: toLocal(st[k]), onchange: (e) => { st[k] = fromLocal(e.target.value); } });
    const img = h('div', { class: 'row' });
    const preview = h('div');
    function paintImg() {
      img.replaceChildren(st.imageUrl ? h('div', { class: 'thumb', style: { width: '96px', height: '54px', borderRadius: '10px' } }, h('img', { src: st.imageUrl, alt: '' })) : null,
        h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => {
          const f = await pickFile('image/png,image/jpeg,image/webp'); if (!f) return;
          try { const r = await api('/announcement/image', { method: 'POST', file: f }); st.imageKey = r.key; st.imageUrl = r.url; paintImg(); paint(); } catch (e) { fail(e); }
        } }, ic('image', 16), st.imageUrl ? 'تغيير الصورة' : 'إضافة صورة (اختياري)'),
        st.imageKey ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { st.imageKey = null; st.imageUrl = null; paintImg(); paint(); } }, 'شيل الصورة') : null);
    }
    function paint() {
      const btn = st.buttonLabel ? h('div', { class: 'go' }, st.buttonLabel) : null;
      preview.replaceChildren(h('div', { class: 'phone' }, st.style === 'banner'
        ? h('div', { style: { padding: '40px 14px', minHeight: '520px', background: '#F2F2F7' } },
            h('div', { style: { fontSize: '13px', color: '#7C7C8A', marginBottom: '6px' } }, 'الرئيسية'),
            h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', background: '#EEEEFF', borderRadius: '18px', padding: '12px' } },
              st.imageUrl ? h('img', { src: st.imageUrl, alt: '', style: { width: '40px', height: '40px', borderRadius: '10px', objectFit: 'cover' } }) : h('div', { style: { width: '36px', height: '36px', borderRadius: '10px', background: '#4F46E5', display: 'grid', placeItems: 'center', color: '#fff' } }, ic('megaphone', 18)),
              h('div', { style: { flex: '1', textAlign: 'start' } }, h('div', { style: { fontWeight: 700, fontSize: '14px' } }, st.title || 'عنوان الإعلان'), h('div', { style: { fontSize: '12px', color: '#4A4A57' } }, st.body || ''), st.buttonLabel ? h('div', { style: { fontSize: '12px', color: '#4F46E5', fontWeight: 600, marginTop: '2px' } }, st.buttonLabel) : null)),
            h('div', { style: { height: '160px', borderRadius: '22px', background: '#4F46E5', marginTop: '14px', opacity: '.85' } }))
        : h('div', { style: { minHeight: '520px', background: 'rgba(0,0,0,.45)', display: 'grid', placeItems: 'center', padding: '18px' } },
            h('div', { style: { background: '#fff', borderRadius: '22px', overflow: 'hidden', width: '100%', textAlign: 'start' } },
              st.imageUrl ? h('img', { src: st.imageUrl, alt: '', style: { width: '100%', aspectRatio: '16/9', objectFit: 'cover', display: 'block' } }) : null,
              h('div', { style: { padding: '16px' } }, h('div', { style: { fontWeight: 700, fontSize: '17px', marginBottom: '6px' } }, st.title || 'عنوان الإعلان'), h('div', { style: { fontSize: '13px', color: '#4A4A57', whiteSpace: 'pre-wrap' } }, st.body || ''),
                h('div', { class: 'upd', style: { minHeight: '0', padding: '0', background: 'none' } }, btn, h('div', { class: 'later' }, st.buttonLabel ? 'لاحقاً' : 'تمام')))))));
    }
    paintImg(); paint();
    main.append(h('div', { class: 'grid g2' },
      h('div', { class: 'card' },
        h('h3', null, 'الإعلان', h('span', { class: 'grow' }), h('span', { class: 'tag ' + (a.active ? 'ok' : '') }, a.active ? 'شغّال' : 'متوقف')),
        h('p', { class: 'hint' }, 'النافذة تطلع مرة وحدة لكل شخص. الشريط يطلع أعلى الرئيسية لحد ما يسكّره. أي تعديل بالمحتوى يطلع كإعلان جديد حتى للي سكّر السابق.'),
        h('div', { class: 'grid' },
          h('div', { class: 'grid g2' }, field('الشكل', sel('style', [['window', 'نافذة بالوسط'], ['banner', 'شريط أعلى الرئيسية']])), field('يطلع لـ', sel('audience', [['all', 'الكل'], ['members', 'المشتركين بس'], ['coach', 'الكابتن بس']]))),
          field('العنوان', inp('title', { placeholder: 'مثلاً: تحدي ديسمبر بدأ!', maxlength: '80' })),
          field('التفاصيل', body),
          field('الصورة', img),
          h('div', { class: 'grid g2' }, field('نص الزر (اختياري)', inp('buttonLabel', { placeholder: 'مثلاً: شوف رحلتك', maxlength: '30' })), field('رابط الزر', inp('buttonUrl', { placeholder: 'https://... أو /journey', dir: 'ltr', class: 'input ltr' }), 'رابط موقع، أو صفحة بالتطبيق: /journey رحلتي، /files ملفاتي، /member/schedule جدولي')),
          h('div', { class: 'grid g2' }, field('يبدأ (اختياري)', dt('startsAt')), field('ينتهي (اختياري)', dt('endsAt'))),
          h('div', { class: 'row end' },
            a.active ? h('button', { class: 'btn ghost', type: 'button', onclick: async () => { try { await api('/announcement', { method: 'PUT', body: { ...st, active: false } }); toast('توقف الإعلان'); render(); } catch (e) { fail(e); } } }, 'إيقاف') : null,
            h('button', { class: 'btn', type: 'button', onclick: async () => { try { await api('/announcement', { method: 'PUT', body: { ...st, active: true } }); toast('نزل الإعلان للتطبيق'); render(); } catch (e) { fail(e); } } }, 'حفظ ونشر')))),
      h('div', { class: 'card' }, h('h3', null, 'المعاينة'), preview)));
  }

  // ---------- التخزين ----------
  const CATS = {
    library: ['مكتبة التمارين', '#4F46E5'], videos: ['فيديوهات المحادثات', '#A855F7'], images: ['صور المحادثات', '#0EA5E9'], voice: ['البصمات', '#F97316'], files: ['ملفات المحادثات', '#10B981'],
    avatars: ['الصور الشخصية', '#EC4899'], support: ['الدعم المباشر', '#14B8A6'], replies: ['الردود والرسائل الجماعية', '#84CC16'], app: ['صور التطبيق', '#64748B'],
    posts: ['المنشورات', '#EAB308'], dms: ['الرسائل الخاصة', '#06B6D4'], stories: ['القصص', '#F43F5E'], reels: ['الفيديوهات السريعة', '#8B5CF6'], other: ['أخرى', '#94A3B8']
  };
  async function viewStorage(main) {
    const sum = h('div', { class: 'card' }, h('div', { class: 'empty' }, '...'));
    const files = h('div', { class: 'card' });
    main.append(h('div', { class: 'grid' }, sum, files));
    let s;
    try { s = await api('/storage'); } catch (e) { return sum.replaceChildren(h('div', { class: 'empty' }, e.message)); }
    const pct = Math.min(100, (s.used / s.quota) * 100);
    const entries = Object.entries(s.cats).sort((a, b) => b[1].size - a[1].size);
    const R = 80, C = 2 * Math.PI * R;
    let off = 0;
    const segs = entries.map(([k, v]) => { const len = (v.size / s.quota) * C; const seg = h('circle', { cx: '100', cy: '100', r: String(R), fill: 'none', stroke: (CATS[k] || CATS.other)[1], 'stroke-width': '22', 'stroke-dasharray': `${Math.max(len, 0.5)} ${C}`, 'stroke-dashoffset': String(-off), transform: 'rotate(-90 100 100)' }); off += len; return seg; });
    sum.replaceChildren(h('h3', null, 'المساحة المجانية بالسيرفر', h('span', { class: 'grow' }), h('span', { class: 'tag ' + (pct > 85 ? 'bad' : pct > 60 ? 'warn' : 'ok') }, `باقي ${size(Math.max(0, s.quota - s.used))}`)),
      h('div', { class: 'donut-wrap' },
        h('svg', { viewBox: '0 0 200 200', role: 'img', 'aria-label': `مستخدم ${size(s.used)} من ${size(s.quota)}` }, h('circle', { cx: '100', cy: '100', r: String(R), fill: 'none', stroke: 'var(--panel2)', 'stroke-width': '22' }), ...segs),
        h('div', { style: { flex: '1 1 280px' } },
          h('div', { style: { fontSize: '30px', fontWeight: 700 } }, h('span', { class: 'num' }, size(s.used)), h('span', { class: 'muted', style: { fontSize: '16px', fontWeight: 500 } }, ` من ${size(s.quota)}`)),
          h('div', { class: 'quota' }, h('i', { style: { width: pct + '%' } })),
          h('p', { class: 'small muted', style: { margin: '0 0 12px' } }, `${nf.format(s.count)} ملف · ${pct.toFixed(1)}% مستخدم`),
          h('div', { class: 'list' }, entries.map(([k, v]) => h('div', { class: 'li', style: { padding: '8px 0' } }, h('i', { style: { width: '10px', height: '10px', borderRadius: '3px', background: (CATS[k] || CATS.other)[1] } }), h('div', { class: 'grow' }, (CATS[k] || CATS.other)[0]), h('span', { class: 'small muted num' }, `${nf.format(v.count)} ملف`), h('b', { class: 'num', style: { minWidth: '76px', textAlign: 'end' } }, size(v.size))))))));
    let cat = 'all', sort = 'size';
    const chips = h('div', { class: 'chips' });
    const list = h('div', { class: 'list' });
    const sortSel = h('select', { class: 'input', style: { width: 'auto' }, onchange: (e) => { sort = e.target.value; loadFiles(); } }, h('option', { value: 'size' }, 'الأكبر أولاً'), h('option', { value: 'date' }, 'الأحدث أولاً'));
    files.replaceChildren(h('h3', null, 'كل الملفات', h('span', { class: 'grow' }), sortSel), chips, h('div', { class: 'sep' }), list);
    const paintChips = () => chips.replaceChildren(...[['all', 'الكل'], ...entries.map(([k]) => [k, (CATS[k] || CATS.other)[0]])].map(([k, l]) => h('button', { class: 'chip' + (cat === k ? ' on' : ''), type: 'button', onclick: () => { cat = k; paintChips(); loadFiles(); } }, l)));
    paintChips();
    async function loadFiles() {
      list.replaceChildren(h('div', { class: 'empty' }, '...'));
      try {
        const r = await api(`/storage/files?cat=${cat}&sort=${sort}`);
        if (!r.items.length) return list.replaceChildren(h('div', { class: 'empty' }, 'ماكو ملفات'));
        list.replaceChildren(...r.items.map((f) => {
          const isV = f.type.startsWith('video/'), isI = f.type.startsWith('image/'), isA = f.type.startsWith('audio/');
          return h('div', { class: 'li' },
            h('div', { class: 'thumb', style: isV ? { cursor: 'pointer' } : null, onclick: isV ? () => playVideo(f.url, f.label || f.owner || 'فيديو') : null }, isI ? h('img', { src: f.url, alt: '', loading: 'lazy' }) : ic(isV ? 'play' : isA ? 'mic' : 'file', 18)),
            h('div', { class: 'grow' }, h('div', { class: 't' }, h('span', { class: 'nm' }, f.label || f.owner || (CATS[f.cat] || CATS.other)[0])), h('div', { class: 's' }, `${(CATS[f.cat] || CATS.other)[0]}${f.owner && f.label ? ' · ' + f.owner : ''} · ${date(f.uploadedAt, true)}`)),
            h('b', { class: 'num small' }, size(f.size)),
            isV ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'تشغيل', onclick: () => playVideo(f.url, f.label || f.owner || 'فيديو') }, ic('play', 18)) : h('a', { class: 'icon-btn', href: f.url, target: '_blank', rel: 'noopener', 'aria-label': 'فتح' }, ic('full', 18)),
            can('storage_delete') ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'حذف', style: { color: 'var(--bad)' }, onclick: async () => {
              const lib = f.key.startsWith('x/');
              const ok = await confirmBox({ title: lib ? 'حذف ملف من مكتبة التمارين' : 'حذف الملف؟', text: lib ? 'هذا الملف مهم ويستخدمه الكابتن بالتمارين. حتى تأكد، اكتب كلمة «مسح».' : 'الملف ينحذف من السيرفر نهائياً.', ok: 'حذف نهائي', danger: true, typeWord: lib ? 'مسح' : null });
              if (!ok) return;
              try { await api('/storage/delete', { method: 'POST', body: { key: f.key, confirm: lib ? 'مسح' : undefined } }); toast('انحذف الملف'); viewStorageReload(); } catch (e) { fail(e); }
            } }, ic('trash', 18)) : null);
        }));
      } catch (e) { list.replaceChildren(h('div', { class: 'empty' }, e.message)); }
    }
    loadFiles();
  }
  function viewStorageReload() { render(); }

  // ---------- حساب المؤسس ----------
  async function viewFounder(main) {
    let f;
    try { f = await api('/founder'); } catch (e) { return main.append(h('div', { class: 'card empty' }, e.message)); }
    const st = { ...f, achievements: [...(f.achievements || [])], ventures: (f.ventures || []).map((v) => ({ ...v })), sections: (f.sections || []).map((x) => ({ ...x })) };
    const KINDS = Object.entries(f.kinds || { company: 'شركة', platform: 'منصة', site: 'موقع', app: 'تطبيق' });
    const ven = h('div', { class: 'grid' });
    const secs = h('div', { class: 'grid' });
    const hideBtn = (o, done) => h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { o.hidden = !o.hidden; done(); paint(); } }, o.hidden ? 'إظهار' : 'إخفاء');
    function paintVen() {
      ven.replaceChildren(...st.ventures.map((v, i) => h('div', { class: 'card', style: { padding: '12px', display: 'grid', gap: '8px', opacity: v.hidden ? 0.55 : 1 } },
        h('div', { class: 'row' }, h('input', { class: 'input', style: { flex: '1 1 160px' }, value: v.name || '', placeholder: 'الاسم', oninput: (e) => { v.name = e.target.value; paint(); } }),
          h('select', { class: 'input', style: { width: 'auto' }, onchange: (e) => { v.kind = e.target.value; paint(); } }, KINDS.map(([k, l]) => h('option', { value: k, selected: v.kind === k ? true : null }, l)))),
        h('input', { class: 'input', value: v.desc || '', placeholder: 'وصف قصير', oninput: (e) => { v.desc = e.target.value; paint(); } }),
        h('input', { class: 'input ltr', value: v.url || '', placeholder: 'https://...', oninput: (e) => { v.url = e.target.value; } }),
        h('div', { class: 'row end' }, i > 0 ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { [st.ventures[i - 1], st.ventures[i]] = [st.ventures[i], st.ventures[i - 1]]; paintVen(); paint(); } }, 'لفوق') : null, hideBtn(v, paintVen), h('button', { class: 'btn soft-danger sm', type: 'button', onclick: () => { st.ventures.splice(i, 1); paintVen(); paint(); } }, 'حذف')))),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { st.ventures.push({ name: '', kind: 'platform', desc: '', url: '' }); paintVen(); } }, ic('plus', 16), 'إضافة منصة أو موقع أو تطبيق'));
    }
    function paintSecs() {
      secs.replaceChildren(...st.sections.map((x, i) => h('div', { class: 'card', style: { padding: '12px', display: 'grid', gap: '8px', opacity: x.hidden ? 0.55 : 1 } },
        h('input', { class: 'input', value: x.title || '', placeholder: 'عنوان القسم، مثلاً: رحلتي بالبرمجة', oninput: (e) => { x.title = e.target.value; paint(); } }),
        (() => { const t = h('textarea', { class: 'input', rows: '4', placeholder: 'النص', oninput: (e) => { x.body = e.target.value; paint(); } }); t.value = x.body || ''; return t; })(),
        h('div', { class: 'row end' }, i > 0 ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { [st.sections[i - 1], st.sections[i]] = [st.sections[i], st.sections[i - 1]]; paintSecs(); paint(); } }, 'لفوق') : null, hideBtn(x, paintSecs), h('button', { class: 'btn soft-danger sm', type: 'button', onclick: () => { st.sections.splice(i, 1); paintSecs(); paint(); } }, 'حذف')))),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { st.sections.push({ title: '', body: '' }); paintSecs(); } }, ic('plus', 16), 'إضافة قسم'));
    }
    const inp = (k, attrs) => h('input', { class: 'input', value: st[k] || '', oninput: (e) => { st[k] = e.target.value; paint(); }, ...attrs });
    const bio = h('textarea', { class: 'input', rows: '5', oninput: (e) => { st.bio = e.target.value; paint(); } }); bio.value = st.bio || '';
    const ach = h('div', { class: 'grid' });
    const preview = h('div');
    const av = h('div', { class: 'row' });
    function paintAch() {
      ach.replaceChildren(...st.achievements.map((a, i) => h('div', { class: 'row' }, h('input', { class: 'input', style: { flex: '1 1 200px' }, value: a.title, placeholder: 'الإنجاز', oninput: (e) => { a.title = e.target.value; paint(); } }), h('input', { class: 'input ltr', style: { width: '140px' }, value: a.date, placeholder: '2026-12', oninput: (e) => { a.date = e.target.value; paint(); } }), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'حذف', onclick: () => { st.achievements.splice(i, 1); paintAch(); paint(); } }, ic('trash', 16)))),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { st.achievements.push({ title: '', date: '' }); paintAch(); } }, ic('plus', 16), 'إضافة إنجاز'));
    }
    function paintAv() {
      av.replaceChildren(h('div', { class: 'av lg' }, st.avatarUrl ? h('img', { src: st.avatarUrl, alt: '' }) : initials(st.name)),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => { const file = await pickFile('image/png,image/jpeg,image/webp'); if (!file) return; try { const r = await api('/founder/avatar', { method: 'POST', file }); st.avatarKey = r.key; st.avatarUrl = r.url; paintAv(); paint(); } catch (e) { fail(e); } } }, ic('image', 16), 'تغيير الصورة'));
    }
    const showSw = (k, label) => h('div', { class: 'li' }, h('div', { class: 'grow' }, label), sw(st.show[k] !== false, (v) => { st.show[k] = v; paint(); }, label));
    function paint() {
      preview.replaceChildren(h('div', { class: 'founder-card' },
        h('div', { class: 'ring' }, h('div', null, st.avatarUrl ? h('img', { src: st.avatarUrl, alt: '' }) : h('span', null, initials(st.name)))),
        h('h5', null, st.name, badgeIcon({ type: 'founder' }, 20)), h('div', { class: 'ft' }, st.title || 'المؤسس والمالك'), st.kicker ? h('div', { class: 'ft ltr', style: { letterSpacing: '2px', fontSize: '10px' } }, st.kicker) : null,
        st.tagline ? h('p', { style: { color: '#D5D9E0', margin: '14px 0 0' } }, st.tagline) : null,
        st.show.bio !== false && st.bio ? h('p', { style: { color: '#B9BFC8', fontSize: '13px', whiteSpace: 'pre-wrap', textAlign: 'start' } }, st.bio) : null,
        st.show.ventures !== false && st.ventures.filter((v) => v.name && !v.hidden).length ? h('div', { style: { display: 'grid', gap: '6px', marginTop: '12px', textAlign: 'start' } }, st.ventures.filter((v) => v.name && !v.hidden).map((v) => h('div', { style: { background: '#15171B', border: '1px solid #26262F', borderRadius: '12px', padding: '8px 10px' } }, h('div', { style: { color: '#fff', fontWeight: 700, fontSize: '13px' } }, v.name, h('span', { style: { color: '#8E95A3', fontWeight: 400, marginInlineStart: '6px', fontSize: '11px' } }, (f.kinds || {})[v.kind] || '')), v.desc ? h('div', { style: { color: '#B9BFC8', fontSize: '12px' } }, v.desc) : null))) : null,
        st.show.sections !== false ? st.sections.filter((x) => x.title && !x.hidden).map((x) => h('div', { style: { textAlign: 'start', marginTop: '10px' } }, h('div', { style: { color: '#8E95A3', fontSize: '12px', fontWeight: 700 } }, x.title), h('div', { style: { color: '#D5D9E0', fontSize: '13px', whiteSpace: 'pre-wrap' } }, x.body))) : null,
        st.show.founded !== false ? h('p', { class: 'small', style: { color: '#8E95A3' } }, `تأسست عراق فيت ${date(Date.parse(st.foundedAt + 'T12:00:00Z'))}`) : null,
        st.show.achievements !== false && st.achievements.filter((a) => a.title).length ? h('div', { style: { textAlign: 'start', marginTop: '10px' } }, st.achievements.filter((a) => a.title).map((a) => h('div', { style: { padding: '8px 0', borderTop: '1px solid #26262F', fontSize: '13px', color: '#E7E9EE', display: 'flex', gap: '8px' } }, h('span', { style: { flex: 1 } }, a.title), h('span', { class: 'ltr', style: { color: '#8E95A3' } }, a.date)))) : null));
    }
    paintAch(); paintAv(); paintVen(); paintSecs(); paint();
    const hidden = h('input', { type: 'checkbox', checked: !!st.hidden, onchange: (e) => { st.hidden = e.target.checked; } });
    main.append(h('div', { class: 'grid g2' },
      h('div', { class: 'grid' },
        h('div', { class: 'card' }, h('h3', null, ic('crown'), 'صفحة المؤسس'), h('p', { class: 'hint' }, 'تطلع لما أحد يضغط على اسمك بالتطبيق. شارة «المؤسس والمالك» ما يقدر أي مشرف يمنحها أو يشيلها.'),
          h('div', { class: 'grid' }, field('الصورة', av), h('div', { class: 'grid g2' }, field('الاسم', inp('name')), field('اللقب', inp('title', { placeholder: 'المؤسس والمالك' }))), field('جملة تعريفية', inp('tagline', { placeholder: 'مؤسس منصة أورفيكس ومالكها' })), field('السطر الصغير تحت اللقب', inp('kicker', { placeholder: 'ORVEX FOUNDER', class: 'input ltr' })), field('عن المؤسس', bio),
            field('تاريخ تأسيس عراق فيت', inp('foundedAt', { type: 'date', class: 'input ltr' })), field('سجل التأسيس والإنجازات', ach))),
        h('div', { class: 'card' }, h('h3', null, 'منصاتي ومواقعي وتطبيقاتي'), h('p', { class: 'hint' }, 'تبين بصفحتك كبطاقات، وتنفتح بالضغط عليها. الرابط لازم يبدي بـ https://'), ven),
        h('div', { class: 'card' }, h('h3', null, 'أقسام إضافية'), h('p', { class: 'hint' }, 'أضف أي قسم تريده (موسوعة عن حسابك)، ورتّبه أو أخفيه بأي وقت.'), secs),
        h('div', { class: 'card' }, h('h3', null, 'شنو يطلع بالصفحة'), h('div', { class: 'list' }, showSw('ventures', 'منصاتي ومواقعي وتطبيقاتي'), showSw('sections', 'الأقسام الإضافية'), showSw('bio', 'عن المؤسس'), showSw('founded', 'تاريخ التأسيس'), showSw('achievements', 'الإنجازات'), showSw('stats', 'أرقام المنصة (عدد المشتركين والرسائل)'))),
        h('div', { class: 'card' }, h('h3', null, ic('shield'), 'هويتك بالدعم المباشر'), h('p', { class: 'hint' }, 'إذا خفيت هويتك، المستخدم يشوف الاسم اللي تكتبه بدل اسمك وشارتك.'),
          h('label', { class: 'check', style: { marginBottom: '12px' } }, hidden, 'إخفاء اسمي وشارتي بالردود'), field('الاسم البديل', inp('alias', { placeholder: 'فريق الدعم' }))),
        h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: async () => { try { await api('/founder', { method: 'PUT', body: st }); toast('انحفظت صفحة المؤسس'); } catch (e) { fail(e); } } }, 'حفظ'))),
      h('div', null, h('div', { class: 'card', style: { position: 'sticky', top: '20px' } }, h('h3', null, 'المعاينة'), preview))));
  }

  // ---------- فريق الإشراف ----------
  async function viewStaff(main) {
    const box = h('div', { class: 'card' });
    main.append(h('div', { class: 'row', style: { marginBottom: '14px' } }, h('span', { class: 'muted' }, 'المشرفين يدخلون بنفس الرابط باسم مستخدم وكلمة سر، وتحدد لكل واحد شنو يقدر يسوي.'), h('span', { class: 'sp' }), h('button', { class: 'btn', type: 'button', onclick: () => editStaff(null, load) }, ic('plus', 18), 'مشرف جديد')), box);
    async function load() {
      try {
        const r = await api('/staff');
        box.replaceChildren(h('div', { class: 'list' }, r.items.map((s) => h('div', { class: 'li' }, h('div', { class: 'av sm' }, initials(s.name)),
          h('div', { class: 'grow' }, h('div', { class: 't' }, s.name, s.kind === 'owner' ? badgeIcon({ type: 'founder' }) : null), h('div', { class: 's ltr', style: { textAlign: 'start' } }, '@' + s.username)),
          s.kind === 'owner' ? h('span', { class: 'tag accent' }, 'المالك · كل الصلاحيات') : [h('span', { class: 'tag ' + (s.disabled ? 'bad' : 'ok') }, s.disabled ? 'موقوف' : `${Object.keys(s.perms).filter((k) => k !== 'badgeTypes' && s.perms[k]).length} صلاحية`), h('span', { class: 'small muted' }, s.lastSeenAt ? ago(s.lastSeenAt) : 'ما دخل بعد'), h('button', { class: 'btn ghost sm', type: 'button', onclick: () => editStaff(s, load) }, 'تعديل')]))));
      } catch (e) { box.replaceChildren(h('div', { class: 'empty' }, e.message)); }
    }
    load();
  }
  function editStaff(s, done) {
    const st = s ? { name: s.name, username: s.username, perms: { ...s.perms }, badgeTypes: [...(s.badgeTypes || [])], hidden: s.hidden, alias: s.alias, disabled: s.disabled } : { name: '', username: '', perms: { overview: true, support: true }, badgeTypes: [], hidden: false, alias: '' };
    const pw = h('input', { class: 'input ltr', type: 'password', autocomplete: 'new-password', placeholder: s ? 'اتركها فارغة إذا ما تريد تغيرها' : '8 أحرف على الأقل' });
    const body = h('div', { class: 'db' },
      h('div', { class: 'card grid' }, field('الاسم (يبين بالدعم)', h('input', { class: 'input', value: st.name, oninput: (e) => { st.name = e.target.value; } })),
        field('اسم المستخدم', h('input', { class: 'input ltr', value: st.username, disabled: !!s, oninput: (e) => { st.username = e.target.value; } }), 'حروف إنجليزية وأرقام بس'),
        field('كلمة السر', pw)),
      h('div', { class: 'card' }, h('h3', null, 'الصلاحيات'), h('div', { class: 'perm-grid' }, (S.meta.perms || []).map(([k, l]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!st.perms[k], onchange: (e) => { st.perms[k] = e.target.checked; } }), l)))),
      h('div', { class: 'card' }, h('h3', null, 'الشارات اللي يقدر يمنحها'), h('div', { class: 'perm-grid' }, (S.meta.badges || []).filter((b) => b.type !== 'founder').map((b) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: st.badgeTypes.includes(b.type), onchange: (e) => { st.badgeTypes = e.target.checked ? [...st.badgeTypes, b.type] : st.badgeTypes.filter((x) => x !== b.type); } }), badgeIcon(b), b.label)))),
      h('div', { class: 'card' }, h('label', { class: 'check', style: { marginBottom: '10px' } }, h('input', { type: 'checkbox', checked: !!st.hidden, onchange: (e) => { st.hidden = e.target.checked; } }), 'يخفي اسمه بردود الدعم'), field('الاسم البديل', h('input', { class: 'input', value: st.alias || '', placeholder: 'فريق الدعم', oninput: (e) => { st.alias = e.target.value; } })),
        s ? h('label', { class: 'check', style: { marginTop: '10px' } }, h('input', { type: 'checkbox', checked: !!st.disabled, onchange: (e) => { st.disabled = e.target.checked; } }), 'إيقاف حسابه') : null),
      h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
        try {
          const payload = { name: st.name, perms: { ...st.perms, badgeTypes: st.badgeTypes }, hidden: st.hidden, alias: st.alias, password: pw.value || undefined };
          if (s) await api('/staff/' + s.id, { method: 'PATCH', body: { ...payload, disabled: st.disabled } });
          else await api('/staff', { method: 'POST', body: { ...payload, username: st.username } });
          toast('انحفظ'); d.close(); done();
        } catch (e) { fail(e); }
      } }, 'حفظ')));
    const d = drawer(s ? 'تعديل مشرف' : 'مشرف جديد', body);
  }

  // ---------- السجل ----------
  const ACTIONS = { login: 'دخول', ban: 'حظر', unban: 'رفع حظر', block_feature: 'إخفاء ميزة عن شخص', unblock_feature: 'إرجاع ميزة', features: 'تعديل الميزات', appeal_accept: 'قبول طعن', appeal_reject: 'رفض طعن', update_screen: 'شاشة التحديث', announcement: 'الإعلان', support_open: 'فتح محادثة دعم', support_closed: 'تسكير محادثة دعم', badge_grant: 'منح شارة', badge_active: 'تفعيل شارة', badge_suspended: 'تعليق شارة', badge_revoked: 'إلغاء شارة', badge_approve: 'قبول توثيق', badge_reject: 'رفض توثيق', founder: 'صفحة المؤسس', staff_add: 'إضافة مشرف', staff_edit: 'تعديل مشرف', file_delete: 'حذف ملف', report_dismiss: 'تجاهل بلاغ', report_delete: 'حذف محتوى مبلّغ عنه', report_delete_ban: 'حذف ومنع نشر', forum_delete: 'حذف من المنتدى', forum_user: 'تعديل حساب منتدى', forum_settings: 'إعدادات المنتدى', founder_post: 'منشور المؤسس', founder_story: 'قصة المؤسس', founder_comment: 'تعليق المؤسس' };
  async function viewLog(main) {
    const box = h('div', { class: 'card scroll-x' }, h('div', { class: 'empty' }, '...'));
    main.append(box);
    try {
      const r = await api('/log');
      if (!r.items.length) return box.replaceChildren(h('div', { class: 'empty' }, 'السجل فارغ'));
      box.replaceChildren(h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', null, 'الوقت'), h('th', null, 'منو'), h('th', null, 'العملية'), h('th', null, 'التفاصيل'))),
        h('tbody', null, r.items.map((l) => h('tr', null, h('td', { class: 'small muted', style: { whiteSpace: 'nowrap' } }, date(l.at, true)), h('td', null, l.staff), h('td', null, ACTIONS[l.action] || l.action), h('td', { class: 'small muted ltr', style: { textAlign: 'start', maxWidth: '360px', overflow: 'hidden', textOverflow: 'ellipsis' } }, [l.target, l.detail].filter(Boolean).join(' · ')))))));
    } catch (e) { box.replaceChildren(h('div', { class: 'empty' }, e.message)); }
  }

  boot();
})();
