import { useSyncExternalStore } from 'react';
import { artKind } from './art.jsx';
export const api = window.api;
export const SETTINGS = { theme: 'auto', tone: 'niebla', accent: '#FF3B30', card: 196, zoom: 1, radius: 16, font: 'onest', motion: true, minimize: false, group: true, track: true, cds: true, cd: {}, goal: 30, per: 'day', backup: null, apps: {} };
const EMPTY = { v: 1, roots: [], folders: [], songs: {}, log: {}, backed: {}, merged: {}, current: {}, settings: SETTINGS };
let S = { ready: false, data: EMPTY, songs: [], covers: {}, missing: [], scanning: false, platform: 'win32', view: 'folders', open: null, sel: [], picking: false, panel: null, sheet: null, toast: null, menu: null, launch: null, live: null, copying: null, copied: false, hold: false, day: null, showHidden: false, daw: null, status: null, sort: 'recent', edit: null, drag: null, player: null };
const subs = new Set();
export const get = () => S;
// S.raw = lo que hay en el disco; S.songs = lo mismo con las uniones que hiciste a mano
export const set = p => {
  const q = typeof p === 'function' ? p(S) : p, n = { ...S, ...q }; if (q.songs) n.raw = q.songs;
  if (q.songs || n.data.merged !== S.data.merged || n.data.current !== S.data.current) n.songs = chosen(combine(n.raw || [], n.data.merged), n.data.current);
  S = n; subs.forEach(f => f());
};
export const rootKey = (merged, k) => { for (let i = 0; merged?.[k] && i < 20; i++) k = merged[k]; return k; };
// la versión marcada como actual va primero: es la que se abre y de donde salen BPM, plugins y audio
const flat = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
function chosen(songs, current) {
  if (!current || !Object.keys(current).length) return songs;
  return songs.map(s => {
    const v = current[s.key] && s.versions.find(x => x.path === current[s.key]); if (!v) return s;
    const n = flat(v.name), hit = a => n && flat(a.name).startsWith(n), from = v.from && S.raw?.find(x => x.key === v.from);
    return { ...s, pinned: v.path, base: from?.base || s.base, daw: v.daw || s.daw, versions: [v, ...s.versions.filter(x => x !== v)], audio: [...s.audio.filter(hit), ...s.audio.filter(a => !hit(a))] };
  });
}
export const pinVersion = (key, path) => mut(d => { const current = { ...d.current }; if (path) current[key] = path; else delete current[key]; return { ...d, current }; });
function combine(raw, merged) {
  if (!merged || !Object.keys(merged).length) return raw; const g = new Map();
  for (const s of raw) { const k = rootKey(merged, s.key); if (!g.has(k)) g.set(k, []); g.get(k).push(s); }
  return [...g].map(([key, a]) => {
    if (a.length === 1 && a[0].key === key) return a[0];
    const main = a.find(s => s.key === key) || a[0], by = [...a].sort((x, y) => y.mtime - x.mtime);
    const versions = a.flatMap(s => s.versions.map(v => ({ ...v, daw: s.daw, from: s.key, offline: s.offline }))).sort((x, y) => (x.offline ? 1 : 0) - (y.offline ? 1 : 0) || y.mtime - x.mtime);
    return { ...main, key, daw: versions[0].daw, daws: [...new Set(versions.map(v => v.daw))], members: a.map(s => s.key), versions, mtime: versions[0].mtime, audio: by.flatMap(s => s.audio), days: [...new Set(a.flatMap(s => s.days || []))].sort(), offline: a.every(s => s.offline) };
  });
}
export const dawsOf = s => s?.daws || (s ? [s.daw] : []);
const expand = keys => keys.flatMap(k => S.songs.find(s => s.key === k)?.members || [k]);
export const useS = f => useSyncExternalStore(c => (subs.add(c), () => subs.delete(c)), () => f(S));

let t;
export const mut = fn => { set({ data: fn(S.data) }); clearTimeout(t); t = setTimeout(() => { t = null; api.save(S.data); }, 250); };
window.addEventListener('beforeunload', () => { if (t) { clearTimeout(t); api.saveSync(S.data); } });
export const uid = () => Math.random().toString(36).slice(2, 10);
export const mod = () => S.platform === 'darwin' ? '⌘' : 'Ctrl';

