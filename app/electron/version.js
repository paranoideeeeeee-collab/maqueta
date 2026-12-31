// Lo común entre arrancar y actualizar: comprobar firma y archivos.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), KEY = require('./clave');
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const safe = p => /^[\w@.-]+(\/[\w@.-]+)*$/.test(p) && !p.split('/').some(x => /^\.+$/.test(x));
function open(text) { // devuelve el contenido solo si la firma es buena
  const { data, sig } = JSON.parse(text); if (!crypto.verify(null, Buffer.from(data), KEY, Buffer.from(sig, 'base64'))) throw new Error('firma');
  const m = JSON.parse(data); if (!/^\d+\.\d+\.\d+$/.test(m.version) || !m.files.every(f => safe(f.p)) || !m.files.some(f => f.p === 'electron/main.js')) throw new Error('contenido'); return m;
}
const fits = m => String(m.runtime) === process.versions.electron.split('.')[0];
function whole(dir) { const m = open(fs.readFileSync(path.join(dir, 'version.json'), 'utf8')); for (const f of m.files) if (sha(fs.readFileSync(path.join(dir, f.p))) !== f.s) throw new Error('archivo ' + f.p); return m; }
module.exports = { newer, sha, open, fits, whole };
