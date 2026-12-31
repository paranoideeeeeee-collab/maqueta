import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import * as H from './icons.js';
import { Art, artColor } from './art.jsx';
import { get, set, useS, nameOf, api, setFolder } from './store.js';

export const Icon = ({ n, s = 18, w = 1.6, fill }) => <svg className="ic" width={s} height={s} viewBox="0 0 24 24" fill="none">{(H[n] || []).map(([T, { key, ...a }], i) => <T key={i} {...a} strokeWidth={w} {...(fill ? { fill: 'currentColor' } : {})} />)}</svg>;
export const spring = { type: 'spring', stiffness: 420, damping: 34 };
export const soft = { type: 'spring', stiffness: 260, damping: 30 };

// etiqueta: solo aparece si el ratón se queda quieto encima
export function Tip({ label, k, children, side = 'top' }) {
  const [r, setR] = useState(null), t = useRef(), ref = useRef();
  const off = () => { clearTimeout(t.current); setR(null); };
  useEffect(() => off, []);
  return <span ref={ref} className="tipw" onPointerEnter={() => { t.current = setTimeout(() => ref.current && setR(ref.current.getBoundingClientRect()), 480); }} onPointerLeave={off} onPointerDown={off}>{children}
    {createPortal(<AnimatePresence>{r && <motion.div className={'tip ' + side} style={{ left: Math.min(innerWidth - 60, Math.max(60, r.x + r.width / 2)), top: side === 'top' ? r.y - 8 : r.bottom + 8 }} initial={{ opacity: 0, y: side === 'top' ? 4 : -4, scale: .94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: .1 } }} transition={spring}><span>{label}{k && <kbd>{k}</kbd>}</span></motion.div>}</AnimatePresence>, document.body)}</span>;
}
export const Btn = ({ i, tip, k, side, className = '', s, fill, ...p }) => { const b = <motion.button whileTap={{ scale: .86 }} className={'ib ' + className} aria-label={tip || p['aria-label']} {...p}><Icon n={i} s={s} fill={fill} /></motion.button>; return tip ? <Tip label={tip} k={k} side={side}>{b}</Tip> : b; };

export const Disc = ({ colors, on, children }) => <div className={'disc' + (on ? ' on' : '')} style={{ '--l': colors?.[0], '--l2': colors?.[1] }}><i /><b />{children}</div>;

const coverUrl = f => 'mq://cover/' + encodeURIComponent(f), diskUrl = p => 'mq://media/?p=' + encodeURIComponent(p);
export function folderCover(st, f) { const d = f.links?.[0]; return { img: f.cover ? coverUrl(f.cover) : f.seed == null && d && st.covers[d] ? diskUrl(st.covers[d]) : null, name: f.name, k: f.art || f.id, seed: f.seed || 0 }; }
export const Cover = ({ c, className = '', children, ...p }) => { const [bad, setBad] = useState(null); return <div className={'cover ' + className} data-cover="" {...p}>{c.img && bad !== c.img ? <img src={c.img} alt="" draggable={false} onError={() => setBad(c.img)} /> : <Art name={c.name} k={c.k} seed={c.seed} />}{children}</div>; };
export const colorsOf = c => artColor(c.k, c.seed);

export function Editable({ value, onSave, edit, onDone, className = '', tag: T = 'span', reset, click }) {
  const ref = useRef(), [on, setOn] = useState(!!edit);
  useEffect(() => { if (edit) setOn(true); }, [edit]);
  useLayoutEffect(() => { if (on && ref.current) { ref.current.textContent = value; ref.current.focus(); getSelection().selectAllChildren(ref.current); } }, [on]);
  const end = save => { if (!ref.current) return; const v = ref.current.textContent.replace(/\s+/g, ' ').trim(); setOn(false); onDone?.(); if (save && v !== value && (v || reset)) onSave(v); };
  return on ? <T ref={ref} className={className + ' ed'} contentEditable="plaintext-only" suppressContentEditableWarning spellCheck={false} onBlur={() => end(true)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true); } if (e.key === 'Escape') end(false); }} onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()} />
    : <T className={className} onClick={click ? e => { e.stopPropagation(); setOn(true); } : undefined}>{value}</T>;
}