let tt;
export const toast = (text, undo, icon, act) => { clearTimeout(tt); set({ toast: { id: uid(), text, undo, icon, act } }); tt = setTimeout(() => set({ toast: null }), undo ? 5500 : 2600); };
function artFor(d, name) { const used = d.folders.map(f => artKind(f.art || f.id, f.seed || 0)); let best = name, bs = 1e9; for (let i = 0; i < 40; i++) { const k = i ? name + i : name, [p, q] = artKind(k), sc = used.reduce((a, [x, y], n) => a + (x === p ? 1 : 0) + (y === q ? 1.5 : 0) + (n === used.length - 1 && (x === p || y === q) ? 1 : 0), 0); if (sc < bs) { bs = sc; best = k; } if (!sc) break; } return best; }
const withFolders = (d, list) => list.reduce((a, f) => ({ ...a, folders: [...a.folders, { ...f, art: artFor(a, f.name + f.id.slice(0, 2)) }] }), d);
const undoable = (text, fn) => { const before = S.data; mut(fn); toast(text, () => { const r = before.roots !== S.data.roots; mut(d => ({ ...before, log: d.log, backed: d.backed })); set({ toast: null }); if (r) rescan(); }); };

// — derivados —
export const metaOf = (d, k) => d.songs[k] || {};
export const nameOf = (d, s) => d.songs[s.key]?.name || s.base;
const sep = p => p.includes('\\') ? '\\' : '/';
const inside = (p, dir) => p === dir || p.startsWith(dir.endsWith(sep(p)) ? dir : dir + sep(p));
export function folderOf(d, s) {
  const id = d.songs[s.key]?.folderId;
  if (id === 'none') return 'none';
  if (id && d.folders.some(f => f.id === id)) return id;
  let best = 'none', len = -1;
  for (const f of d.folders) for (const l of f.links || []) if (l.length > len && inside(s.dir, l)) { best = f.id; len = l.length; }
  return best;
}
let memo = {};
export function grouped(st) { // carpeta -> canciones
  if (memo.d === st.data && memo.s === st.songs) return memo.g;
  const g = new Map(st.data.folders.map(f => [f.id, []])); g.set('none', []);
  for (const s of st.songs) g.get(folderOf(st.data, s)).push(s);
  for (const l of g.values()) l.sort((a, b) => touched(st.data, b) - touched(st.data, a));
  memo = { d: st.data, s: st.songs, g }; return g;
}
export const touched = (d, s) => Math.max(s.mtime, d.songs[s.key]?.opened || 0);
export const bpmOf = s => s.versions[0]?.meta?.bpm || null;
export function sorted(d, list, sort) {
  const n = new Intl.Collator('es', { numeric: true, sensitivity: 'base' }), o = s => d.songs[s.key]?.order ?? 1e9;
  const F = { recent: (a, b) => touched(d, b) - touched(d, a), name: (a, b) => n.compare(nameOf(d, a), nameOf(d, b)), bpm: (a, b) => (bpmOf(a) || 999) - (bpmOf(b) || 999), status: (a, b) => (d.songs[b.key]?.status || 0) - (d.songs[a.key]?.status || 0), manual: (a, b) => o(a) - o(b) || touched(d, b) - touched(d, a) };
  return [...list].sort(F[sort] || F.recent);
}
export const DAWS = { ableton: 'Ableton', fl: 'FL Studio', reaper: 'Reaper', logic: 'Logic', cubase: 'Cubase', bitwig: 'Bitwig', protools: 'Pro Tools', studioone: 'Studio One', reason: 'Reason' };
export const STATUS = [['Sin estado', null], ['Idea', '#8D7BFF'], ['En proceso', '#F5A524'], ['Mezcla', '#2F7BFF'], ['Lista', '#22B573']];
export function ago(ms) {
  const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 864e5);
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : d < 7 ? d + ' d' : d < 31 ? Math.floor(d / 7) + ' sem' : d < 365 ? (n => n === 1 ? '1 mes' : n + ' meses')(Math.max(1, Math.floor(d / 30.4))) : (n => n === 1 ? '1 año' : n + ' años')(Math.floor(d / 365));
}

