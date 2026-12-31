// Recorre carpetas y agrupa versiones. SOLO LECTURA (readdir + stat).
const fs = require('fs/promises'), path = require('path');
const DAW = { rpp: 'reaper', als: 'ableton', flp: 'fl', logicx: 'logic', cpr: 'cubase', bwproject: 'bitwig', ptx: 'protools', song: 'studioone', reason: 'reason' };
const AUDIO = new Set(['wav', 'mp3', 'flac', 'ogg', 'm4a', 'opus']);
const SKIP = new Set(['node_modules', 'backup', 'backups', 'ableton project info', '$recycle.bin', 'system volume information']);
const RENDER = /^(renders?|rendered|bounces?|exports?|mixdowns?|mix(es)?|masters?|demos?|previews?)$/i;
const COVER = /^(cover|portada|folder|front|artwork|caratula|carátula)\.(jpe?g|png|webp)$/i;
const JUNK = /\((autosaved|overwritten|recovered)[^)]*\)|\[\d{4}-\d\d-\d\d \d{6}\]|^\._/i;
const ext = n => { const i = n.lastIndexOf('.'); return i < 1 ? '' : n.slice(i + 1).toLowerCase(); };
const stem = n => { const i = n.lastIndexOf('.'); return i < 1 ? n : n.slice(0, i); };
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const TAIL = /(?:[\s_\-.([]+(?:v|ver|version|versión)[\s._-]*\d+(?:\.\d+)*[)\]]?|[\s_\-.([]+(?:final|copia|copy|old|viejo|nuevo)(?:[\s_-]*\(?\d+\)?)?[)\]]?|(?<=\S)\s\(\d+\))$/i;
const z = n => String(n).padStart(2, '0'), day = ms => { const d = new Date(ms); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const base = s => { let p; let r = s; do { p = r; r = r.replace(TAIL, ''); } while (r !== p && r); return r || s; };

async function scan(roots, group = true) {
  const songs = [], covers = {}, missing = [], seen = new Set();
  async function walk(dir, root, depth) {
    if (depth > 14 || seen.has(dir)) return; seen.add(dir);
    let ents; try { ents = await fs.readdir(dir, { withFileTypes: true }); } catch (e) { if (depth === 0) missing.push(root); return; }
    const live = ents.some(e => e.name === 'Ableton Project Info');
    const projs = [], audio = [], dirs = [], traces = [];
    for (const e of ents) {
      const n = e.name;
      if (n.startsWith('.')) continue;
      const x = ext(n), full = path.join(dir, n);
      if (e.isDirectory()) { if (x === 'logicx') projs.push([n, x]); else if (/^backups?$/i.test(n)) traces.push(full + path.sep); else if (!SKIP.has(n.toLowerCase()) && !(live && n === 'Samples')) dirs.push(n); continue; }
      if (!e.isFile()) continue;
      if (DAW[x] && x !== 'logicx' && !JUNK.test(n)) projs.push([n, x]);
      else if (JUNK.test(n) || /^(rpp-bak|rpp-undo)$/.test(x)) traces.push(full);
      else if (AUDIO.has(x)) audio.push({ path: full, name: stem(n) });
      else if (COVER.test(n)) covers[dir] = full;
    }
    if (projs.length) {
      for (const d of dirs) if (RENDER.test(d)) {
        try { for (const f of await fs.readdir(path.join(dir, d), { withFileTypes: true })) if (f.isFile() && !f.name.startsWith('.') && AUDIO.has(ext(f.name))) audio.push({ path: path.join(dir, d, f.name), name: stem(f.name), render: true }); } catch {}
      }
      const stems = new Set(projs.map(([n, x]) => stem(n).toLowerCase() + '.' + x)), groups = new Map();
      for (const [n, x] of projs) {
        const file = path.join(dir, n); let st; try { st = await fs.stat(file); } catch { continue; }
        let b = stem(n);
        if (group) { b = base(b); const u = b.match(/^(.+)_\d{1,3}$/); if (u && stems.has(u[1].toLowerCase() + '.' + x)) b = u[1]; }
        const key = path.join(dir, b.toLowerCase()) + '.' + x;
        if (!groups.has(key)) groups.set(key, { key, base: b, daw: DAW[x], dir, root, versions: [] });
        groups.get(key).versions.push({ path: file, name: stem(n), mtime: st.mtimeMs, size: st.size });
      }
      const own = new Map();
      const list = [...groups.values()];
      for (const a of audio) { // cada audio va a la canción con el nombre más parecido
        const na = norm(a.name); let best = null, bl = 0;
        for (const g of list) { const ng = norm(g.base); if (ng && ng.length > bl && na.startsWith(ng)) { best = g; bl = ng.length; } }
        if (!best && list.length === 1 && (a.render || /\.mp3$/i.test(a.path))) best = list[0];
        if (best) { try { a.mtime = (await fs.stat(a.path)).mtimeMs; } catch { continue; } if (!own.has(best)) own.set(best, []); own.get(best).push(a); }
      }
      // los respaldos y autoguardados cuentan qué días se trabajó
      const past = [];
      for (const t of traces) { if (!t.endsWith(path.sep)) { past.push(t); continue; } try { for (const f of await fs.readdir(t, { withFileTypes: true })) if (f.isFile() && (DAW[ext(f.name)] || /^rpp-bak$/.test(ext(f.name)))) past.push(path.join(t, f.name)); } catch {} }
      for (const g of list) g.days = new Set([...g.versions.map(v => v.mtime), ...(own.get(g) || []).map(a => a.mtime)].map(day));
      for (const f of past) {
        const n = path.basename(f), l = stem(n).toLowerCase(); let best = null;
        for (const g of list) if (l.startsWith(g.base.toLowerCase()) && g.base.length > (best?.base.length || 0)) best = g;
        if (!best) continue; const m = n.match(/\[(\d{4}-\d\d-\d\d) \d{6}\]/);
        if (m) best.days.add(m[1]); else try { best.days.add(day((await fs.stat(f)).mtimeMs)); } catch {}
      }
      for (const g of list) {
        g.days = [...g.days].sort();
        g.versions.sort((a, b) => b.mtime - a.mtime);
        g.mtime = g.versions[0].mtime;
        g.audio = (own.get(g) || []).sort((a, b) => b.mtime - a.mtime).slice(0, 12).map(({ path, name }) => ({ path, name }));
        songs.push(g);
      }
    }
    for (const d of dirs) await walk(path.join(dir, d), root, depth + 1);
  }
  for (const r of [...roots].sort((a, b) => a.length - b.length)) await walk(r, r, 0);
  return { songs, covers, missing };
}
module.exports = { scan, base };