// — menú con flechita —
export const openMenu = (e, items, o = {}) => { e.preventDefault?.(); e.stopPropagation?.(); const r = o.anchor?.getBoundingClientRect(); set({ menu: { id: Math.random(), items: items.filter(Boolean), nub: !!o.nub, x: r ? r.x + r.width / 2 : e.clientX, y: r ? (o.nub ? r.y - 12 : r.bottom + 8) : e.clientY, up: !!o.nub, mid: !!r } }); };
export function Menu() {
  const m = useS(s => s.menu);
  return <AnimatePresence>{m && <MenuBox key={m.id} m={m} />}</AnimatePresence>;
}
function MenuBox({ m }) {
  const ref = useRef(), [pos, setPos] = useState(null), [items, setItems] = useState(m.items), [cur, setCur] = useState(-1), [past, setPast] = useState([]);
  const close = () => set({ menu: null });
  useLayoutEffect(() => {
    const w = ref.current.offsetWidth, h = ref.current.offsetHeight; let x = m.mid ? m.x - w / 2 : m.x, y = m.up ? m.y - h : m.y; const x0 = Math.max(10, Math.min(innerWidth - w - 10, x)); if (!m.up && y + h > innerHeight - 10) y = Math.max(10, m.y - h);
    setPos({ x: x0, y: Math.max(10, y), nx: m.x - x0 });
  }, [items]);
  useEffect(() => { const k = e => { const live = items.map((x, i) => x.sep ? -1 : i).filter(i => i >= 0); if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'Backspace' || (e.key === 'ArrowLeft' && past.length)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) back(); } else if (e.key === 'ArrowRight' && items[cur]?.sub) { e.preventDefault(); e.stopPropagation(); pick(items[cur]); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const p = live.indexOf(cur), d = e.key === 'ArrowDown' ? 1 : -1; setCur(live[(p + d + live.length) % live.length] ?? live[0]); } else if (e.key === 'Enter' && items[cur]) { e.preventDefault(); e.stopPropagation(); pick(items[cur]); } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); });
  const back = () => { if (!past.length) return close(); const p = past.at(-1); setPast(past.slice(0, -1)); setItems(p.items); setCur(p.cur); };
  const pick = it => { if (it.sub) { setPast([...past, { items, cur: items.indexOf(it) }]); setCur(-1); setItems(it.sub()); } else { close(); it.run?.(); } };
  return <><div className="catch" onPointerDown={close} onContextMenu={e => { e.preventDefault(); close(); }} />
    <motion.div ref={ref} className={'menu glass' + (m.nub ? ' nub' : '')} style={{ left: pos?.x ?? 0, top: pos?.y ?? 0, '--nx': (pos?.nx ?? 0) + 'px', transformOrigin: `${pos?.nx ?? 0}px ${m.up ? '100%' : '0%'}` }} initial={{ opacity: 0, scale: .82, y: m.up ? 14 : -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: .92, y: m.up ? 8 : -4, transition: { duration: .12 } }} transition={spring}>
      <div className="items" onPointerLeave={() => setCur(-1)}>{items.map((it, i) => it.sep ? <hr key={i} /> : <motion.button key={it.label + i} className={(cur === i ? 'cur ' : '') + (it.danger ? 'danger' : '')} onPointerMove={e => { if (cur !== i && (e.movementX || e.movementY)) setCur(i); }} onClick={() => pick(it)} initial={{ opacity: 0, x: it.back != null ? 10 : 0, y: 6 }} animate={{ opacity: 1, x: 0, y: 0 }} transition={{ ...spring, delay: Math.min(i, 9) * .018 }}>
        {cur === i && <motion.i layoutId="menu-hl" className="hl" transition={{ type: 'spring', stiffness: 700, damping: 46 }} />}
        {it.cover ? <Cover c={it.cover} /> : it.dot !== undefined ? <em className="dot" style={{ '--c': it.dot || 'transparent' }} /> : <Icon n={it.icon} />}<span>{it.label}</span>{it.on && <Icon n="check" s={15} />}{it.sub && <Icon n="right" s={14} />}{it.keys && <kbd>{it.keys.map(k => <b key={k}>{k}</b>)}</kbd>}</motion.button>)}</div>
    </motion.div></>;
}
export const changeCover = async (kind, id) => { const f = await api.pickImage(); if (f) setFolder(id, { cover: f }); };
export const shuffleCover = (kind, id, cur) => setFolder(id, { cover: null, seed: (cur || 0) + 1 });
export const CoverTools = ({ kind, id, seed }) => <div className="ctools" onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}><Btn i="image" tip="Imagen" onClick={() => changeCover(kind, id)} /><Btn i="shuffle" tip="Otro diseño" onClick={() => shuffleCover(kind, id, seed)} /></div>;