// — acciones —
export const setSong = (keys, p) => mut(d => { const songs = { ...d.songs }; for (const k of [].concat(keys)) { songs[k] = { ...songs[k], ...p }; } return { ...d, songs }; });
export const setFolder = (id, p) => mut(d => ({ ...d, folders: d.folders.map(f => f.id === id ? { ...f, ...p } : f) }));
export const setting = p => mut(d => ({ ...d, settings: { ...d.settings, ...p } }));
const many = (n, one, more) => n === 1 ? one : n + ' ' + more;
export const hideSongs = (keys, hidden) => { undoable(hidden ? many(keys.length, 'Oculta', 'ocultas') : many(keys.length, 'Visible', 'visibles'), d => { const songs = { ...d.songs }; for (const k of keys) songs[k] = { ...songs[k], hidden }; return { ...d, songs }; }); set(s => ({ sel: [], panel: s.panel?.key && keys.includes(s.panel.key) && hidden && !s.showHidden ? null : s.panel })); };
export const hideFolder = (id, hidden) => undoable(hidden ? 'Oculta' : 'Visible', d => ({ ...d, folders: d.folders.map(f => f.id === id ? { ...f, hidden } : f) }));
export const removeFolder = id => { if (S.open === id) set({ view: 'folders', open: null }); undoable('Carpeta quitada', d => ({ ...d, folders: d.folders.filter(f => f.id !== id) })); };
export const moveSongs = (keys, folderId) => { const f = S.data.folders.find(f => f.id === folderId); undoable('→ ' + (f?.name || 'Sueltas'), d => { const songs = { ...d.songs }; for (const k of keys) songs[k] = { ...songs[k], folderId, order: undefined }; return { ...d, songs }; }); set({ sel: [] }); };
export const addFolder = (songs, silent) => { const id = uid(); mut(d => withFolders(d, [{ id, name: 'Nueva carpeta', links: [] }])); if (songs?.length) moveSongs(songs, id); if (!silent) set({ view: 'folders', open: null, edit: id }); return id; };
export function reorder(keys, target, after, list) {
  const rest = list.map(s => s.key).filter(k => !keys.includes(k)); let i = rest.indexOf(target); if (i < 0) return;
  rest.splice(i + (after ? 1 : 0), 0, ...keys);
  mut(d => { const songs = { ...d.songs }; rest.forEach((k, n) => { songs[k] = { ...songs[k], order: n }; }); return { ...d, songs, folders: d.folders.map(f => f.id === S.open ? { ...f, sort: 'manual' } : f) }; });
}
export function mergeSongs(keys) { // la que ya tenga nombre puesto manda; si no, la primera
  const main = keys.find(k => S.data.songs[k]?.name) || keys[0], rest = keys.filter(k => k !== main); if (!rest.length) return;
  undoable('Unidas', d => {
    const all = keys.map(k => d.songs[k]).filter(Boolean), m = { ...d.songs[main] }, merged = { ...d.merged };
    for (const o of all) for (const f of ['cover', 'seed', 'status', 'audio', 'folderId']) if (m[f] == null || m[f] === 0) m[f] = o[f];
    m.fav = all.some(o => o.fav); m.opened = Math.max(0, ...all.map(o => o.opened || 0)) || undefined;
    m.notes = [...new Set([m.notes, ...all.map(o => o.notes)].filter(Boolean))].join('\n') || undefined;
    for (const k of rest) merged[k] = main;
    return { ...d, merged, songs: { ...d.songs, [main]: m } };
  });
  set({ sel: [main], picking: false, panel: { type: 'song', key: main } });
}
export const splitSong = (key, from) => undoable('Separada', d => ({ ...d, merged: Object.fromEntries(Object.entries(d.merged).filter(([k]) => from ? k !== from : rootKey(d.merged, k) !== key)) }));
export const cdOn = (st, k) => st.data.settings.cds && st.data.settings.cd?.[k] !== false;
let skip = () => {};
export const endLaunch = go => { skip(go); if (!go) set({ launch: null }); };
export async function launch(song, version, el) {
  const v = version || song.versions[0], daw = v.daw || song.daw, app = S.data.settings.apps[daw];
  const host = el?.closest?.('[data-key]') || document.querySelector(`[data-key="${CSS.escape(song.key)}"]`), r = (host?.querySelector('.rc,.sico') || host || document.querySelector('.panel .open'))?.getBoundingClientRect();
  if (S.launch) return; if (song.offline || v.offline) return toast('Unidad desconectada', null, 'alert');
  const show = cdOn(S, 'launch'); if (!show) { set({ sheet: null, menu: null }); toast('Abriendo ' + nameOf(S.data, song), null, 'open'); }
  else set({ launch: { id: uid(), key: song.key, name: nameOf(S.data, song), daw: DAWS[daw], rect: r && r.width ? { x: r.x, y: r.y, w: Math.min(r.width, 44) } : null }, sheet: null, menu: null });
  pause();
  // primero se luce el CD y después se abre. Un clic lo salta; Esc lo cancela
  const id = S.launch?.id, go = !show || await new Promise(ok => { skip = ok; setTimeout(() => ok(true), S.data.settings.motion ? 2900 : 0); });
  if (show && (!go || S.launch?.id !== id)) { if (S.launch?.id === id) set({ launch: null }); return; }
  const err = await api.launch(v.path, app || null);
  if (err) { set({ launch: null }); if (err === 'missing') { toast('El archivo ya no está ahí', null, 'alert'); rescan(); } else { toast(`¿Con qué abro ${DAWS[daw]}?`, null, 'alert'); const exe = await api.pickApp(); if (exe) { setting({ apps: { ...S.data.settings.apps, [daw]: exe } }); launch(song, version, el); } } return; }
  setSong(song.key, { opened: Date.now() }); if (show) setTimeout(() => { if (S.launch?.id === id) set({ launch: null }); }, 650);
  if (S.data.settings.minimize) setTimeout(() => api.win('min'), 1300);
}

