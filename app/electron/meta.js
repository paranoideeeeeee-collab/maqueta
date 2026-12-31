// Lee metadatos de los proyectos. SOLO LECTURA: nunca abre un archivo para escribir.
const fs = require('fs'), zlib = require('zlib'), readline = require('readline');
const uniq = a => [...new Set(a.map(s => s.trim()).filter(Boolean))].sort((x, y) => x.localeCompare(y));
const num = v => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 && n < 1000 ? Math.round(n * 100) / 100 : null; };
const xml = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

async function lines(stream, fn) {
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let err; stream.on('error', e => { err = e; rl.close(); });
  for await (const l of rl) if (fn(l) === false) break;
  if (err) throw err;
}

async function rpp(file) {
  const m = { bpm: null, tracks: 0, app: null, plugins: [] };
  await lines(fs.createReadStream(file, 'utf8'), l => {
    if (l.length > 2000) return;
    const t = l.trimStart();
    if (t.startsWith('<REAPER_PROJECT')) { const v = t.match(/"(\d+\.\d+)/); m.app = 'Reaper' + (v ? ' ' + v[1] : ''); }
    else if (m.bpm === null && t.startsWith('TEMPO ')) m.bpm = num(t.split(/\s+/)[1]);
    else if (/^<TRACK\b/.test(t)) m.tracks++;
    else if (/^<(VST|AU|CLAP|LV2|DX) /.test(t)) {
      const n = t.match(/^<\w+ (?:"([^"]*)"|'([^']*)'|`([^`]*)`|(\S+))/);
      const raw = n && (n[1] || n[2] || n[3] || n[4]);
      if (raw) m.plugins.push(raw.replace(/^(VST3?i?|AUi?|CLAPi?|LV2i?|DXi?):\s*/, '').replace(/(\s*\([^()]*\)){1,2}\s*$/, '').replace(/^#/, ''));
    }
  });
  return m;
}

async function als(file) {
  const m = { bpm: null, tracks: 0, app: null, plugins: [] };
  let tempo = false, plug = 0;
  const src = fs.createReadStream(file), gz = zlib.createGunzip();
  src.on('error', e => gz.destroy(e)); src.pipe(gz);
  await lines(gz, l => {
    if (l.length > 4000) return;
    if (!m.app && l.includes('Creator="')) m.app = xml(l.match(/Creator="([^"]*)"/)[1]).replace(/^(Ableton Live \d+(\.\d+)?).*/, '$1');
    else if (/<(Audio|Midi)Track Id=/.test(l)) m.tracks++;
    else if (m.bpm === null && l.includes('<Tempo>')) tempo = true;
    else if (tempo && /<(Manual|FloatEvent) .*Value="/.test(l)) { m.bpm = num(l.match(/Value="([^"]*)"/)[1]); tempo = false; }
    else if (l.includes('<PlugName Value="')) m.plugins.push(xml(l.match(/Value="([^"]*)"/)[1]));
    else if (/<(Vst3|Au)PluginInfo /.test(l)) plug = 1;
    else if (/<\/(Vst3|Au)PluginInfo>/.test(l)) plug = 0;
    else if (plug && l.includes('<Name Value="')) { const n = l.match(/Value="([^"]*)"/)[1]; if (n) { m.plugins.push(xml(n)); plug = 0; } }
  });
  src.destroy();
  return m;
}

async function flp(file) {
  const b = await fs.promises.readFile(file);
  if (b.toString('latin1', 0, 4) !== 'FLhd') throw new Error('no es un flp');
  const m = { bpm: null, tracks: b.readUInt16LE(10), app: null, plugins: [], hours: null };
  let p = 8 + b.readUInt32LE(4);
  if (b.toString('latin1', p, p + 4) !== 'FLdt') return m;
  p += 8;
  let uni = false, coarse = 0, fine = 0, internal = '';
  const str = d => (uni ? d.toString('utf16le') : d.toString('latin1')).replace(/\0+$/, '');
  while (p < b.length) {
    const id = b[p++];
    if (id < 64) p += 1;
    else if (id < 128) { if (id === 66) coarse = b.readUInt16LE(p); if (id === 93) fine = b.readUInt16LE(p); p += 2; }
    else if (id < 192) { if (id === 156) m.bpm = num(b.readUInt32LE(p) / 1000); p += 4; }
    else {
      let len = 0, sh = 0, c;
      do { c = b[p++]; len += (c & 127) * 2 ** sh; sh += 7; } while (c & 128 && p < b.length);
      const d = b.subarray(p, p + len); p += len;
      if (id === 199) { const v = d.toString('latin1').replace(/\0+$/, ''); uni = +v.split('.')[0] > 11 || /^11\.[5-9]/.test(v); m.app = 'FL Studio ' + v.split('.').slice(0, 2).join('.'); }
      else if (id === 201) { internal = str(d); if (internal && internal !== 'Fruity Wrapper') m.plugins.push(internal); }
      else if (id === 203 && internal === 'Fruity Wrapper') { m.plugins.push(str(d)); internal = ''; }
      else if (id === 237 && d.length >= 16) { const h = d.readDoubleLE(8) * 24; if (h > 0 && h < 20000) m.hours = Math.round(h * 10) / 10; }
    }
  }
  if (m.bpm === null && coarse) m.bpm = num(coarse + fine / 1000);
  return m;
}

async function read(file) {
  const ext = file.slice(file.lastIndexOf('.') + 1).toLowerCase();
  const fn = { rpp, als, flp }[ext];
  if (!fn) return {};
  const m = await fn(file);
  m.plugins = uniq(m.plugins).slice(0, 80);
  return m;
}
module.exports = { read };

const { parentPort, isMainThread } = require('worker_threads');
if (!isMainThread && parentPort) parentPort.on('message', async ({ job, files }) => {
  let i = 0;
  await Promise.all([0, 1, 2].map(async () => {
    while (i < files.length) {
      const f = files[i++]; let meta;
      try { meta = await read(f.path); } catch { meta = { bad: true }; }
      parentPort.postMessage({ job, path: f.path, stamp: f.stamp, meta });
    }
  }));
  parentPort.postMessage({ job, done: true });
});
