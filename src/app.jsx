import '@fontsource-variable/onest'; import '@fontsource-variable/martian-mono'; import '@fontsource-variable/outfit'; import '@fontsource-variable/unbounded'; import './styles.css';
import { memo, startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { AnimatePresence, MotionConfig, animate, motion, useMotionTemplate, useMotionValue, useSpring } from 'motion/react';
import { Btn, Cover, CoverTools, Disc, Editable, Icon, Menu, Tip, changeCover, colorsOf, folderCover, openMenu, shuffleCover, soft, spring } from './ui.jsx';
import { Cd, has3d, print, warm } from './cd.jsx'; import { Streak } from './streak.jsx'; import { Seg } from './seg.jsx';
import { pinVersion, applyUpdate, cdOn, endLaunch, rootKey, mergeSongs, splitSong, dawsOf, backup, pickBackup, span, DAWS, SETTINGS, STATUS, addFolder, addRoots, ago, api, audioOf, boot, bpmOf, folderOf, get, grouped, hideFolder, hideSongs, launch, mod, moveSongs, mut, nameOf, peaks, play, removeFolder, removeRoot, reorder, rescan, seek, set, setFolder, setSong, setting, sorted, step, stop, tailName, toast, touched, useS } from './store.js';

const DISC = ['var(--accent)', 'var(--on)'];
const LOOSE = { id: 'none', name: 'Sueltas', links: [] };
let trail = [];
const go = (view, open = null, keep) => { const s = get(); if (!keep && (s.view !== view || s.open !== open)) trail = [...trail.slice(-30), { view: s.view, open: s.open }]; set({ view, open, sel: [], menu: null, panel: null, daw: null, status: null, hold: false }); };
// retroceso: un paso atrás, siempre lo de más arriba primero
function back() {
  const s = get();
  if (s.menu) return set({ menu: null }); if (s.launch) return endLaunch(false); if (s.hold) return set({ hold: false });
  if (s.sheet) { if (s.sheet.type !== 'import') set({ sheet: null }); return; }
  if (s.panel) return set({ panel: null, sel: [] }); if (s.sel.length) return set({ sel: [] });
  if (s.view === 'streak' && s.day) return set({ day: null });
  while (trail.length) { const p = trail.pop(); if ((p.view !== s.view || p.open !== s.open) && (p.view !== 'folder' || p.open === 'none' || s.data.folders.some(f => f.id === p.open))) return go(p.view, p.open, true); }
  if (s.view !== 'folders') go('folders', null, true);
}
const visible = (st, list) => st.showHidden ? list : list.filter(s => !st.data.songs[s.key]?.hidden);

// ───────── menús ─────────
const moveItems = keys => { const st = get(); return [{ label: 'Nueva carpeta', icon: 'folderadd', run: () => addFolder(keys) }, ...st.data.folders.filter(f => !f.hidden).map(f => ({ label: f.name, cover: folderCover(st, f), run: () => moveSongs(keys, f.id) })), { label: 'Sueltas', dot: null, run: () => moveSongs(keys, 'none') }]; };
const statusItems = keys => STATUS.map(([label, c], i) => ({ label, dot: c, on: keys.length === 1 && (get().data.songs[keys[0]]?.status || 0) === i, run: () => setSong(keys, { status: i }) }));
function songMenu(e, song, opt) {
  const st = get(), keys = st.sel.includes(song.key) ? st.sel : [song.key], one = keys.length === 1, m = st.data.songs[song.key] || {};
  openMenu(e, [
    one && { label: 'Abrir', icon: 'open', run: () => launch(song) },
    one && song.versions.length > 1 && { label: 'Versiones', icon: 'layers', sub: () => song.versions.map((v, i) => ({ label: v.name, dot: i ? null : 'var(--accent)', run: () => launch(song, v) })) },
    one && song.versions.length > 1 && { label: 'Versión actual', icon: 'check', sub: () => [{ label: 'La más reciente', dot: null, on: !song.pinned, run: () => pinVersion(song.key, null) }, ...song.versions.map(v => ({ label: v.name, dot: null, on: song.pinned === v.path, run: () => pinVersion(song.key, v.path) }))] },
    one && !st.picking && { label: 'Seleccionar', icon: 'check', run: () => set({ sel: [song.key], picking: true, panel: null }) },
    one && { label: 'Renombrar', icon: 'edit', keys: ['F2'], run: () => set({ edit: song.key }) },
    { label: 'Estado', icon: 'status', sub: () => statusItems(keys) },
    { label: 'Mover a', icon: 'move', sub: () => moveItems(keys) },
    !one && { label: 'Unir como versiones', icon: 'layers', run: () => mergeSongs(keys) },
    one && song.members?.length > 1 && { label: 'Separar versiones', icon: 'layers', run: () => splitSong(song.key) },
    { label: m.fav ? 'Quitar favorita' : 'Favorita', icon: 'star', run: () => setSong(keys, { fav: !m.fav }) },
    { sep: 1 },
    { label: 'Respaldar', icon: 'backup', run: () => backup(keys) },
    one && { label: 'Ver en su carpeta', icon: 'reveal', run: () => api.reveal(song.versions[0].path) },
    { label: m.hidden ? 'Mostrar' : 'Ocultar', icon: m.hidden ? 'eye' : 'eyeoff', run: () => hideSongs(keys, !m.hidden) },
  ], opt);
}
const folderMenu = (e, f, opt) => openMenu(e, [
  { label: 'Abrir', icon: 'home', run: () => go('folder', f.id) },
  f.id !== 'none' && { label: 'Renombrar', icon: 'edit', run: () => set({ edit: f.id }) },
  f.id !== 'none' && { label: 'Portada', icon: 'image', sub: () => [{ label: 'Imagen', icon: 'image', run: () => changeCover('folder', f.id) }, { label: 'Otro diseño', icon: 'shuffle', run: () => shuffleCover('folder', f.id, f.seed) }] },
  { label: 'Respaldar', icon: 'backup', run: () => backup((grouped(get()).get(f.id) || []).map(s => s.key)) },
  f.id !== 'none' && { sep: 1 },
  f.id !== 'none' && { label: f.hidden ? 'Mostrar' : 'Ocultar', icon: f.hidden ? 'eye' : 'eyeoff', run: () => hideFolder(f.id, !f.hidden) },
  f.id !== 'none' && { label: 'Quitar de la app', icon: 'trash', danger: 1, run: () => removeFolder(f.id) },
], opt);
const plusMenu = e => openMenu(e, [
  { label: 'Añadir música', icon: 'musicadd', keys: [mod(), 'O'], run: () => addRoots() },
  { label: 'Nueva carpeta', icon: 'folderadd', keys: [mod(), 'N'], run: () => addFolder() },
  { label: 'Sorpréndeme', icon: 'dice', keys: [mod(), 'R'], run: surprise },
  { label: 'Respaldar todo', icon: 'backup', run: () => backup() },
  { label: 'Actualizar', icon: 'refresh', keys: ['F5'], run: () => rescan(true) },
], { anchor: e.currentTarget, nub: true });
function surprise() { const st = get(), all = visible({ ...st, showHidden: false }, st.songs).filter(s => !s.offline); if (all.length < 2) return; const old = all.filter(s => Date.now() - touched(st.data, s) > 30 * 864e5), from = old.length > 4 ? old : all; const pick = () => from[Math.random() * from.length | 0]; const reel = Array.from({ length: 16 }, pick); set({ sheet: { type: 'dice', id: Math.random(), reel }, panel: null }); }

// ───────── arrastre ─────────
const dx = dragVal(), dy = dragVal(); let justDragged = false;
function dragVal() { let v = 0; const f = new Set(); return { set: x => { v = x; f.forEach(g => g(x)); }, get: () => v, on: g => (f.add(g), () => f.delete(g)) }; }
// portada, nombre o algo ya elegido: se arrastra. Un hueco: se dibuja el recuadro
const grabs = t => { const st = get(), row = t.closest('.row'); return !!row && (!!t.closest('.rc,.nm>:first-child') || (st.picking && st.sel.includes(row.dataset.key))); };
function lasso(e) {
  const main = e.currentTarget, b = main.getBoundingClientRect();
  if (e.button || e.pointerType === 'touch' || !main.querySelector('.row') || e.target.closest('button,input,textarea,[contenteditable],.front,.slip') || get().hold || grabs(e.target) || e.clientX > b.x + main.clientWidth) return;
  const x0 = e.clientX, y0 = e.clientY + main.scrollTop, add = e.ctrlKey || e.metaKey || e.shiftKey, st0 = get(), keep = add && st0.picking ? st0.sel : []; let x = x0, y = e.clientY, box = null, raf = 0;
  const draw = () => {
    const y1 = Math.max(b.y, Math.min(b.bottom, y)) + main.scrollTop, L = Math.min(x0, x), R = Math.max(x0, x), T = Math.min(y0, y1), B = Math.max(y0, y1), t = Math.max(b.y, T - main.scrollTop), m = Math.min(b.bottom, B - main.scrollTop);
    Object.assign(box.style, { left: L + 'px', top: t + 'px', width: R - L + 'px', height: Math.max(0, m - t) + 'px' });
    const hit = []; for (const n of main.querySelectorAll('.row')) { const q = n.getBoundingClientRect(), a = q.y + main.scrollTop; if (a < B && a + q.height > T && q.x < R && q.right > L) hit.push(n.dataset.key); }
    const sel = [...new Set([...keep, ...hit])], old = get().sel; if (sel.length !== old.length || sel.some((k, i) => k !== old[i])) set({ sel, picking: true });
  };
  const loop = () => { const d = y < b.y + 46 ? y - b.y - 46 : y > b.bottom - 46 ? y - b.bottom + 46 : 0; if (d) { const was = main.scrollTop; main.scrollTop += Math.max(-22, Math.min(22, d * .35)); if (main.scrollTop !== was) draw(); } raf = requestAnimationFrame(loop); };
  const mv = ev => { x = ev.clientX; y = ev.clientY; if (!box) { if (Math.hypot(x - x0, y - e.clientY) < 6) return; box = document.createElement('div'); box.className = 'lasso'; document.body.append(box); set({ panel: null, menu: null, sel: keep, picking: true }); loop(); } draw(); };
  const end = () => { cancelAnimationFrame(raf); removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); removeEventListener('keydown', esc, true); if (!box) return; box.classList.add('bye'); const o = box; setTimeout(() => o.remove(), 180); box = null; justDragged = true; setTimeout(() => { justDragged = false; }, 0); };
  const esc = ev => { if (ev.key === 'Escape' && box) { ev.stopPropagation(); set({ sel: keep }); end(); } };
  addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end); addEventListener('keydown', esc, true);
}
function dragSongs(e, song) {
  if (e.button || e.ctrlKey || e.shiftKey || e.metaKey || e.target.closest('button,[contenteditable]') || !grabs(e.target)) return; const x0 = e.clientX, y0 = e.clientY; let on = false;
  const mv = ev => {
    if (!on) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return; on = true; const st = get(); dx.set(ev.clientX); dy.set(ev.clientY); set({ drag: { keys: st.sel.includes(song.key) ? st.sel : [song.key], song }, menu: null }); }
    dx.set(ev.clientX); dy.set(ev.clientY);
    const el = document.elementFromPoint(ev.clientX, ev.clientY), drop = el?.closest('[data-drop]')?.dataset.drop || null; let row = null, after = false;
    if (!drop && get().view === 'folder') { const r = el?.closest('[data-key]'); if (r?.classList.contains('row')) { row = r.dataset.key; const b = r.getBoundingClientRect(); after = ev.clientY > b.y + b.height / 2; } }
    const d = get().drag; if (d && (d.over !== drop || d.row !== row || d.after !== after)) set({ drag: { ...d, over: drop, row, after } });
  };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', esc, true); if (!on) return; justDragged = true; setTimeout(() => { justDragged = false; }, 0); const { drag: d } = get(); set({ drag: null }); if (!d) return; if (d.over === '+') addFolder(d.keys, true); else if (d.over) moveSongs(d.keys, d.over); else if (d.row && !d.keys.includes(d.row)) reorder(d.keys, d.row, d.after, curList); };
  const cancel = () => { set({ drag: null }); up(); }, esc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); cancel(); } };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', esc, true);
}
let curList = [];
function Ghost() {
  const st = useS(s => s), d = st.drag, x = useMotionValue(0), y = useMotionValue(0), sx = useSpring(x, { stiffness: 900, damping: 50 }), sy = useSpring(y, { stiffness: 900, damping: 50 });
  useEffect(() => { const a = dx.on(v => x.set(v)), b = dy.on(v => y.set(v)); return () => { a(); b(); }; }, []);
  useLayoutEffect(() => { if (d) { x.jump(dx.get()); y.jump(dy.get()); sx.jump(dx.get()); sy.jump(dy.get()); } }, [!!d]);
  return <AnimatePresence>{d && <motion.div className="ghost" style={{ x: sx, y: sy }}><motion.div initial={{ scale: .6, rotate: 0, opacity: 0 }} animate={{ scale: d.over ? .78 : 1, rotate: -3, opacity: 1 }} exit={{ scale: .2, opacity: 0, transition: { duration: .16 } }} transition={spring}><span>{nameOf(st.data, d.song)}</span>{d.keys.length > 1 && <b>{d.keys.length}</b>}</motion.div></motion.div>}</AnimatePresence>;
}

