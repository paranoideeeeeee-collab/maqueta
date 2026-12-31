// Qué programas de música están abiertos ahora mismo (solo mira la lista de procesos).
const { execFile } = require('child_process');
const P = { ableton: /^Ableton Live\b(?!.*(Index|Crash))/i, fl: /^(FL|FL64|FL64 \(scaled\)|OsxFL|FL Studio.*)$/i, reaper: /^reaper(_\w+|64)?$/i, logic: /^Logic Pro( X)?$/i, cubase: /^Cubase/i, bitwig: /^Bitwig Studio$/i, protools: /^Pro ?Tools$/i, studioone: /^Studio One$/i, reason: /^Reason( \d+)?$/i };
const run = (c, a) => new Promise(ok => execFile(c, a, { windowsHide: true, maxBuffer: 8e6, timeout: 15000 }, (e, out) => ok(e ? null : out)));
async function names() {
  if (process.platform === 'win32') { const o = await run('tasklist', ['/fo', 'csv', '/nh']); return o && o.split(/\r?\n/).map(l => (/^"([^"]+)"/.exec(l) || [])[1]).filter(Boolean); }
  const o = await run('ps', ['-axo', 'comm=']); return o && o.split('\n').map(l => l.trim()).filter(Boolean);
}
const bare = p => p.split(/[\\/]/).pop().replace(/\.(exe|app)$/i, '');
async function open(custom = {}) { // null = no se pudo saber
  const l = await names(); if (!l) return null; const n = new Set(l.map(bare));
  const mine = Object.fromEntries(Object.entries(custom).filter(([, p]) => p).map(([d, p]) => [d, bare(p).toLowerCase()]));
  return [...new Set([...Object.keys(P).filter(d => [...n].some(x => P[d].test(x))), ...Object.keys(mine).filter(d => [...n].some(x => x.toLowerCase() === mine[d]))])];
}
module.exports = { open, P };
