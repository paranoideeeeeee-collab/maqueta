// Actualizaciones desde GitHub. Solo baja el código de la app (texto), revisa la firma y lo deja listo para el siguiente arranque.
const { net } = require('electron'), fs = require('fs'), fsp = require('fs/promises'), path = require('path'), V = require('./version');
const FEED = process.env.MAQUETA_FEED || 'https://raw.githubusercontent.com/paranoideeeeeee-collab/maqueta/main/app/';
const HERE = path.join(__dirname, '..'), VERSION = require('../package.json').version;
const get = async p => { const r = await net.fetch(FEED + p, { cache: 'no-store', signal: AbortSignal.timeout(45000) }); if (!r.ok) throw new Error('http ' + r.status); return Buffer.from(await r.arrayBuffer()); };
let busy = null;
async function run() {
  const B = global.MAQUETA; if (!B) return { state: 'dev' };
  let text, m; try { text = (await get('version.json')).toString('utf8'); } catch (e) { return { state: /404/.test(e.message) ? 'latest' : 'offline' }; }
  try { m = V.open(text); } catch { return { state: 'invalid' }; }
  if (!V.newer(m.version, VERSION) || B.bad().includes(m.version)) return { state: 'latest' };
  if (!V.fits(m)) return { state: 'installer', version: m.version };
  const to = path.join(B.root, m.version), done = { state: 'ready', version: m.version, notes: m.notes || [] };
  try { V.whole(to); return done; } catch {}
  const tmp = path.join(B.root, 'parcial'); await fsp.rm(tmp, { recursive: true, force: true });
  try {
    for (const f of m.files) {
      let b = null; try { const x = fs.readFileSync(path.join(HERE, f.p)); if (V.sha(x) === f.s) b = x; } catch {} // lo que no cambió no se descarga
      if (!b) { b = await get(f.p.split('/').map(encodeURIComponent).join('/')); if (V.sha(b) !== f.s) throw new Error('no coincide ' + f.p); }
      const o = path.join(tmp, f.p); await fsp.mkdir(path.dirname(o), { recursive: true }); await fsp.writeFile(o, b);
    }
    await fsp.writeFile(path.join(tmp, 'version.json'), text); V.whole(tmp);
    await fsp.rm(to, { recursive: true, force: true }); await fsp.rename(tmp, to); return done;
  } catch { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); return { state: 'offline' }; }
}
module.exports = { VERSION, check: () => (busy ||= run().finally(() => { busy = null; })) };