// ───────── carpetas ─────────
// se levanta hacia ti y se inclina siguiendo el cursor
function Tilt({ off, children }) {
  const q = { stiffness: 260, damping: 22, mass: .6 }, rx = useSpring(0, q), ry = useSpring(0, q), z = useSpring(1, { stiffness: 300, damping: 20 }), up = useSpring(0, { stiffness: 300, damping: 20 }), ref = useRef(), tf = useMotionTemplate`perspective(820px) translateY(${up}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${z})`;
  const out = () => { rx.set(0); ry.set(0); z.set(1); up.set(0); }; useEffect(() => { if (off) out(); }, [off]);
  return <motion.div ref={ref} className="stack" style={{ transform: tf }} onPointerMove={e => { if (off || e.pointerType === 'touch') return; const b = ref.current.parentElement.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - b.x) / b.width)), y = Math.max(0, Math.min(1, (e.clientY - b.y) / (b.width * 1.1))); ry.set((x - .5) * 30); rx.set((.5 - y) * 24); z.set(1.06); up.set(-9); ref.current.style.setProperty('--gx', x * 100 + '%'); ref.current.style.setProperty('--gy', y * 100 + '%'); }} onPointerLeave={out}>{children}</motion.div>;
}
const FolderCard = memo(function FolderCard({ f, songs, i }) {
  const st = useS(s => s), c = folderCover(st, f), r = st.data.settings.radius * .4, [over, setOver] = useState(false);
  const down = e => { // reordenar arrastrando
    if (e.button || f.id === 'none' || e.target.closest('button,[contenteditable]')) return; const x0 = e.clientX, y0 = e.clientY; let on = false, last = 0;
    let px = 0, py = 0, tm;
    const place = () => { clearTimeout(tm); const id = document.elementsFromPoint(px, py).map(n => n.closest('[data-folder]')?.dataset.folder).find(q => q && q !== f.id && q !== 'none'); if (!id) return; const w = 260 - (Date.now() - last); if (w > 0) { tm = setTimeout(place, w); return; } last = Date.now(); mut(d => { const a = [...d.folders], fr = a.findIndex(q => q.id === f.id), to = a.findIndex(q => q.id === id); if (fr < 0 || to < 0) return d; a.splice(to, 0, a.splice(fr, 1)[0]); return { ...d, folders: a }; }); };
    const mv = ev => { px = ev.clientX; py = ev.clientY; if (!on) { if (Math.hypot(px - x0, py - y0) < 8) return; on = true; set({ dragF: f.id }); } place(); };
    const up = () => { clearTimeout(tm); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (on) { justDragged = true; setTimeout(() => { justDragged = false; }, 0); set({ dragF: null }); } };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  };
  const drop = async e => { const file = [...e.dataTransfer.files].find(x => x.type.startsWith('image/')); setOver(false); if (file && f.id !== 'none') { e.preventDefault(); e.stopPropagation(); const n = await api.importImage(api.pathOf(file)); if (n) setFolder(f.id, { cover: n }); } };
  return <motion.article layout="position" className={'fcard' + (f.hidden ? ' hid' : '') + (st.dragF === f.id ? ' held' : '') + (over ? ' over' : '')} data-folder={f.id} tabIndex={0} initial={{ opacity: 0, y: 26, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: .86, transition: { duration: .2 } }} transition={{ ...soft, delay: Math.min(i, 12) * .03, layout: spring }}
    whileTap={{ scale: .97 }} onPointerDown={down} onClick={() => !justDragged && go('folder', f.id)} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) go('folder', f.id); }} onContextMenu={e => folderMenu(e, f)} onDragOver={e => { if ([...e.dataTransfer.items].some(x => x.type.startsWith('image/'))) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={drop}>
    <Tilt off={!st.data.settings.motion || !!st.dragF}>
      {[1, 0].map(n => <div key={n} className={'peek p' + n} style={{ borderRadius: r }}><div className="cover blank" style={{ borderRadius: r, background: c.img ? undefined : colorsOf(c)[n + 1] }} /></div>)}
      <div className="lift"><motion.div layoutId={'f-' + f.id} className="front" style={{ borderRadius: r }} transition={soft}><Cover c={c} style={{ borderRadius: r }}><i className="glare" /></Cover>{f.id !== 'none' && <CoverTools kind="folder" id={f.id} seed={f.seed} />}</motion.div></div>
    </Tilt>
    <footer><Editable value={f.name} edit={st.edit === f.id} onDone={() => set({ edit: null })} onSave={name => setFolder(f.id, { name })} /><small>{songs.length}</small></footer>
  </motion.article>;
});
function Folders() {
  const st = useS(s => s), g = grouped(st), list = st.data.folders.filter(f => st.showHidden || !f.hidden), loose = visible(st, g.get('none'));
  const all = loose.length ? [...list, LOOSE] : list;
  return <><Head title="Carpetas" n={list.length} hidden={st.data.folders.filter(f => f.hidden).length} />
    <div className="grid"><AnimatePresence mode="popLayout">{all.map((f, i) => <FolderCard key={f.id} f={f} i={i} songs={visible(st, g.get(f.id) || [])} />)}</AnimatePresence></div></>;
}

