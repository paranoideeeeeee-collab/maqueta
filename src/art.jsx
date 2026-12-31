import { memo, useId, useMemo } from 'react';
// Portadas generativas: cada nombre produce siempre la misma pieza.
const PAL = [
  ['#C9F24B', '#14160F', '#FFFFFF'], ['#2450FF', '#A9BCFF', '#0B1B70'], ['#FFB2DA', '#EE1140', '#FFFFFF'], ['#F9D44C', '#1B1A17', '#E9512B'],
  ['#FF4A2D', '#2A0906', '#FFC8B7'], ['#111215', '#EDEDE9', '#FF4A2D'], ['#BEC4CF', '#22252D', '#FFFFFF'], ['#24644A', '#D3EFC2', '#0B251B'],
  ['#8D7BFF', '#180F3F', '#ECE7FF'], ['#F0F0EE', '#17171A', '#2450FF'], ['#571229', '#FF9BB4', '#FBE0D2'], ['#0C3A40', '#F4C455', '#E5F3EA'],
  ['#D8D2FF', '#3A1BD1', '#FFFFFF'], ['#1C1C20', '#8D7BFF', '#C9F24B'], ['#FF8A3D', '#FFF3D9', '#5A1700'], ['#9FD6E8', '#0B2B45', '#FF4A2D'],
];
export const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
const rng = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const seq = n => Array.from({ length: n }, (_, i) => i);
const word = n => (n.normalize('NFC').match(/[\p{L}\p{N}]+/gu) || ['•'])[0].toLowerCase();