let last = 0;
export async function rescan(show) {
  const { roots, settings } = S.data;
  set({ scanning: true }); last = Date.now();
  try { const r = await api.scan(roots, settings.group); relink(r); const old = S.songs; set({ songs: fill(r.songs), covers: r.covers, missing: r.missing }); noticed(old, S.songs); if (show) toast(r.songs.length + ' canciones'); } finally { set({ scanning: false }); }
}
window.addEventListener('focus', () => { if (S.ready && Date.now() - last > 15000) rescan(); });
function relink(r) { // si moviste un proyecto de lugar, conserva su nombre, portada y notas
  const live = new Set(r.songs.map(s => s.key)), d = S.data, tail = k => k.split(/[\\/]/).pop();
  const orphans = [...new Set([...Object.keys(d.songs), ...Object.entries(d.merged).flat()])].filter(k => !live.has(k) && d.roots.some(x => k.toLowerCase().startsWith(x.toLowerCase())) && !r.missing.some(m => k.startsWith(m)));
  if (!orphans.length) return; const songs = { ...d.songs }; let n = 0;
  const now = {}, taken = new Set(); for (const s of r.songs) if (!songs[s.key] && !d.merged[s.key]) { const m = orphans.filter(o => !taken.has(o) && tail(o) === tail(s.key)); if (m.length === 1 && r.songs.filter(x => tail(x.key) === tail(s.key)).length === 1) { if (songs[m[0]]) { songs[s.key] = songs[m[0]]; delete songs[m[0]]; } now[m[0]] = s.key; taken.add(m[0]); n++; } }
  if (n) { const re = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [now[k] || k, v])); mut(x => ({ ...x, songs, merged: Object.fromEntries(Object.entries(x.merged).map(([k, v]) => [now[k] || k, now[v] || v])), current: Object.fromEntries(Object.entries(x.current).map(([k, v]) => { const to = now[k] || k; return [to, r.songs.find(q => rootKey(x.merged, q.key) === k || q.key === to)?.versions.find(q => tail(q.path) === tail(v))?.path || v]; })), backed: re(x.backed), log: Object.fromEntries(Object.entries(x.log).map(([k, v]) => [k, re(v)])) })); }
}
export const tailName = p => p.split(/[\\/]/).filter(Boolean).pop() || p;
export async function addRoots(paths) {
  paths = paths || await api.pickFolders(); if (!paths.length) return;
  const fresh = paths.filter(p => !S.data.roots.some(r => inside(p, r)));
  if (!fresh.length) return toast('Ya está aquí');
  set({ sheet: { type: 'import', loading: true }, menu: null });
  const roots = [...S.data.roots.filter(r => !fresh.some(p => inside(r, p))), ...fresh], r = await api.scan(roots, S.data.settings.group);
  const mine = r.songs.filter(s => fresh.some(p => inside(s.dir, p)));
  const plan = fresh.map(p => { const subs = new Map(); for (const s of r.songs) if (inside(s.dir, p) && s.dir !== p) { const sub = s.dir.slice(p.length).split(/[\\/]/).filter(Boolean)[0], full = p + (/[\\/]$/.test(p) ? '' : sep(p)) + sub; subs.set(full, (subs.get(full) || 0) + 1); } return { path: p, subs: [...subs].filter(([, n]) => n > 1).map(([x]) => x), loose: r.songs.some(s => inside(s.dir, p) && ![...subs].some(([x, n]) => n > 1 && inside(s.dir, x))) }; });
  const commit = split => {
    mut(d => { const has = l => d.folders.some(f => f.links?.includes(l)); const add = []; for (const p of plan) { if (split) for (const x of p.subs) if (!has(x)) add.push(x); if ((!split || p.loose || !p.subs.length) && !has(p.path)) add.push(p.path); } return withFolders({ ...d, roots }, add.map(x => ({ id: uid(), name: tailName(x), links: [x] }))); });
    relink(r); set({ songs: fill(r.songs), covers: r.covers, missing: r.missing, sheet: null, view: 'folders', open: null }); last = Date.now();
  };
  if (!mine.length) { set({ sheet: { type: 'import', count: 0 } }); return; }
  const n = plan.reduce((a, p) => a + p.subs.length, 0);
  set({ sheet: { type: 'import', count: mine.length, split: n, commit, songs: mine } });
}
export const removeRoot = p => { undoable('Quitada', d => ({ ...d, roots: d.roots.filter(r => r !== p), folders: d.folders.filter(f => !(f.links?.length && f.links.every(l => inside(l, p)))) })); rescan(); };
const META = {}; // puede llegar antes que la lista: se guarda y se aplica después
const fill = songs => songs.map(s => s.versions.some(v => !v.meta && META[v.path]) ? { ...s, versions: s.versions.map(v => v.meta || !META[v.path] ? v : { ...v, meta: META[v.path] }) } : s);
api.onMeta(m => { Object.assign(META, m); set(s => ({ songs: (s.raw || []).map(x => x.versions.some(v => m[v.path]) ? { ...x, versions: x.versions.map(v => m[v.path] ? { ...v, meta: m[v.path] } : v) } : x) })); });