// ───────── lista ─────────
const Row = memo(function Row({ s, i, m, name, sel, active, edit, playing, hasAudio, line, list }) {
  const ref = useRef();
  // varias a la vez: casilla, Ctrl o Mayús. Mientras hay algo elegido, un clic normal también suma o quita
  const pick = e => { const st = get(), had = st.sel, L = list.current.map(q => q.key), base = { picking: true, panel: null }; if (e.shiftKey && had.length) { const a = L.indexOf(had.at(-1)), b = L.indexOf(s.key); return set({ ...base, sel: [...new Set([...had, ...L.slice(Math.min(a, b), Math.max(a, b) + 1)])] }); } set({ ...base, sel: had.includes(s.key) && (st.picking || had.length > 1) ? had.filter(k => k !== s.key) : [...new Set([...had, s.key])] }); };
  const click = e => { if (justDragged) return; const st = get(); if (e.ctrlKey || e.metaKey || e.shiftKey || (st.picking && st.sel.length)) return pick(e); set({ sel: [s.key], picking: false, panel: { type: 'song', key: s.key } }); };
  return <div ref={ref} className={'row' + (sel ? ' sel' : '') + (active ? ' act' : '') + (m?.hidden ? ' hid' : '') + (s.offline ? ' off' : '') + (line ? ' line-' + line : '')} data-key={s.key} style={{ '--i': Math.min(i, 18) }} tabIndex={0} onPointerDown={e => dragSongs(e, s)} onClick={click} onDoubleClick={e => { if (!e.target.closest('button') && !(get().picking && get().sel.length)) launch(s, null, ref.current); }} onContextMenu={e => songMenu(e, s)}
    onKeyDown={e => { if (e.target !== e.currentTarget) return; if (e.key === 'Enter') launch(s, null, ref.current); if (e.key === 'ArrowDown') { e.preventDefault(); e.currentTarget.nextSibling?.focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); e.currentTarget.previousSibling?.focus(); } }}>
    <button className="num ck" role="checkbox" aria-checked={sel} aria-label="Seleccionar" onClick={e => { e.stopPropagation(); pick(e); }}><span>{i + 1}</span><i>{sel && <Icon n="check" s={13} w={2.6} />}</i></button>
    <div className="rc">{hasAudio && <button className={'pl' + (playing ? ' on' : '')} aria-label="Escuchar" onClick={e => { e.stopPropagation(); play(s, list.current); }} onDoubleClick={e => e.stopPropagation()}>{playing ? <span className="eq"><i /><i /><i /></span> : <Icon n="play" s={16} fill />}</button>}</div>
    <div className="nm"><Editable value={name} edit={edit} reset onDone={() => set({ edit: null })} onSave={v => setSong(s.key, { name: v || undefined })} />{m?.fav && <Icon n="star" s={13} fill />}{s.versions.length > 1 && <small className="ver">{s.versions.length}</small>}</div>
    <span className="daw">{DAWS[s.daw]}</span><span className="bpm">{bpmOf(s) ? Math.round(bpmOf(s)) : ''}</span>
    <span className="st">{m?.status ? <Tip label={STATUS[m.status][0]}><em className="dot" style={{ '--c': STATUS[m.status][1] }} /></Tip> : null}</span><span className="dt">{ago(Math.max(s.mtime, m?.opened || 0))}</span>
    <span className="ra"><button className="go" onClick={e => { e.stopPropagation(); launch(s, null, ref.current); }}>Abrir<Icon n="open" s={15} /></button></span>
  </div>;
});
function List({ songs }) {
  const st = useS(s => s), ref = useRef(songs); ref.current = songs; curList = songs; const d = st.drag, [lim, setLim] = useState(60);
  useEffect(() => { if (lim >= songs.length) return; const t = requestIdleCallback(() => startTransition(() => setLim(lim + 150)), { timeout: 400 }); return () => cancelIdleCallback(t); }, [lim, songs.length]); // listas enormes: por tandas
  return <div className={'list' + (st.picking && st.sel.length ? ' picking' : '')}>{songs.slice(0, lim).map((s, i) => { const m = st.data.songs[s.key]; return <Row key={s.key} s={s} i={i} list={ref} m={m} name={nameOf(st.data, s)} sel={st.picking && st.sel.includes(s.key)} active={st.panel?.key === s.key} edit={st.edit === s.key} hasAudio={!!audioOf(st.data, s)} playing={st.player?.key === s.key && st.player.on} line={d?.row === s.key && !d.keys.includes(s.key) ? (d.after ? 'b' : 't') : null} />; })}</div>;
}