const D = [
  // anillos
  ([, a, b], r) => { const x = 20 + r() * 60, y = 20 + r() * 60, n = 5 + (r() * 4 | 0); return seq(n).map(i => <circle key={i} cx={x + (50 - x) * i / n} cy={y + (50 - y) * i / n} r={78 - i * (74 / n)} fill={i % 2 ? b : a} opacity={i ? 1 : .0} />); },
  // franjas progresivas
  ([, a, b], r) => { const n = 7 + (r() * 6 | 0), rot = [0, 90, 45, -32][r() * 4 | 0]; let x = -30; return <g transform={`rotate(${rot} 50 50)`}>{seq(n).map(i => { const w = 1 + (i / n) ** 1.6 * 22; const e = <rect key={i} x={x} y="-40" width={w} height="180" fill={i === n - 2 ? b : a} />; x += w + 6; return e; })}</g>; },
  // cuartos
  ([, a, b], r) => { const n = r() > .5 ? 2 : 3, s = 100 / n; return seq(n * n).map(i => { const x = (i % n) * s, y = (i / n | 0) * s, q = r() * 5 | 0, f = r() > .72 ? b : a; if (q === 4) return <circle key={i} cx={x + s / 2} cy={y + s / 2} r={s * .5} fill={f} />; const c = [[0, 0], [s, 0], [s, s], [0, s]][q]; return <path key={i} transform={`translate(${x} ${y})`} fill={f} d={['M0 0H' + s + 'A' + s + ' ' + s + ' 0 0 1 0 ' + s + 'Z', `M${s} 0V${s}A${s} ${s} 0 0 1 0 0Z`, `M${s} ${s}H0A${s} ${s} 0 0 1 ${s} 0Z`, `M0 ${s}V0A${s} ${s} 0 0 1 ${s} ${s}Z`][q]} data-c={c[0]} />; }); },
  // orbe
  ([bg, a, b], r, id) => { const x = 30 + r() * 40, y = 30 + r() * 40; return <><defs><radialGradient id={id}><stop offset="0" stopColor={b} /><stop offset=".45" stopColor={a} /><stop offset="1" stopColor={bg} stopOpacity="0" /></radialGradient></defs><circle cx={x} cy={y} r="62" fill={`url(#${id})`} /><circle cx={100 - x} cy={100 - y} r="1.6" fill={a} /></>; },
  // onda
  ([, a, b], r) => { const n = 17, p = r() * 6, k = .3 + r() * .5, hi = r() * n | 0; return seq(n).map(i => { const h = 8 + Math.abs(Math.sin(i * k + p) * Math.cos(i * .21 + p)) * 68; return <rect key={i} x={8 + i * 5} y={50 - h / 2} width="2.6" height={h} rx="1.3" fill={i === hi ? b : a} />; }); },
  // palabra enorme
  ([, a], r, _i, name) => { const w = word(name).slice(0, 9), big = Math.min(74, 172 / Math.max(1, w.length)), v = r() > .6; return <text x={v ? 0 : 5} y={v ? 0 : 92} transform={v ? 'translate(88 96) rotate(-90)' : undefined} fontFamily="Onest Variable" fontWeight="800" fontSize={big} letterSpacing={-big * .07} fill={a}>{w}</text>; },
  // muaré
  ([, a], r) => { const dx = 6 + r() * 12, dy = r() * 14 - 7; return <g fill="none" stroke={a} strokeWidth=".7">{seq(22).map(i => <circle key={i} cx={50 - dx} cy={50 - dy} r={3 + i * 3.6} />)}{seq(22).map(i => <circle key={'b' + i} cx={50 + dx} cy={50 + dy} r={3 + i * 3.6} />)}</g>; },
  // relieve
  ([bg], r, id, name) => { const w = word(name).slice(0, 6), fs = Math.min(54, 150 / w.length); const t = { x: 50, y: 50 + fs * .3, textAnchor: 'middle', fontFamily: 'Onest Variable', fontWeight: 700, fontSize: fs, letterSpacing: -fs * .06 }; return <><defs><linearGradient id={id} x2=".6" y2="1"><stop stopColor="#fff" stopOpacity=".28" /><stop offset="1" stopColor="#000" stopOpacity=".28" /></linearGradient></defs><rect width="100" height="100" fill={`url(#${id})`} /><g transform={r() > .7 ? 'rotate(-8 50 50)' : undefined}><text {...t} transform="translate(.9 1.1)" fill="#000" opacity=".34">{w}</text><text {...t} transform="translate(-.7 -.8)" fill="#fff" opacity=".6">{w}</text><text {...t} fill={bg}>{w}</text></g></>; },
  // arcos
  ([, a, b], r) => { const n = 4 + (r() * 3 | 0), up = r() > .5; return <g transform={up ? undefined : 'rotate(180 50 50)'}>{seq(n).map(i => <path key={i} d={`M${50 - 46 + i * 46 / n} 100a${46 - i * 46 / n} ${46 - i * 46 / n} 0 0 1 ${2 * (46 - i * 46 / n)} 0`} fill="none" stroke={i === n - 1 ? b : a} strokeWidth={24 / n} />)}<circle cx={24 + r() * 52} cy="24" r="8" fill={b} /></g>; },
  // semitono
  ([, a], r) => { const n = 11, x = r(), y = r(); return seq(n * n).map(i => { const c = i % n, w = i / n | 0, d = Math.hypot(c / (n - 1) - x, w / (n - 1) - y); return <circle key={i} cx={5 + c * 9} cy={5 + w * 9} r={Math.max(.4, 4.7 - d * 4.6)} fill={a} />; }); },
  // relieve topográfico
  ([, a], r) => { const p = r() * 6, k = 9 + r() * 14, c = 25 + r() * 50; return <g fill="none" stroke={a} strokeWidth="1.1">{seq(24).map(j => { const y = 14 + j * 3.9; return <path key={j} d={'M' + seq(41).map(i => { const x = i * 2.5; return x + ' ' + (y - Math.exp(-(((x - c) / 17) ** 2)) * k * (1 + .5 * Math.sin(j * .9 + p + x * .16))).toFixed(2); }).join('L')} />; })}</g>; },
  // eclipse
  ([, a, b], r) => { const o = 8 + r() * 18, R = 26 + r() * 10; return <><circle cx={50 - o} cy={50 + o * .4} r={R} fill={a} /><circle cx={50 + o} cy={50 - o * .4} r={R} fill={b} style={{ mixBlendMode: r() > .5 ? 'multiply' : 'normal' }} /></>; },
];
export const Art = memo(function Art({ name, k = name, seed = 0 }) {
  const id = 'g' + useId().replace(/[^\w]/g, '');
  const body = useMemo(() => { const h = hash(k + '·' + seed), r = rng(h), p = PAL[h % PAL.length], d = D[(h >>> 9) % D.length]; return [p[0], d(p, r, id, name)]; }, [name, k, seed, id]);
  return <svg className="art" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="100" height="100" fill={body[0]} />{body[1]}</svg>;
});
export const artColor = (name, seed = 0) => PAL[hash(name + '·' + seed) % PAL.length];
export const artKind = (name, seed = 0) => { const h = hash(name + '·' + seed); return [h % PAL.length, (h >>> 9) % D.length]; };
