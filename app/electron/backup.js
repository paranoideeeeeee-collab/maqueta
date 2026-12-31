// Respaldo incremental. Lee de tus carpetas de música y escribe SOLO dentro de «Respaldo Maqueta» en el destino.
// Nunca borra: si un archivo cambió, la copia anterior se guarda en «_anteriores».
const fs = require('fs/promises'), path = require('path'), crypto = require('crypto');
const NAME = 'Respaldo Maqueta', OLD = '_anteriores', JUNK = new Set(['.ds_store', 'thumbs.db', 'desktop.ini', '$recycle.bin', 'system volume information', '.trashes', '.spotlight-v100', '.fseventsd']);
const fold = p => process.platform === 'linux' ? p : p.toLowerCase();
const inside = (p, d) => { const r = path.relative(fold(d), fold(p)); return r === '' || (!r.startsWith('..' + path.sep) && r !== '..' && !path.isAbsolute(r)); };
const real = p => fs.realpath(p).catch(() => path.resolve(p));
const clean = s => s.replace(/[<>:"/\\|?*]/g, '').trim() || 'Disco';
function labels(roots) { const n = r => clean(path.basename(r) || r), m = new Map(); for (const r of roots) { const dup = roots.filter(x => fold(n(x)) === fold(n(r))).length > 1 || fold(n(r)) === OLD; m.set(r, n(r) + (dup ? ' ' + crypto.createHash('md5').update(r).digest('hex').slice(0, 4) : '')); } return m; }

// el destino no puede estar dentro de la música, ni la música dentro del respaldo
async function check(dest, roots) {
  try { if (!(await fs.stat(dest)).isDirectory()) return 'dest'; } catch { return 'dest'; }
  const t = path.join(await real(dest), NAME);
  for (const r of roots) { const q = await real(r); if (inside(t, q) || inside(q, t)) return 'inside'; }
  return '';
}
async function sameDisk(dest, roots) { try { const d = (await fs.stat(dest)).dev; for (const r of roots) { try { if ((await fs.stat(r)).dev === d) return true; } catch {} } } catch {} return false; }

async function walk(dir, out, bad) {
  (out.dirs ||= new Set()).add(dir); // también las vacías: Ableton las usa
  let es; try { es = await fs.readdir(dir, { withFileTypes: true }); } catch { bad.push(dir); return; }
  for (const e of es) { if (JUNK.has(e.name.toLowerCase())) continue; const f = path.join(dir, e.name); if (e.isDirectory()) await walk(f, out, bad); else if (e.isFile()) out.add(f); }
}
// una canción en su propia carpeta se copia completa; si comparte carpeta, solo sus archivos
async function filesOf(s, all, out, bad) {
  let d = s.dir;
  for (let p = d; inside(p, s.root); p = path.dirname(p)) { try { await fs.access(path.join(p, 'Ableton Project Info')); if (s.daw === 'ableton') return walk(p, out, bad); break; } catch {} if (p === s.root || p === path.dirname(p)) break; }
  if (d !== s.root && !all.some(x => x.key !== s.key && inside(x.dir, d))) return walk(d, out, bad);
  for (const v of s.versions) {
    let st; try { st = await fs.stat(v.path); } catch { bad.push(v.path); continue; }
    if (st.isDirectory()) { await walk(v.path, out, bad); continue; }
    out.add(v.path);
    if (s.daw === 'reaper') try { for (const m of (await fs.readFile(v.path, 'utf8')).matchAll(/^\s*FILE "([^"]+)"/gm)) { const f = path.resolve(d, m[1].replace(/\\/g, path.sep)); if (inside(f, s.root)) try { if ((await fs.stat(f)).isFile()) out.add(f); } catch {} } } catch {}
  }
  for (const a of s.audio) out.add(a.path);
}

async function run({ dest, roots, songs, all, onProgress, cancelled }) {
  const err = await check(dest, roots); if (err) return { error: err };
  const set = new Set(), bad = [], L = labels(roots), base = path.join(dest, NAME), D = new Date(), z = n => String(n).padStart(2, '0');
  const stamp = `${D.getFullYear()}-${z(D.getMonth() + 1)}-${z(D.getDate())} ${z(D.getHours())}.${z(D.getMinutes())}.${z(D.getSeconds())}`;
  if (songs) for (const s of songs) await filesOf(s, all, set, bad); else for (const r of roots) await walk(r, set, bad);
  const todo = []; let total = 0;
  for (const f of set) {
    if (cancelled()) return { cancelled: true };
    const root = roots.filter(r => inside(f, r)).sort((a, b) => b.length - a.length)[0]; if (!root) continue;
    let st; try { st = await fs.stat(f); } catch { bad.push(f); continue; }
    const rel = path.join(L.get(root), path.relative(root, f)), to = path.join(base, rel);
    let old = null; try { old = await fs.stat(to); } catch {}
    if (old && old.size === st.size && Math.abs(old.mtimeMs - st.mtimeMs) < 2100) continue;
    todo.push({ f, to, rel, old: !!old, size: st.size, st }); total += st.size;
  }
  try { const v = await fs.statfs(dest); if (v.bavail * v.bsize < total + 5e7) return { error: 'space', need: total }; } catch {}
  for (const d of set.dirs || []) { const root = roots.filter(r => inside(d, r)).sort((a, b) => b.length - a.length)[0]; if (root) await fs.mkdir(path.join(base, L.get(root), path.relative(root, d)), { recursive: true }).catch(() => {}); }
  let done = 0, copied = 0; onProgress(0);
  for (const t of todo) {
    if (cancelled()) return { cancelled: true, copied };
    const tmp = t.to + '.parcial';
    try {
      await fs.mkdir(path.dirname(t.to), { recursive: true });
      await fs.copyFile(t.f, tmp);
      if ((await fs.stat(tmp)).size !== (await fs.stat(t.f)).size) throw new Error('incompleto');
      await fs.chmod(tmp, 0o644).catch(() => {}); await fs.utimes(tmp, t.st.atime, t.st.mtime);
      if (t.old) { const o = path.join(base, OLD, stamp, t.rel); await fs.mkdir(path.dirname(o), { recursive: true }); await fs.rename(t.to, o); }
      await fs.rename(tmp, t.to); copied++;
    } catch { await fs.rm(tmp, { force: true }).catch(() => {}); bad.push(t.f); try { await fs.access(dest); } catch { return { error: 'dest', copied }; } }
    done += t.size; onProgress(total ? done / total : 1);
  }
  return { copied, failed: bad.length, total: set.size, folder: base };
}
module.exports = { run, check, sameDisk };