const SORTS = { recent: 'Reciente', name: 'Nombre', bpm: 'BPM', status: 'Estado', manual: 'Manual' };
const SortBtn = ({ value, onPick, manual }) => <Btn i="sort" tip="Ordenar" side="bottom" onClick={e => openMenu(e, Object.entries(SORTS).filter(([k]) => manual || k !== 'manual').map(([k, label]) => ({ label, dot: k === value ? 'var(--accent)' : null, run: () => onPick(k) })), { anchor: e.currentTarget })} />;
const EyeBtn = ({ n }) => { const on = useS(s => s.showHidden); return n || on ? <Btn i={on ? 'eye' : 'eyeoff'} className={on ? 'lit' : ''} tip={on ? 'Dejar de ver ocultas' : 'Ver ocultas'} side="bottom" onClick={() => set({ showHidden: !on })} /> : null; };
function Head({ title, n, hidden, children }) {
  const top = useRef(); useGone(top);
  return <header className="head" ref={top}><h1>{title}{n > 0 && <sup>{n}</sup>}</h1><div className="tools"><button className="find" onClick={() => set({ sheet: { type: 'search' } })}><Icon n="search" s={16} /><span>Buscar</span><kbd><b>{mod()}</b><b>K</b></kbd></button>{children}<EyeBtn n={hidden} /></div></header>;
}
function Filters({ songs }) {
  const st = useS(s => s), daws = [...new Set(songs.map(s => s.daw))], stats = [...new Set(songs.map(s => st.data.songs[s.key]?.status || 0))].filter(Boolean).sort();
  if (daws.length < 2 && !stats.length) return null;
  return <div className="filters">{daws.length > 1 && daws.map(d => <button key={d} className={st.daw === d ? 'on' : ''} onClick={() => set({ daw: st.daw === d ? null : d })}>{DAWS[d]}</button>)}{stats.map(i => <button key={i} className={st.status === i ? 'on' : ''} onClick={() => set({ status: st.status === i ? null : i })}><em className="dot" style={{ '--c': STATUS[i][1] }} />{STATUS[i][0]}</button>)}</div>;
}
function Songs({ fav }) {
  const st = useS(s => s), pool = fav ? st.songs.filter(s => st.data.songs[s.key]?.fav) : st.songs, vis = visible(st, pool);
  const list = useMemo(() => sorted(st.data, vis.filter(s => (!st.daw || dawsOf(s).includes(st.daw)) && (!st.status || st.data.songs[s.key]?.status === st.status)), st.sort), [st.data, st.songs, st.daw, st.status, st.sort, st.showHidden, fav]);
  return <><Head title={fav ? 'Favoritas' : 'Canciones'} n={vis.length} hidden={pool.length - visible({ ...st, showHidden: false }, pool).length}><SortBtn value={st.sort} onPick={sort => set({ sort })} /></Head><Filters songs={vis} />{vis.length ? <List songs={list} /> : <Void icon={fav ? 'star' : 'songs'} />}</>;
}
const Void = ({ icon }) => <motion.div className="void" initial={{ opacity: 0, scale: .8 }} animate={{ opacity: 1, scale: 1 }} transition={soft}><Icon n={icon} s={44} w={1} /></motion.div>;
// el CD sube desde abajo en grande, gira y se guarda detrás de la portada
function Entrance({ still, held, children }) {
  const ref = useRef(), run = useRef(), first = useRef(true);
  const spot = () => { const n = ref.current, al = n.parentElement, b = al.getBoundingClientRect(), k = b.width / al.offsetWidth, big = Math.min(2.45, innerHeight * .62 / al.offsetWidth) / k; return { n, end: al.offsetWidth * .34, big, k, b, x: (innerWidth / 2 - b.x - b.width / 2) / k, y: (innerHeight * .5 - b.y - b.height / 2) / k }; };
  useLayoutEffect(() => {
    const { n, end, big, b, x, y } = spot(); if (still) { run.current = animate(n, { x: end, y: 0, scale: 1 }, { duration: 0 }); return; }
    const low = innerHeight - b.y + b.width * big * .3;
    run.current = animate(n, { x: [x, x, x, end], y: [low, y, y - 6, 0], scale: [big * .8, big, big, 1] }, { duration: 2.3, times: [0, .32, .64, 1], ease: [[.16, 1, .3, 1], 'linear', [.7, 0, .16, 1]] }); return () => run.current.stop();
  }, []);
  useEffect(() => {
    if (first.current) { first.current = false; return; } run.current?.stop(); const { n, end, big, x, y } = spot();
    run.current = held ? animate(n, { x, y, scale: big }, still ? { duration: 0 } : { type: 'spring', stiffness: 150, damping: 19 }) : animate(n, { x: end, y: 0, scale: 1 }, still ? { duration: 0 } : { duration: .62, ease: [.6, 0, .16, 1] });
  }, [held]);
  return <div className={'slip' + (held ? ' held' : '')} ref={ref}>{children}</div>;
}
// clic en el CD: sale a tu mano. Se gira arrastrando; un clic suelto lo guarda
function useHold(top) {
  const held = useS(s => s.hold), G = useRef({ held: false, down: false, dx: 0, dy: 0 }).current; G.held = held;
  useEffect(() => { if (!held) return; const main = top.current.closest('main'), t0 = performance.now(); let far = 0, x = 0, y = 0; main.classList.add('holding');
    const dn = e => { if (e.button) return; e.preventDefault(); G.down = true; far = 0; x = e.clientX; y = e.clientY; main.classList.add('grabbing'); }, mv = e => { if (!G.down) return; G.dx += e.clientX - x; G.dy += e.clientY - y; far += Math.abs(e.clientX - x) + Math.abs(e.clientY - y); x = e.clientX; y = e.clientY; };
    const up = () => { if (!G.down) return; G.down = false; main.classList.remove('grabbing'); if (far < 6 && performance.now() - t0 > 250) { G.off = performance.now(); set({ hold: false }); } };
    main.addEventListener('pointerdown', dn); addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    return () => { G.down = false; main.classList.remove('holding', 'grabbing'); main.removeEventListener('pointerdown', dn); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; }, [held]);
  return [held, G];
}
// la cabecera se queda fija y se encoge al bajar: --k va de 0 a 1
const shrink = m => { const h = m.querySelector('.fhead,.head'); if (!h) return; const t = parseFloat(getComputedStyle(h).getPropertyValue('--gone')) || 1; m.style.setProperty('--k', Math.min(1, m.scrollTop / t).toFixed(4)); m.classList.toggle('low', m.scrollTop > 2); };
function useGone(ref) { useLayoutEffect(() => { const h = ref.current, f = () => { const t = h.querySelector('h1').offsetHeight, full = h.offsetHeight, keep = h.classList.contains('fhead') ? Math.max(100, t * .46 + 58) : 62; h.style.setProperty('--gone', Math.max(1, full - keep) + 'px'); shrink(h.closest('main')); }; const ro = new ResizeObserver(f); ro.observe(h); f(); return () => ro.disconnect(); }, []); }
function FolderView({ id }) {
  const top = useRef(); useGone(top); const [held, G] = useHold(top);
  const st = useS(s => s), f = st.data.folders.find(q => q.id === id) || LOOSE, pool = grouped(st).get(id) || [], r = st.data.settings.radius * .4, sort = f.sort || (id === 'none' ? st.sort : 'recent'), vis = visible(st, pool);
  const list = useMemo(() => sorted(st.data, vis, sort), [st.data, st.songs, sort, st.showHidden, id]), c = folderCover(st, f), aud = list.filter(s => audioOf(st.data, s)), hrs = Math.round(list.reduce((a, s) => a + (s.versions[0].meta?.hours || 0), 0)), on = st.player?.on && list.some(s => s.key === st.player.key);
  return <><div className="fhead" ref={top}><div className="album">{cdOn(st, 'folder') && <Entrance still={!st.data.settings.motion} held={held}>{has3d() ? <div className="hand" data-hold="" onClick={() => !held && !(performance.now() - G.off < 300) && set({ hold: true, menu: null, panel: null, sel: [] })}><Cd mode="folder" big grab={G} art={id === 'none' ? null : c} color={accentHex(st)} on={on} still={!st.data.settings.motion && !held} /></div> : <Disc colors={colorsOf(c)} on={on} />}</Entrance>}
      <motion.div layoutId={'f-' + f.id} className="front" style={{ borderRadius: r }} transition={soft} onContextMenu={e => folderMenu(e, f)}><Cover c={c} style={{ borderRadius: r }} />{id !== 'none' && <CoverTools kind="folder" id={id} seed={f.seed} />}</motion.div></div>
      <motion.div className={'ft' + (cdOn(st, 'folder') ? '' : ' nocd')} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ ...soft, delay: .08 }}><h1>{id === 'none' ? f.name : <Editable value={f.name} click edit={st.edit === id} onDone={() => set({ edit: null })} onSave={name => setFolder(id, { name })} />}</h1>
        <div className="fmeta"><span>{list.length} {list.length === 1 ? 'canción' : 'canciones'}{hrs > 1 ? ` · ${hrs} h` : ''}</span></div>
        <div className="tools"><Btn i="back" tip="Volver" k="Retroceso" side="bottom" onClick={() => go('folders')} />{aud.length > 0 && <Btn i={on ? 'pause' : 'play'} fill tip="Escuchar" side="bottom" onClick={() => on ? play(st.songs.find(s => s.key === st.player.key)) : play(aud[0], list)} />}<SortBtn manual value={sort} onPick={k => id === 'none' ? set({ sort: k }) : setFolder(id, { sort: k })} /><EyeBtn n={pool.length - visible({ ...st, showHidden: false }, pool).length} />{id !== 'none' && <Btn i="more" aria-label="Más" onClick={e => folderMenu(e, f, { anchor: e.currentTarget })} />}</div></motion.div></div>
    {held && <div className="hscrim" />}{list.length ? <List songs={list} /> : <Void icon="songs" />}</>;
}

// ───────── dock ─────────
const TABS = [['folders', 'home', 'Carpetas'], ['songs', 'songs', 'Canciones'], ['favs', 'star', 'Favoritas'], ['streak', 'beat', 'Ritmo']];
function Dock() {
  const st = useS(s => s), tab = st.view === 'folder' ? 'folders' : st.view, dragging = !!st.drag, set_ = st.panel?.type === 'settings', plusOn = st.menu?.nub;
  const drag = dragging && st.data.folders.filter(f => !f.hidden);
  return <div className="dockw"><AnimatePresence mode="popLayout" initial={false}>{dragging
    ? <motion.div key="tray" className="tray glass" initial={{ y: 60, opacity: 0, scale: .9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 60, opacity: 0, scale: .9 }} transition={spring}>
        {[...drag.map(f => [f.id, f.name, folderCover(st, f)]), ['none', 'Sueltas', null], ['+', 'Nueva', null]].map(([id, name, c]) => <motion.div key={id} data-drop={id} className={'slot' + (st.drag.over === id ? ' on' : '')} animate={{ scale: st.drag.over === id ? 1.18 : 1, y: st.drag.over === id ? -8 : 0 }} transition={spring}>{c ? <Cover c={c} /> : <div className="cover ph"><Icon n={id === '+' ? 'plus' : 'songs'} /></div>}{st.drag.over === id && <span>{name}</span>}</motion.div>)}</motion.div>
    : st.picking && st.sel.length ? <motion.div key="picks" className="picks glass" initial={{ y: 60, opacity: 0, scale: .92 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 60, opacity: 0, scale: .92 }} transition={spring}>
        <Btn i="close" s={16} aria-label="Quitar selección" onClick={() => set({ sel: [], picking: false })} /><b><motion.span key={st.sel.length} initial={{ y: 9, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={spring}>{st.sel.length}</motion.span></b>
        <button className="open" onClick={e => openMenu(e, moveItems(st.sel), { anchor: e.currentTarget, nub: true })}><Icon n="move" s={17} />Mover</button>{st.sel.length > 1 && <Tip label="Como versiones de una misma canción"><button className="open alt" onClick={() => mergeSongs(st.sel)}><Icon n="layers" s={17} />Unir</button></Tip>}
        <Btn i="star" tip="Favoritas" onClick={() => setSong(st.sel, { fav: !st.sel.every(k => st.data.songs[k]?.fav) })} /><Btn i="status" tip="Estado" onClick={e => openMenu(e, statusItems(st.sel), { anchor: e.currentTarget, nub: true })} /><Btn i="backup" tip="Respaldar" onClick={() => backup(st.sel)} /><Btn i="eyeoff" tip="Ocultar" onClick={() => hideSongs(st.sel, true)} /></motion.div>
    : <motion.div key="dock" className="dockrow" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} transition={spring}>
        <AnimatePresence>{st.player && <Player key="p" />}</AnimatePresence>
        <motion.nav layout className="dock glass" style={{ borderRadius: 99 }} transition={spring}>{TABS.map(([v, i, label]) => <Tab key={v} on={tab === v} i={i} label={label} onClick={() => go(v)} />)}<i className="sep" /><Tab on={set_} i="gear" label="Ajustes" soft onClick={() => set({ panel: set_ ? null : { type: 'settings' }, sel: [] })} /></motion.nav>
        <motion.button layout className="plus" aria-label="Añadir" whileHover={{ scale: 1.06 }} whileTap={{ scale: .88 }} transition={spring} onClick={plusMenu}><motion.span animate={{ rotate: plusOn ? 135 : 0 }} transition={soft}><Icon n="plus" s={22} w={2} /></motion.span></motion.button>
      </motion.div>}</AnimatePresence></div>;
}
const Tab = ({ on, i, label, onClick, soft: s }) => { const b = <motion.button layout className={'tab' + (on ? ' on' : '')} aria-label={label} onClick={onClick} whileTap={{ scale: .92 }} transition={spring} style={{ borderRadius: 99 }}>{on && <motion.i className="pill" layoutId={s ? 'pill-s' : 'pill'} transition={spring} style={{ borderRadius: 99 }} />}<motion.span layout="position" className="ti"><Icon n={i} s={20} fill={on && !s && i !== 'songs' && i !== 'beat'} /></motion.span><AnimatePresence initial={false}>{on && !s && <motion.span layout="position" className="tl" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: .05 } }}>{label}</motion.span>}</AnimatePresence></motion.button>; return on ? b : <Tip label={label}>{b}</Tip>; };
function Player() {
  const st = useS(s => s), p = st.player, s = st.songs.find(q => q.key === p?.key); if (!s) return null; const f = p.dur ? p.t / p.dur : 0;
  return <motion.div layout className="player glass" style={{ borderRadius: 99 }} initial={{ width: 0, opacity: 0, scale: .8 }} animate={{ width: 'auto', opacity: 1, scale: 1 }} exit={{ width: 0, opacity: 0, scale: .8 }} transition={spring}>
    <button className="pd" aria-label={p.on ? 'Pausar' : 'Seguir'} onClick={() => play(s)}><Disc colors={DISC} on={p.on}><span><Icon n={p.on ? 'pause' : 'play'} s={14} fill /></span></Disc></button>
    <div className="pi" onClick={() => set({ panel: { type: 'song', key: s.key } })}><span>{nameOf(st.data, s)}</span><div className="bar" onClick={e => { e.stopPropagation(); const b = e.currentTarget.getBoundingClientRect(); seek((e.clientX - b.x) / b.width); }}><i style={{ transform: `scaleX(${f})` }} /></div></div>
    <button className="px" aria-label="Cerrar" onClick={stop}><Icon n="close" s={14} /></button></motion.div>;
}