// — reproductor —
export const media = p => 'mq://media/?p=' + encodeURIComponent(p);
export const audioOf = (d, s) => d.songs[s.key]?.audio || s.audio[0]?.path || null;
const A = new Audio(); let queue = [];
const tick = () => { if (S.player) set({ player: { ...S.player, t: A.currentTime, dur: A.duration || 0, on: !A.paused } }); };
['timeupdate', 'play', 'pause', 'loadedmetadata'].forEach(e => A.addEventListener(e, tick));
A.addEventListener('error', () => { if (S.player) { set({ player: null }); toast('No se pudo reproducir', null, 'alert'); } });
A.addEventListener('ended', () => step(1));
export const pause = () => A.pause();
export function play(song, list) {
  if (S.player?.key === song.key) { A.paused ? A.play() : A.pause(); return; }
  const src = audioOf(S.data, song); if (!src) return;
  if (list) queue = list.filter(s => audioOf(S.data, s)).map(s => s.key); else if (!queue.includes(song.key)) queue = [song.key];
  set({ player: { key: song.key, src, t: 0, dur: 0, on: true } }); A.src = media(src); A.play().catch(() => {});
}
export function step(n) { const k = queue[queue.indexOf(S.player?.key) + n], s = k && S.songs.find(x => x.key === k); if (s) play(s); else { A.pause(); A.currentTime = 0; } }
export const seek = f => { if (A.duration) { A.currentTime = f * A.duration; tick(); } };
export const stop = () => { A.pause(); A.removeAttribute('src'); set({ player: null }); };
const PK = new Map();
export function peaks(src, n = 72) {
  if (!PK.has(src)) PK.set(src, (async () => {
    const r = await fetch(media(src)); if (!r.ok || +r.headers.get('content-length') > 16e7) return null;
    const b = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await r.arrayBuffer()), c = b.getChannelData(0), st = Math.floor(c.length / n) || 1, o = [];
    for (let i = 0; i < n; i++) { let m = 0; for (let j = i * st, e = j + st; j < e; j += 7) { const v = Math.abs(c[j]); if (v > m) m = v; } o.push(m); }
    const M = Math.max(...o, .001); return o.map(v => v / M);
  })().catch(() => null));
  return PK.get(src);
}

