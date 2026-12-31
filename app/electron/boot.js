// Arranque: usa la actualización más nueva que esté completa y firmada; si una no arranca, vuelve sola a la anterior.
const { app } = require('electron'), fs = require('fs'), path = require('path'), V = require('./version');
app.setName('Maqueta'); if (process.env.MAQUETA_DATA) app.setPath('userData', process.env.MAQUETA_DATA);
if (!app.requestSingleInstanceLock() || process.argv.includes('--salir')) app.exit(0);
else {
  const own = require('../package.json').version, root = path.join(app.getPath('userData'), 'codigo'), F = path.join(root, 'estado.json');
  let st = { tries: {}, bad: [] }; try { st = { ...st, ...JSON.parse(fs.readFileSync(F, 'utf8')) }; } catch {}
  const save = () => { try { fs.mkdirSync(root, { recursive: true }); fs.writeFileSync(F, JSON.stringify(st)); } catch {} };
  let all = []; try { all = fs.readdirSync(root).filter(n => /^\d+\.\d+\.\d+$/.test(n)); } catch {}
  for (const n of all) if (!V.newer(n, own)) fs.rmSync(path.join(root, n), { recursive: true, force: true }); // ya viene en el instalador
  let pick = null;
  for (const n of all.filter(n => V.newer(n, own) && !st.bad.includes(n)).sort((a, b) => V.newer(a, b) ? -1 : 1)) {
    if ((st.tries[n] || 0) >= 2) { st.bad.push(n); save(); continue; }
    try { const m = V.whole(path.join(root, n)); if (m.version === n && V.fits(m)) { pick = n; break; } } catch { fs.rmSync(path.join(root, n), { recursive: true, force: true }); }
  }
  global.MAQUETA = { root, bad: () => st.bad, healthy: () => { if (pick && st.tries[pick]) { delete st.tries[pick]; save(); } if (pick) for (const n of all) if (n !== pick) fs.rmSync(path.join(root, n), { recursive: true, force: true }); } };
  if (pick) { st.tries[pick] = (st.tries[pick] || 0) + 1; save(); }
  try { require(pick ? path.join(root, pick, 'electron', 'main.js') : './main.js'); }
  catch (e) { if (!pick) throw e; st.bad.push(pick); save(); app.relaunch(); app.exit(0); }
}