// ───────── panel lateral ─────────
function Panel() {
  const p = useS(s => s.panel);
  return <AnimatePresence>{p && <motion.aside key={p.type} className="panel glass" initial={{ x: 380, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 380, opacity: 0, transition: { duration: .22, ease: [.4, 0, 1, 1] } }} transition={soft}><Btn i="close" className="pclose" aria-label="Cerrar" onClick={() => set({ panel: null, sel: [] })} />{p.type === 'song' ? <SongPanel k={p.key} /> : <Settings />}</motion.aside>}</AnimatePresence>;
}
function Wave({ s, src }) {
  const p = useS(q => q.player), [pk, setPk] = useState(null), on = p?.key === s.key, f = on && p.dur ? p.t / p.dur : 0;
  useEffect(() => { let ok = 1; setPk(null); peaks(src).then(r => ok && setPk(r || [])); return () => { ok = 0; }; }, [src]);
  const n = 72, a = pk?.length ? pk : Array(n).fill(.08);
  return <div className="wave"><Btn i={on && p.on ? 'pause' : 'play'} fill aria-label="Escuchar" onClick={() => play(s)} /><div className="bars" onClick={e => { const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX - b.x) / b.width; if (!on) { play(s); setTimeout(() => seek(x), 180); } else seek(x); }}>{a.map((v, i) => <i key={i} className={i / n < f ? 'on' : ''} style={{ height: `${Math.max(6, v * 100)}%`, transitionDelay: i * 5 + 'ms' }} />)}</div></div>;
}
function SongPanel({ k }) {
  const st = useS(s => s), s = st.songs.find(q => q.key === k), [plug, setPlug] = useState(false), [flip, setFlip] = useState(null); useEffect(() => { setPlug(false); }, [k]);
  if (!s) return null; const m = st.data.songs[k] || {}, v = s.versions[0], t = v.meta || {}, logged = Object.values(st.data.log).reduce((a, o) => a + Object.entries(o).reduce((x, [q, n]) => x + (rootKey(st.data.merged, q) === k ? Math.max(0, n) : 0), 0), 0), src = audioOf(st.data, s), on = st.player?.key === k && st.player.on, tr = t.tracks ? `${t.tracks} ${s.daw === 'fl' ? 'canales' : t.tracks === 1 ? 'pista' : 'pistas'}` : null;
  return <AnimatePresence mode="wait" initial={false}><motion.div key={k} className="sp scroll" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: .08 } }} transition={spring}>
    <h2><Editable value={nameOf(st.data, s)} click reset onSave={x => setSong(k, { name: x || undefined })} /></h2>
    <div className="facts">{[t.app || DAWS[s.daw], t.bpm && t.bpm + ' bpm', tr, t.hours >= 1 && Math.round(t.hours) + ' h', !(t.hours >= 1) && logged >= 60 && span(logged)].filter(Boolean).map(x => <span key={x}>{x}</span>)}</div>
    <div className="acts"><motion.button className="open" whileTap={{ scale: .96 }} onClick={() => launch(s)}>Abrir<Icon n="open" s={18} w={2} /></motion.button><Btn i="star" className={m.fav ? 'fav' : ''} fill={m.fav} tip="Favorita" onClick={() => setSong(k, { fav: !m.fav })} /><Btn i="reveal" tip="Ver en su carpeta" onClick={() => api.reveal(v.path)} /><Btn i="more" aria-label="Más" onClick={e => songMenu(e, s, { anchor: e.currentTarget })} /></div>
    <div className="steps">{STATUS.slice(1).map(([l, col], i) => { const a = m.status === i + 1; return <motion.button layout key={l} className={a ? 'on' : ''} style={{ '--c': col, borderRadius: 99 }} aria-label={l} title={a ? undefined : l} onClick={() => setSong(k, { status: a ? 0 : i + 1 })} transition={spring}><motion.em layout className="dot" />{a && <motion.span layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{l}</motion.span>}</motion.button>; })}</div>
    {src ? <Wave s={s} src={src} /> : <button className="ghostbtn" onClick={async () => { const a = await api.pickAudio(s.dir); if (a) setSong(k, { audio: a }); }}><Icon n="audio" s={16} />Elegir audio</button>}
    <textarea placeholder="Notas" spellCheck={false} value={m.notes || ''} rows={Math.min(8, Math.max(2, (m.notes || '').split('\n').length))} onChange={e => setSong(k, { notes: e.target.value })} />
    {s.versions.length > 1 && <section><h3>Versiones</h3><AnimatePresence initial={false}>{s.versions.map((x, i) => <motion.div layout key={x.path} className="vw" exit={{ opacity: 0, x: 30 }} transition={spring}><Tip label={!i ? (s.pinned ? 'Volver a usar la más reciente' : 'Actual') : 'Usar como actual'}><button className={'vpin' + (i ? '' : ' on')} role="radio" aria-checked={!i} aria-label={'Usar ' + x.name} onClick={() => i ? pinVersion(k, x.path) : s.pinned && pinVersion(k, null)}><i>{!i && <motion.em layoutId={'pin-' + k} transition={spring} />}</i></button></Tip><button className={'vrow' + (i ? '' : ' cur')} onClick={() => launch(s, x)}><span>{x.name}</span><small>{s.daws?.length > 1 ? DAWS[x.daw] + ' · ' : ''}{ago(x.mtime)}</small><Icon n="open" s={14} /></button>{x.from && x.from !== k && <Btn i="close" s={13} tip="Separar" onClick={() => splitSong(k, x.from)} />}</motion.div>)}</AnimatePresence></section>}
    {t.plugins?.length > 0 && <section><h3><button onClick={() => setPlug(!plug)}>Plugins<sup>{t.plugins.length}</sup></button></h3><AnimatePresence initial={false}>{plug && <motion.div className="chips" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={soft}>{t.plugins.map(x => <span key={x}>{x}</span>)}</motion.div>}</AnimatePresence></section>}
  </motion.div></AnimatePresence>;
}