export async function boot() {
  const r = await api.load(), d = r.data ? { ...EMPTY, ...r.data, settings: { ...SETTINGS, ...r.data.settings } } : EMPTY;
  set({ ready: true, data: d, songs: d.roots.length ? r.songs : [], covers: r.covers, platform: r.platform, version: r.version });
  if (r.was && r.was !== r.version) toast('Maqueta ' + r.version, null, 'check');
  if (d.roots.length) rescan();
}

// — tiempo y racha —
// log: { día: { canción: segundos } }. La clave '' es tiempo sin proyecto; -1 borra un día detectado por fecha de archivo.
export const dayKey = (d = new Date()) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return dayKey(d); };
export const monday = k => addDays(k, -((fromKey(k).getDay() + 6) % 7));
export const span = s => { const m = Math.round(s / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''); };
let hm = {};
export function history(st) {
  if (hm.l === st.data.log && hm.s === st.songs) return hm.h; const h = new Map(), now = dayKey(), put = (d, k, v) => { if (d > now || d < '2000') return; if (!h.has(d)) h.set(d, new Map()); h.get(d).set(k, v); };
  for (const s of st.songs) for (const d of s.days || []) put(d, s.key, 0);
  for (const [d, o] of Object.entries(st.data.log)) { const e = {}; for (const [k0, v] of Object.entries(o)) { const k = rootKey(st.data.merged, k0); e[k] = k in e ? (Math.max(0, e[k]) + Math.max(0, v) || Math.max(e[k], v)) : v; } for (const [k, v] of Object.entries(e)) if (v < 0) { h.get(d)?.delete(k); if (!h.get(d)?.size) h.delete(d); } else put(d, k, v); }
  hm = { l: st.data.log, s: st.songs, h }; return h;
}
export const secsOf = m => { let t = 0; if (m) for (const v of m.values()) t += v; return t; };
export const range = (h, from, to) => { const r = new Map(); for (const [d, m] of h) if (d >= from && d <= to) for (const [k, v] of m) { const e = r.get(k) || { secs: 0, days: 0 }; e.secs += v; e.days++; r.set(k, e); } return r; };
export function streaks(h) { let now = 0, best = 0, run = 0, prev = null; const t = dayKey(); for (const d of [...h.keys()].sort()) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; } let d = h.has(t) ? t : addDays(t, -1); while (h.has(d)) { now++; d = addDays(d, -1); } return { now, best }; }
export const goalSecs = st => { const h = history(st), t = dayKey(); return st.data.settings.per === 'week' ? [...range(h, monday(t), t).values()].reduce((a, e) => a + e.secs, 0) : secsOf(h.get(t)); };
export const goalOf = st => st.data.settings.goal * 60;
export const logTime = (day, key, secs) => { const was = goalSecs(S); mut(d => { const o = d.log[day] || {}; return { ...d, log: { ...d.log, [day]: { ...o, [key]: Math.max(0, o[key] || 0) + secs } } }; }); if (was < goalOf(S) && goalSecs(S) >= goalOf(S)) toast('Meta cumplida', null, 'beat'); };
const setLog = (day, key, v) => mut(d => { const o = { ...d.log[day] }; if (v === undefined) delete o[key]; else o[key] = v; return { ...d, log: { ...d.log, [day]: o } }; });
export const addTime = (day, secs) => { const was = S.data.log[day]?.['']; logTime(day, '', secs); toast('+' + span(secs), () => { setLog(day, '', was); set({ toast: null }); }); };
export const dropTime = (day, key) => { const ks = key ? [...new Set([key, ...expand([key])])] : [key], was = ks.map(k => S.data.log[day]?.[k]); ks.forEach(k => setLog(day, k, -1)); toast('Quitada', () => { ks.forEach((k, i) => setLog(day, k, was[i])); set({ toast: null }); }); };
let cur = null, lastTick = 0, lastLook = 0, loose = {};
api.onTick(({ daws, idle, now }) => {
  if (!S.ready) return;
  if (!daws.length) { const had = cur !== null; cur = null; lastTick = 0; loose = {}; if (S.live) set({ live: null }); if (had) rescan(); return; }
  const song = k => S.songs.find(s => s.key === k);
  if (cur === null || (cur && !dawsOf(song(cur)).some(x => daws.includes(x)))) { cur = ''; loose = {}; }
  // lo último que abriste desde aquí es en lo que estás
  const last = S.songs.filter(s => dawsOf(s).some(x => daws.includes(x)) && now - (S.data.songs[s.key]?.opened || 0) < 432e5).sort((a, b) => S.data.songs[b.key].opened - S.data.songs[a.key].opened)[0];
  if (last && (!cur || (last.key !== cur && S.data.songs[last.key].opened > (S.songs.find(s => s.key === cur)?.mtime || 0)))) adopt(last.key);
  const dt = lastTick ? Math.min(45, (now - lastTick) / 1000) : 0; lastTick = now; const on = idle < 600;
  if (dt > 0 && on) { const d = dayKey(now); if (!cur) loose[d] = (loose[d] || 0) + dt; logTime(d, cur, dt); }
  if ((S.live?.key ?? null) !== cur || S.live?.on !== on) set({ live: { key: cur, on } });
  if (now - lastLook > 150000) { lastLook = now; rescan(); }
});
function adopt(key) { // el tiempo suelto de esta sesión pasa al proyecto en cuanto se sabe cuál es
  const l = loose; loose = {}; cur = key; for (const [d, n] of Object.entries(l)) mut(x => { const o = { ...x.log[d] }, left = (o[''] || 0) - n; if (left > 1) o[''] = left; else delete o['']; o[key] = Math.max(0, o[key] || 0) + n; return { ...x, log: { ...x.log, [d]: o } }; });
}
function noticed(old, songs) { // guardaste algo mientras se contaba: ese es el proyecto
  if (cur === null) return; const was = new Map(old.map(s => [s.key, s.mtime])); const s = songs.filter(s => !s.offline && was.get(s.key) !== s.mtime && Date.now() - s.mtime < 6e5).sort((a, b) => b.mtime - a.mtime)[0]; if (s && s.key !== cur) adopt(s.key);
}

