// Prepara app/ con la versión compilada y firmada. Uso: LLAVE=ruta node tools/publicar.mjs destino "nota" "nota"
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const [, , out, ...notes] = process.argv, root = path.resolve(import.meta.dirname, '..'), pk = JSON.parse(fs.readFileSync(root + '/package.json')), files = [], key = fs.readFileSync(process.env.LLAVE);
fs.rmSync(out, { recursive: true, force: true });
const put = (p, b) => { const o = path.join(out, p); fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, b); files.push({ p, s: crypto.createHash('sha256').update(b).digest('hex') }); };
const walk = d => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) e.isDirectory() ? walk(d + '/' + e.name) : put(d + '/' + e.name, fs.readFileSync(path.join(root, d, e.name))); };
walk('dist'); walk('electron'); put('build/icon.png', fs.readFileSync(root + '/build/icon.png')); put('package.json', Buffer.from(JSON.stringify({ name: 'maqueta', productName: 'Maqueta', version: pk.version, main: 'electron/boot.js' })));
const runtime = JSON.parse(fs.readFileSync(root + '/node_modules/electron/package.json')).version.split('.')[0], data = JSON.stringify({ version: pk.version, runtime, notes, files });
fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({ data, sig: crypto.sign(null, Buffer.from(data), key).toString('base64') })); console.log(pk.version, files.length, 'archivos');