// ───────── ajustes ─────────
export const TONES = { niebla: ['#E9EBEF', '#D9DBE1', '#F8F9FB', '#15161A', '#17181C', '#111215', '#212329', '#F0F1F4'], papel: ['#FFFFFF', '#F6F6F6', '#FFFFFF', '#0C0C0C', '#0B0B0B', '#050505', '#181818', '#F7F7F7'], hueso: ['#EFECE5', '#E3DFD5', '#FBF9F4', '#1D1A15', '#1A1815', '#13110F', '#26231F', '#F3EEE5'], salvia: ['#E4EAE2', '#D3DCD1', '#F6F9F5', '#141A15', '#141916', '#0E120F', '#1E2520', '#EBF2EC'], lila: ['#EAE7F1', '#DAD6E6', '#FAF8FD', '#17141F', '#17141F', '#100E17', '#231F2F', '#F1EEF8'] };
const ACCENTS = ['#FF3B30', '#FF7A1A', '#C9F24B', '#22B573', '#2450FF', '#8D7BFF', '#FF7AC0', 'ink'];
const FONTS = { onest: ["'Onest Variable'", 600, '-.045em', 1], redonda: ["'Outfit Variable'", 500, '-.04em', 1.04], ancha: ["'Unbounded Variable'", 500, '-.05em', .78], mono: ["'Martian Mono Variable'", 500, '-.08em', .78] };
const accentHex = st => { const a = st.data.settings.accent; return a === 'ink' ? (isDark(st.data.settings) ? '#e9eaee' : '#1b1c20') : a; };
const isDark = s => s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
function applyTheme(s) {
  const d = isDark(s), T = TONES[s.tone] || TONES.niebla, [a, b, su, ink] = d ? T.slice(4) : T, ac = s.accent === 'ink' ? ink : s.accent, F = FONTS[s.font] || FONTS.onest, R = document.documentElement, v = { '--bg': a, '--bg2': b, '--surface': su, '--ink': ink, '--accent': ac, '--on': lum(ac) > .36 ? '#111' : '#fff', '--r': s.radius + 'px', '--pill': s.radius === 0 ? '0px' : s.radius * 3 + 'px', '--card': s.card + 'px', '--tf': F[0], '--tw': F[1], '--tl': F[2], '--ts': F[3] };
  for (const k in v) R.style.setProperty(k, v[k]); R.dataset.theme = d ? 'dark' : 'light'; R.classList.toggle('still', !s.motion); R.classList.toggle('sq', s.radius === 0); api.zoom(s.zoom);
}
function reveal(e, p) { // el tema nuevo se abre en círculo desde donde haces clic
  const { clientX: x, clientY: y } = e, st = get().data.settings; if (!st.motion || !document.startViewTransition || isDark(st) === isDark({ ...st, ...p })) return setting(p);
  const t = document.startViewTransition(() => flushSync(() => setting(p))); t.ready.then(() => { const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)); document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 620, easing: 'cubic-bezier(.65,0,.2,1)', pseudoElement: '::view-transition-new(root)' }); });
}
const Slide = ({ min, max, step: q = 1, value, onChange, label }) => <input type="range" aria-label={label} min={min} max={max} step={q} value={value} style={{ '--p': (value - min) / (max - min) }} onChange={e => onChange(+e.target.value)} />;
const Sw = ({ on, onClick, label }) => <button role="switch" aria-checked={on} aria-label={label} className={'sw' + (on ? ' on' : '')} onClick={onClick}><motion.i layout transition={spring} /></button>;
const AutoStart = () => { const [on, setOn] = useState(null); useEffect(() => { api.autostart().then(setOn); }, []); return <div className="line"><Tip label="Escondida junto al reloj, para contar tu tiempo"><label>{get().platform === 'win32' ? 'Abrir con Windows' : 'Abrir al encender'}</label></Tip><Sw label="Abrir al encender" on={!!on} onClick={async () => { const want = !on; setOn(want); const got = await api.autostart(want); setOn(got); if (got !== want) toast('Windows no lo permitió', null, 'alert'); }} /></div>; };
const UPD = { latest: 'Al día', offline: 'Sin conexión', installer: 'Pide el instalador nuevo', invalid: 'Descartada', dev: 'Al día' };
const Updates = () => { const st = useS(s => s), [r, setR] = useState(null), busy = r === 1; return <button className="ghostbtn dim" onClick={async () => { if (st.update) return applyUpdate(); if (busy) return; setR(1); const x = await api.checkUpdate(); setR(x.state); }}><Icon n="refresh" s={16} />{st.update ? 'Actualizar a ' + st.update.version : busy ? 'Buscando' : UPD[r] || 'Buscar actualización'}<small>{st.version}</small></button>; };
function Settings() {
  const st = useS(s => s), s = st.data.settings, d = isDark(s), used = [...new Set(['ableton', 'fl', 'reaper', ...st.songs.map(x => x.daw)])];
  return <div className="scroll set"><h2>Ajustes</h2>
    <Seg id="theme" value={s.theme} options={[['light', <Icon n="sun" />, 'Claro'], ['dark', <Icon n="moon" />, 'Oscuro'], ['auto', <Icon n="auto" />, 'Automático']]} onPick={(theme, e) => reveal(e, { theme })} />
    <div className="line"><label>Tono</label><div className="sws">{Object.entries(TONES).map(([k, t]) => <button key={k} aria-label={k} title={k[0].toUpperCase() + k.slice(1)} className={'swt tone' + (s.tone === k ? ' on' : '')} style={{ background: `linear-gradient(135deg, ${d ? t[6] : t[0]} 50%, ${d ? t[5] : t[1]} 50%)` }} onClick={() => setting({ tone: k })} />)}</div></div>
    <div className="line"><label>Acento</label><div className="sws">{ACCENTS.map(c => <button key={c} aria-label={'Acento ' + c} className={'swt' + (s.accent === c ? ' on' : '')} style={{ background: c === 'ink' ? 'var(--ink)' : c }} onClick={() => setting({ accent: c })} />)}<label className={'swt any' + (ACCENTS.includes(s.accent) ? '' : ' on')} aria-label="Otro color"><input type="color" value={s.accent === 'ink' ? '#888888' : s.accent} onChange={e => setting({ accent: e.target.value })} /></label></div></div>
    <Seg id="font" value={s.font} options={Object.entries(FONTS).map(([k, f]) => [k, <b style={{ fontFamily: f[0], fontWeight: f[1] }}>Aa</b>, k[0].toUpperCase() + k.slice(1)])} onPick={font => setting({ font })} />
    <div className="line"><label>Portadas</label><Slide label="Tamaño de portadas" min={132} max={300} value={s.card} onChange={card => setting({ card })} /></div>
    <div className="line"><label>Esquinas</label><Slide label="Esquinas" min={0} max={32} value={s.radius} onChange={radius => setting({ radius })} /></div>
    <div className="line"><label>Interfaz</label><Seg id="zoom" value={s.zoom} options={[[.9, 'S'], [1, 'M'], [1.12, 'L'], [1.25, 'XL']]} onPick={zoom => setting({ zoom })} /></div>
    <div className="line"><label>Animaciones</label><Sw label="Animaciones" on={s.motion} onClick={() => setting({ motion: !s.motion })} /></div>
    <div className="line"><Tip label="Junta «tema v1», «tema v2»… en una sola canción"><label>Agrupar versiones</label></Tip><Sw label="Agrupar versiones" on={s.group} onClick={() => { setting({ group: !s.group }); rescan(); }} /></div>
    <div className="line"><Tip label="Al abrir un proyecto"><label>Minimizar al abrir</label></Tip><Sw label="Minimizar al abrir" on={s.minimize} onClick={() => setting({ minimize: !s.minimize })} /></div>
    <div className="line"><Tip label="Mientras tu programa de música esté abierto y tú activo"><label>Contar tiempo</label></Tip><Sw label="Contar tiempo" on={s.track} onClick={() => setting({ track: !s.track })} /></div>
    <div className="line"><label>CD en 3D</label><Sw label="CD en 3D" on={s.cds} onClick={() => setting({ cds: !s.cds })} /></div>
    <AnimatePresence initial={false}>{s.cds && <motion.div className="filters cdf" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={soft}>{[['launch', 'Al abrir'], ['folder', 'Carpetas'], ['burn', 'Respaldo'], ['dice', 'Sorpréndeme']].map(([k, l]) => <button key={k} aria-pressed={s.cd?.[k] !== false} className={s.cd?.[k] !== false ? 'on' : ''} onClick={() => setting({ cd: { ...s.cd, [k]: s.cd?.[k] === false } })}>{l}</button>)}</motion.div>}</AnimatePresence>
    <AutoStart />
    <h3>Respaldo</h3><div className="line root"><Tip label={s.backup || 'Elige otro disco'}><label>{s.backup ? tailName(s.backup) : 'Sin elegir'}</label></Tip>{st.sameDisk && <Tip label="Es el mismo disco que tu música"><Icon n="alert" s={15} /></Tip>}<button className="pick" onClick={pickBackup}>{s.backup ? 'Cambiar' : 'Elegir'}</button></div><button className="ghostbtn" onClick={() => backup()}><Icon n="backup" s={16} />Respaldar todo{st.data.backed['*'] ? <small>{ago(st.data.backed['*'])}</small> : null}</button>
    <h3>Música</h3>{st.data.roots.map(p => <div key={p} className="line root"><Tip label={p}><label>{tailName(p)}</label></Tip>{st.missing.includes(p) && <Tip label="Desconectada"><Icon n="alert" s={15} /></Tip>}<Btn i="close" s={14} tip="Quitar de la app" onClick={() => removeRoot(p)} /></div>)}<button className="ghostbtn" onClick={() => addRoots()}><Icon n="plus" s={16} />Añadir</button>
    <h3>Abrir con</h3>{used.map(k => <div key={k} className="line root"><label>{DAWS[k]}</label><button className="pick" onClick={async () => { const x = await api.pickApp(); if (x) setting({ apps: { ...s.apps, [k]: x } }); }}>{s.apps[k] ? tailName(s.apps[k]).replace(/\.(exe|app)$/i, '') : 'Predeterminado'}</button>{s.apps[k] && <Btn i="close" s={14} aria-label="Restablecer" onClick={() => { const a = { ...s.apps }; delete a[k]; setting({ apps: a }); }} />}</div>)}
    <button className="ghostbtn dim" onClick={() => { const { apps, group, track, goal, per, backup } = s; setting({ ...SETTINGS, apps, group, track, goal, per, backup }); }}><Icon n="undo" s={16} />Restablecer aspecto</button><Updates /></div>;
}