api.onUpdate(u => set({ update: u }));
export const applyUpdate = async () => { await api.save(S.data); api.applyUpdate(); };

// — respaldo —
let copyAt = 0; const paced = p => S.data.settings.motion && cdOn(S, 'burn') ? Math.min(p, (Date.now() - copyAt) / 1700) : p;
api.onCopy(p => { if (S.copying != null) set({ copying: Math.max(S.copying, paced(p)) }); });
const BAD = { inside: 'Elige una carpeta fuera de tu música', dest: 'No encuentro el disco de respaldo', space: 'No hay espacio suficiente', busy: 'Ya hay un respaldo en curso', fail: 'No se pudo respaldar' };
export async function pickBackup() { const r = await api.pickBackup(); if (!r) return false; if (r.error) { toast(BAD[r.error], null, 'alert'); return false; } setting({ backup: r.path }); set({ sameDisk: r.same }); await api.save(S.data); return true; }
export async function backup(keys) {
  if (S.copying != null) return; if (!S.data.roots.length) return; if (!S.data.settings.backup && !await pickBackup()) return;
  await api.save(S.data); set({ copying: 0 }); const at = copyAt = Date.now(), r = await api.backup(keys ? expand(keys) : null);
  if (!r.error && !r.cancelled && S.data.settings.motion && cdOn(S, 'burn')) { const w = n => new Promise(ok => setTimeout(ok, n)); while (Date.now() - at < 1700) { set({ copying: Math.max(S.copying, paced(1)) }); await w(40); } set({ copying: 1 }); await w(450); set({ copied: true }); await w(1500); } // que se alcance a ver el CD
  set({ copying: null, copied: false });
  if (r.error) return toast(BAD[r.error] || BAD.fail, null, 'alert'); if (r.cancelled) return toast('Cancelado');
  if (!r.failed) mut(d => ({ ...d, backed: { ...d.backed, ...(keys ? Object.fromEntries(keys.map(k => [k, at])) : { '*': at }) } }));
  toast(r.failed ? `${r.failed} sin copiar` : r.copied ? 'Respaldado' : 'Ya estaba al día', () => api.openBackup(), r.failed ? 'alert' : 'check', 'Ver');
}
export const backedAt = (d, k) => Math.max(d.backed?.[k] || 0, d.backed?.['*'] || 0);