// ───────── capas ─────────
function Sheet() {
  const sh = useS(s => s.sheet), close = () => sh?.type !== 'import' && set({ sheet: null });
  return <AnimatePresence>{sh && <motion.div key={sh.type} className={'scrim s-' + sh.type} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: .16 } }} onPointerDown={e => e.target === e.currentTarget && close()}>{sh.type === 'search' ? <Search /> : sh.type === 'dice' ? <Dice key={sh.id} reel={sh.reel} /> : <Import sh={sh} />}</motion.div>}</AnimatePresence>;
}
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function Search() {
  const st = useS(s => s), [q, setQ] = useState(''), [cur, setCur] = useState(0), box = useRef();
  const res = useMemo(() => {
    const t = plain(q).split(/\s+/).filter(Boolean), V = st.songs.filter(s => q || !st.data.songs[s.key]?.hidden);
    const S = V.map(s => { const n = plain(nameOf(st.data, s)), hay = plain([n, s.base, DAWS[s.daw], tailName(s.dir), st.data.songs[s.key]?.notes || '', (bpmOf(s) || '') + '', ...(s.versions[0].meta?.plugins || [])].join(' ')); return t.every(x => hay.includes(x)) ? { s, p: t.length ? (n.startsWith(t[0]) ? 2 : n.includes(t[0]) ? 1 : 0) : 0 } : null; }).filter(Boolean).sort((a, b) => b.p - a.p || touched(st.data, b.s) - touched(st.data, a.s)).slice(0, t.length ? 40 : 7).map(x => ({ s: x.s }));
    const F = t.length ? st.data.folders.filter(f => t.every(x => plain(f.name).includes(x))).slice(0, 4).map(f => ({ f })) : []; return [...F, ...S];
  }, [q, st.songs, st.data]);
  useEffect(() => { box.current?.querySelector('.cur')?.scrollIntoView({ block: 'nearest' }); }, [cur]);
  const act = (r, e) => { if (!r) return; if (r.f) { set({ sheet: null }); go('folder', r.f.id); } else if (e.altKey || e.shiftKey) set({ sheet: null, panel: { type: 'song', key: r.s.key } }); else launch(r.s, null, e.target); };
  return <motion.div className="search glass" initial={{ y: -24, scale: .95 }} animate={{ y: 0, scale: 1 }} exit={{ y: -14, scale: .97 }} transition={spring}><div className="si"><Icon n="search" s={20} /><input autoFocus placeholder="Buscar" spellCheck={false} value={q} onChange={e => { setQ(e.target.value); setCur(0); }} onKeyDown={e => { if (e.key === 'Backspace' && !q && !e.repeat) { e.preventDefault(); set({ sheet: null }); } if (e.key === 'ArrowDown') { e.preventDefault(); setCur(c => Math.min(res.length - 1, c + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setCur(c => Math.max(0, c - 1)); } if (e.key === 'Enter') act(res[cur], e); }} /></div>
    <div className="sr" ref={box}>{res.map((r, i) => <button key={r.f ? r.f.id : r.s.key} data-key={r.s?.key} className={i === cur ? 'cur' : ''} onPointerMove={() => i !== cur && setCur(i)} onClick={e => act(r, e)}>{i === cur && <motion.i layoutId="s-hl" className="hl" transition={{ type: 'spring', stiffness: 800, damping: 50 }} />}{r.f ? <Cover c={folderCover(st, r.f)} /> : <div className="sico"><Icon n="songs" s={17} /></div>}<span>{r.f ? r.f.name : nameOf(st.data, r.s)}</span><small>{r.f ? 'Carpeta' : DAWS[r.s.daw]}</small>{i === cur && <Icon n={r.f ? 'right' : 'open'} s={16} />}</button>)}</div></motion.div>;
}
function Dice({ reel }) {
  const st = useS(s => s), [i, setI] = useState(st.data.settings.motion ? 0 : reel.length - 1), done = i === reel.length - 1, s = reel[i], fo = st.data.folders.find(f => f.id === folderOf(st.data, s));
  useEffect(() => { for (const x of reel) { const f = st.data.folders.find(f => f.id === folderOf(st.data, x)); if (f) print(folderCover(st, f)); } }, []);
  useEffect(() => { if (done) return; const t = setTimeout(() => setI(i + 1), 45 + (i / reel.length) ** 3 * 330); return () => clearTimeout(t); }, [i]);
  return <motion.div className="dice" data-key={s.key} initial={{ scale: .7, y: 40 }} animate={{ scale: 1, y: 0 }} exit={{ scale: .9 }} transition={soft}>{cdOn(st, 'dice') && has3d() && <div className="dcd"><Cd mode="dice" art={fo && folderCover(st, fo)} color={accentHex(st)} done={done} still={!st.data.settings.motion} /></div>}<div className="reel"><AnimatePresence initial={false}><motion.h2 key={i} initial={{ y: '105%' }} animate={{ y: 0 }} exit={{ y: '-105%' }} transition={done ? { type: 'spring', stiffness: 260, damping: 19 } : { duration: .09, ease: 'linear' }}>{nameOf(st.data, s)}</motion.h2></AnimatePresence></div>
    <motion.div className="dt2" animate={{ opacity: done ? 1 : 0, y: done ? 0 : 12 }} transition={soft}><small>{DAWS[s.daw]} · {ago(s.mtime)}</small><div className="acts"><button className="open" onClick={e => launch(s, null, e.target)}>Abrir<Icon n="open" s={18} w={2} /></button><Btn i="dice" tip="Otra" side="bottom" onClick={surprise} /></div></motion.div></motion.div>;
}
function Count({ to }) { const [n, setN] = useState(0); useEffect(() => { const a = animate(0, to, { duration: .9, ease: [.2, .8, .2, 1], onUpdate: v => setN(Math.round(v)) }); return () => a.stop(); }, [to]); return n; }
function Import({ sh }) {
  const st = useS(s => s), three = (sh.songs || []).slice(0, 4), mini = n => <Cover c={{ name: three[n] ? tailName(three[n].dir) : '•', k: 'c' + n }} />;
  return <motion.div className="import glass" initial={{ scale: .9, y: 24 }} animate={{ scale: 1, y: 0 }} exit={{ scale: .96 }} transition={soft}>
    {sh.loading ? <div className="busy"><Disc colors={['var(--accent)', 'var(--on)']} on /></div> : <><h1><Count to={sh.count} /></h1><p>{sh.count === 1 ? 'canción' : 'canciones'}</p>
      {!sh.count ? <button className="open" onClick={() => set({ sheet: null })}>Ok</button> : sh.split > 1 ? <div className="opts"><button autoFocus onClick={() => sh.commit(true)}><div className="o4">{[0, 1, 2, 3].map(n => <div key={n}>{mini(n)}</div>)}</div>Por carpetas<small>{sh.split}</small></button><button onClick={() => sh.commit(false)}><div className="o1">{mini(0)}</div>Todo junto<small>1</small></button></div> : <button autoFocus className="open" onClick={() => sh.commit(false)}>Añadir<Icon n="check" s={18} w={2} /></button>}</>}</motion.div>;
}
function Launch() {
  const st = useS(s => s), L = st.launch, s = L && st.songs.find(q => q.key === L.key);
  const fo = s && st.data.folders.find(f => f.id === folderOf(st.data, s)), c = fo && folderCover(st, fo), W = 270, r = L?.rect, from = r ? { x: r.x + r.w / 2 - innerWidth / 2, y: r.y + r.w / 2 - innerHeight / 2 + 24, scale: r.w / W } : { x: 0, y: 40, scale: .5 };
  return <AnimatePresence>{L && s && <motion.div key={L.id} className="launch" style={{ '--g': c && !c.img ? colorsOf(c)[0] : 'var(--accent)' }} onClick={() => endLaunch(true)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: .3, delay: .12 } }}>
    {has3d() ? <motion.div className="lw" initial={{ ...from, opacity: 0 }} animate={{ x: 0, y: 0, scale: 1, opacity: 1 }} exit={{ y: -innerHeight * .75, scale: .7, transition: { duration: .5, ease: [.6, 0, .9, .4] } }} transition={{ type: 'spring', stiffness: 120, damping: 20 }}><Cd mode="launch" art={c} color={accentHex(st)} still={!st.data.settings.motion} /></motion.div> : <motion.div className="lw" initial={from} animate={{ x: 0, y: 0, scale: 1 }} exit={{ y: -innerHeight * .7, scale: .8, transition: { duration: .42, ease: [.6, 0, .9, .4] } }} transition={{ type: 'spring', stiffness: 230, damping: 25 }}><motion.div className="slip" initial={{ x: 0 }} animate={{ x: c ? '46%' : 0 }} transition={{ ...soft, delay: .34 }}><Disc colors={c && !c.img ? colorsOf(c) : DISC} on /></motion.div>{c && <motion.div className="front" animate={{ x: ['0%', '0%', '-20%'] }} transition={{ duration: .75, times: [0, .4, 1], ease: [.2, .8, .2, 1] }}><Cover c={c} /></motion.div>}</motion.div>}
    <motion.div className="lt" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: .1 } }} transition={{ ...soft, delay: .55 }}><h2>{L.name}</h2><small>{L.daw}</small></motion.div></motion.div>}</AnimatePresence>;
}
const Toast = () => { const t = useS(s => s.toast); return <div className="toastw"><AnimatePresence mode="popLayout">{t && <motion.div key={t.id} className="toast" initial={{ y: 24, opacity: 0, scale: .9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .94, transition: { duration: .14 } }} transition={spring}>{t.icon && <Icon n={t.icon} s={16} />}{t.text}{t.undo && <button onClick={t.undo}>{t.act || 'Deshacer'}</button>}</motion.div>}</AnimatePresence></div>; };
const Copying = () => { const st = useS(s => s), p = st.copying, f = st.data.folders.find(x => !x.hidden); return <div className="burnw"><AnimatePresence>{p != null && <motion.div className="burn glass" initial={{ y: 70, opacity: 0, scale: .85 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 40, opacity: 0, scale: .9 }} transition={spring}>
    {cdOn(st, 'burn') && <div className="bcd">{has3d() ? <Cd mode="burn" art={f && folderCover(st, f)} color={accentHex(st)} burn={p} done={st.copied} still={!st.data.settings.motion} /> : <Disc colors={DISC} on={!st.copied} />}</div>}
    <b>{st.copied ? <motion.span initial={{ scale: .4 }} animate={{ scale: 1 }} transition={spring}><Icon n="check" s={22} w={2.4} /></motion.span> : Math.round(p * 100) + '%'}</b><small>{st.copied ? 'Listo' : 'Respaldando'}</small>
    {!st.copied && <Btn i="close" s={14} aria-label="Cancelar" onClick={() => api.stopBackup()} />}</motion.div>}</AnimatePresence></div>; };
function Welcome() {
  return <motion.div className="welcome" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><motion.button className="wstack" aria-label="Añadir música" onClick={() => addRoots()} initial="r" animate="r" whileHover="h" whileTap={{ scale: .96 }}>{[['kick', 3], ['luna', 5], ['onda', 1], ['bruma', 9], ['maqueta', 21]].map(([n, k], i) => <motion.div key={n} variants={{ r: { rotate: (i - 2) * 5, x: (i - 2) * 16, y: Math.abs(i - 2) * 5 }, h: { rotate: (i - 2) * 11, x: (i - 2) * 74, y: Math.abs(i - 2) * 16 } }} transition={soft}><motion.div initial={{ y: -innerHeight, rotate: 30 }} animate={{ y: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 130, damping: 17, delay: .1 + i * .09 }}><Cover c={{ name: n, k: n, seed: k }} /></motion.div></motion.div>)}</motion.button><motion.button className="open" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...soft, delay: .75 }} whileTap={{ scale: .95 }} onClick={() => addRoots()}><Icon n="plus" s={18} w={2} />Añadir música</motion.button></motion.div>;
}
const Bar = () => { const st = useS(s => s), mac = st.platform === 'darwin'; return <div className={'bar0' + (mac ? ' mac' : '')} onDoubleClick={() => api.win('max')}><span className="logo">maqueta<i className={st.scanning ? 'on' : ''} /></span><AnimatePresence>{st.update && <motion.button className="upd" initial={{ opacity: 0, x: -14, scale: .8 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0 }} transition={spring} whileTap={{ scale: .93 }} onDoubleClick={e => e.stopPropagation()} onClick={applyUpdate}>Actualizar</motion.button>}</AnimatePresence>{!mac && <div className="wc"><button aria-label="Minimizar" onClick={() => api.win('min')}><Icon n="min" s={15} /></button><button aria-label="Maximizar" onClick={() => api.win('max')}><Icon n="max" s={12} /></button><button aria-label="Cerrar" className="x" onClick={() => api.win('close')}><Icon n="close" s={15} /></button></div>}</div>; };

function App() {
  const st = useS(s => s), { settings } = st.data, [file, setFile] = useState(false), empty = st.ready && !st.data.roots.length && !st.data.folders.length;
  useLayoutEffect(() => { applyTheme(settings); }, [settings]);
  useEffect(() => { const q = matchMedia('(prefers-color-scheme: dark)'), f = () => applyTheme(get().data.settings); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []);
  useEffect(() => { boot(); const t = setTimeout(() => requestIdleCallback(warm), 600); return () => clearTimeout(t); }, []);
  useEffect(() => {
    const k = e => { const s = get(), M = e.ctrlKey || e.metaKey, typing = e.target.closest?.('input,textarea,[contenteditable]'), K = e.key.toLowerCase();
      if (s.sheet?.type === 'import') return;
      if (e.key === 'Backspace' && !M && !(typing && !['range', 'color'].includes(typing.type))) { e.preventDefault(); if (!e.repeat) back(); return; }
      if (M && K === 'k' || M && K === 'f') { e.preventDefault(); set({ sheet: s.sheet?.type === 'search' ? null : { type: 'search' }, menu: null }); } else if (M && K === 'o') { e.preventDefault(); addRoots(); } else if (M && K === 'a' && !typing && s.view !== 'folders' && s.view !== 'streak' && !s.sheet) { e.preventDefault(); set({ sel: curList.map(q => q.key), picking: true, panel: null }); } else if (M && K === 'n') { e.preventDefault(); addFolder(); } else if (M && K === 'r') { e.preventDefault(); surprise(); } else if (e.key === 'F5') { e.preventDefault(); rescan(true); }
      else if (e.key === 'Escape') { if (typing && typing.tagName === 'TEXTAREA') return typing.blur(); if (s.launch) endLaunch(false); else if (s.hold) set({ hold: false }); else if (s.sheet) set({ sheet: null }); else if (s.panel) set({ panel: null, sel: [] }); else if (s.sel.length) set({ sel: [] }); else if (s.view === 'folder') go('folders'); }
      else if (typing || s.sheet) return; else if (e.key === 'F2' && (s.panel?.key || s.sel[0])) set({ edit: s.panel?.key || s.sel[0] }); else if (e.key === ' ' && e.target.tagName !== 'BUTTON') { const x = s.songs.find(q => q.key === (s.panel?.key || s.player?.key)); if (x) { e.preventDefault(); play(x); } } else if (e.key === 'Delete' && s.sel.length) hideSongs(s.sel, true); };
    const mb = e => { if (e.button === 3) { e.preventDefault(); back(); } };
    addEventListener('keydown', k); addEventListener('mouseup', mb); return () => { removeEventListener('keydown', k); removeEventListener('mouseup', mb); };
  }, []);
  const files = e => e.dataTransfer?.types?.includes('Files');
  return <MotionConfig reducedMotion={settings.motion ? 'never' : 'always'}><div className={'app' + (st.panel ? ' pan' : '') + (st.drag || st.dragF ? ' dragging' : '')} onDragOver={e => { if (files(e)) { e.preventDefault(); if (![...e.dataTransfer.items].some(x => x.type)) setFile(true); } }} onDragLeave={e => { if (!e.relatedTarget) setFile(false); }} onDrop={async e => { e.preventDefault(); setFile(false); const dirs = await api.onlyDirs([...e.dataTransfer.files].map(f => api.pathOf(f)).filter(Boolean)); if (dirs.length) addRoots(dirs); }}>
    <Bar />
    <AnimatePresence mode="popLayout">{st.ready && (empty ? <Welcome key="w" /> : <motion.main key={st.view + (st.open || '')} layoutScroll onScroll={e => shrink(e.currentTarget)} className="scroll view" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: .14 } }} transition={{ duration: .25 }} onPointerDown={lasso} onClick={e => { if (e.target === e.currentTarget && !justDragged) set({ panel: null, sel: [] }); }}>{st.view === 'folder' ? <FolderView id={st.open} /> : st.view === 'folders' ? <Folders /> : st.view === 'streak' ? <><Head title="Ritmo" /><Streak /></> : <Songs key={st.view} fav={st.view === 'favs'} />}</motion.main>)}</AnimatePresence>
    {st.ready && !empty && <Dock />}<Panel /><Sheet /><Launch /><Menu /><Toast /><Copying /><Ghost />
    <AnimatePresence>{file && <motion.div className="dropz" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><motion.div initial={{ scale: .6 }} animate={{ scale: 1 }} transition={spring}><Icon n="musicadd" s={56} w={1.2} /></motion.div></motion.div>}</AnimatePresence>
  </div></MotionConfig>;
}
createRoot(document.getElementById('root')).render(<App />);
