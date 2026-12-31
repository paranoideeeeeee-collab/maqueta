const { app, BrowserWindow, ipcMain, dialog, shell, protocol, clipboard, nativeImage, nativeTheme, powerMonitor, Tray, Menu } = require('electron');
const fs = require('fs'), fsp = require('fs/promises'), path = require('path');
const { spawn } = require('child_process'), { Worker } = require('worker_threads'), { Readable } = require('stream'), crypto = require('crypto');
const { scan } = require('./scan'), backup = require('./backup'), activity = require('./activity'), update = require('./update');
const VERSION = update.VERSION;

app.setName('Maqueta'); app.setAppUserModelId('app.maqueta.hub');
if (process.env.MAQUETA_DATA) app.setPath('userData', process.env.MAQUETA_DATA);
const LEAVE = process.argv.includes('--salir'), HIDDEN = process.argv.includes('--oculta'); // --salir lo usa el instalador para cerrar la app al actualizar
if (!app.requestSingleInstanceLock() || LEAVE) app.exit(0);
protocol.registerSchemesAsPrivileged([{ scheme: 'mq', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } }]);

// Todo lo que la app escribe vive aquí, en su propia carpeta de datos. Nunca en las carpetas de música.
const dir = app.getPath('userData'), F = { data: path.join(dir, 'biblioteca.json'), cache: path.join(dir, 'cache.json'), win: path.join(dir, 'ventana.json') };
const covers = path.join(dir, 'portadas');
fs.mkdirSync(covers, { recursive: true });
const readJson = (f, d) => { for (const x of [f, f + '.bak']) try { return JSON.parse(fs.readFileSync(x, 'utf8')); } catch {} return d; };
const writeJson = (f, o, bak) => { const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(o)); if (bak && fs.existsSync(f)) fs.copyFileSync(f, f + '.bak'); fs.renameSync(t, f); };

let quitting = false, working = false, copying = false, tray = null, stopCopy = false;
let win, data = readJson(F.data, null), cache = readJson(F.cache, { songs: [], covers: {}, meta: {} });
// al estrenar versión se guarda una copia de la biblioteca tal como estaba
if (data && data.app !== VERSION) try { fs.writeFileSync(path.join(dir, `biblioteca antes de ${VERSION}.json`), JSON.stringify(data)); } catch {}
const known = new Set(), media = new Set();
function register() {
  known.clear();
  for (const s of cache.songs) { for (const v of s.versions) known.add(v.path); for (const a of s.audio) media.add(a.path); }
  for (const c of Object.values(cache.covers)) media.add(c);
  for (const s of Object.values(data?.songs || {})) if (s.audio) media.add(s.audio);
}
const withMeta = () => ({ covers: cache.covers, songs: cache.songs.map(s => ({ ...s, versions: s.versions.map(v => ({ ...v, meta: cache.meta[v.path]?.meta || null })) })) });

const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', woff: 'font/woff', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', wav: 'audio/wav', mp3: 'audio/mpeg', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4' };
async function serve(file, req) {
  let st; try { st = await fsp.stat(file); } catch { return new Response('', { status: 404 }); }
  const h = { 'content-type': MIME[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'access-control-allow-origin': '*' };
  const r = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  let a = 0, b = st.size - 1, status = 200;
  if (r && (r[1] || r[2])) {
    if (r[1]) { a = +r[1]; if (r[2]) b = Math.min(b, +r[2]); } else a = Math.max(0, st.size - +r[2]);
    if (a > b) return new Response('', { status: 416, headers: { 'content-range': `bytes */${st.size}` } });
    status = 206; h['content-range'] = `bytes ${a}-${b}/${st.size}`;
  }
  h['content-length'] = String(Math.max(0, b - a + 1));
  return new Response(st.size ? Readable.toWeb(fs.createReadStream(file, { start: a, end: b })) : '', { status, headers: h });
}
function handle(req) {
  const u = new URL(req.url);
  if (u.host === 'app') {
    const root = path.join(__dirname, '..', 'dist'), f = path.join(root, decodeURIComponent(u.pathname));
    return f.startsWith(root) ? serve(f, req) : new Response('', { status: 403 });
  }
  if (u.host === 'cover') return serve(path.join(covers, path.basename(decodeURIComponent(u.pathname))), req);
  const p = u.searchParams.get('p');
  return p && media.has(p) ? serve(p, req) : new Response('', { status: 403 });
}

function create() {
  const w = readJson(F.win, {}), mac = process.platform === 'darwin';
  const dark = data?.settings?.theme === 'dark' || (data?.settings?.theme !== 'light' && nativeTheme.shouldUseDarkColors);
  win = new BrowserWindow({
    width: w.width || 1080, height: w.height || 740, minWidth: 720, minHeight: 540, show: false, center: true,
    frame: mac, titleBarStyle: mac ? 'hiddenInset' : 'default', trafficLightPosition: { x: 18, y: 18 }, fullscreenable: false,
    backgroundColor: dark ? '#141518' : '#e2e4e8', icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  win.removeMenu?.();
  const quiet = first && (HIDDEN || (mac && app.getLoginItemSettings().wasOpenedAtLogin)); first = false;
  win.once('ready-to-show', () => { if (!quiet) win.show(); }); if (quiet) showTray(true);
  for (const e of ['query-session-end', 'session-end']) win.on(e, () => { quitting = true; });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.on('close', e => {
    // se queda junto al reloj si abre con Windows, o mientras haya un programa de música abierto
    if (!quitting && (working || copying || auto)) { e.preventDefault(); win.hide(); showTray(); return; } if (!win.isMaximized()) { const { width, height } = win.getBounds(); try { writeJson(F.win, { width, height }); } catch {} } });
  win.loadURL('mq://app/index.html');
}

// Metadatos en segundo plano, con caché por fecha y tamaño
let worker, job = 0;
function readMeta() {
  const files = [];
  for (const s of cache.songs) for (const v of s.versions) { const stamp = v.mtime + ':' + v.size; if (cache.meta[v.path]?.stamp !== stamp) files.push({ path: v.path, stamp, t: v.mtime }); }
  files.sort((a, b) => b.t - a.t);
  const saveCache = () => { try { writeJson(F.cache, cache); } catch {} };
  for (const k of Object.keys(cache.meta)) if (!known.has(k)) delete cache.meta[k];
  if (!files.length) return saveCache();
  worker?.terminate();
  worker = new Worker(path.join(__dirname, 'meta.js'));
  const id = ++job; let buf = {}, t = null;
  const flush = () => { t = null; const b = buf; buf = {}; if (!win?.isDestroyed()) win?.webContents.send('meta', b); };
  worker.on('message', m => {
    if (m.job !== id) return;
    if (m.done) { if (t) clearTimeout(t); flush(); saveCache(); worker.terminate(); worker = null; return; }
    cache.meta[m.path] = { stamp: m.stamp, meta: m.meta }; buf[m.path] = m.meta;
    t ||= setTimeout(flush, 250);
  });
  worker.on('error', () => { worker = null; });
  worker.postMessage({ job: id, files });
}

const h = (n, f) => ipcMain.handle(n, (_e, ...a) => f(...a));
let was = data?.app;
h('load', () => { setTimeout(() => global.MAQUETA?.healthy(), 4000); return { was, data, platform: process.platform, version: VERSION, ...withMeta() }; });
h('save', d => { d.app = VERSION; data = d; register(); writeJson(F.data, d, true); });
ipcMain.on('saveSync', (e, d) => { d.app = VERSION; data = d; try { writeJson(F.data, d, true); } catch {} e.returnValue = true; });
let scanning = Promise.resolve();
h('scan', (roots, group) => (scanning = scanning.catch(() => {}).then(async () => {
  const r = await scan(roots, group);
  // una unidad desconectada no borra nada: se conserva lo último que se vio
  const keep = cache.songs.filter(s => r.missing.includes(s.root)).map(s => ({ ...s, offline: true }));
  cache.songs = [...r.songs, ...keep]; cache.covers = { ...Object.fromEntries(Object.entries(cache.covers).filter(([d]) => keep.some(s => s.dir.startsWith(d)))), ...r.covers };
  register(); readMeta();
  return { ...withMeta(), missing: r.missing };
})));
h('pickFolders', async () => (await dialog.showOpenDialog(win, { properties: ['openDirectory', 'multiSelections'] })).filePaths);
h('onlyDirs', ps => ps.filter(p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } }));
async function importImage(p) {
  const img = nativeImage.createFromPath(p), id = crypto.randomBytes(8).toString('hex');
  if (!img.isEmpty()) {
    const { width, height } = img.getSize(), k = 900 / Math.min(width, height), name = id + '.jpg';
    const png = /\.png$/i.test(p);
    const out = k < 1 ? img.resize({ width: Math.round(width * k), height: Math.round(height * k), quality: 'best' }) : img;
    const n = png ? id + '.png' : name;
    await fsp.writeFile(path.join(covers, n), png ? out.toPNG() : out.toJPEG(90)); return n;
  }
  const x = path.extname(p).toLowerCase(); if (!['.webp', '.gif', '.avif', '.jpg', '.jpeg', '.png'].includes(x)) return null;
  await fsp.copyFile(p, path.join(covers, id + x)); return id + x;
}
h('importImage', importImage);
h('pickImage', async () => { const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'] }] }); return r.filePaths[0] ? importImage(r.filePaths[0]) : null; });
h('pickAudio', async from => { const r = await dialog.showOpenDialog(win, { defaultPath: from, properties: ['openFile'], filters: [{ name: 'Audio', extensions: ['wav', 'mp3', 'flac', 'ogg', 'm4a', 'opus'] }] }); const p = r.filePaths[0]; if (p) media.add(p); return p || null; });
h('pickApp', async () => { const mac = process.platform === 'darwin', win32 = process.platform === 'win32'; const r = await dialog.showOpenDialog(win, { defaultPath: mac ? '/Applications' : win32 ? process.env.ProgramFiles : '/usr/bin', properties: ['openFile'], filters: win32 ? [{ name: 'Programas', extensions: ['exe'] }] : [] }); return r.filePaths[0] || null; });
h('launch', async (p, exe) => {
  if (!known.has(p)) return 'missing';
  if (!fs.existsSync(p)) return 'missing';
  if (exe) {
    if (!fs.existsSync(exe)) return 'app';
    return new Promise(ok => {
      const c = process.platform === 'darwin' && exe.endsWith('.app') ? spawn('open', ['-a', exe, p], { detached: true, stdio: 'ignore' }) : spawn(exe, [p], { detached: true, stdio: 'ignore', cwd: path.dirname(exe) });
      c.once('error', () => ok('app')); c.once('spawn', () => { c.unref(); ok(''); });
    });
  }
  return (await shell.openPath(p)) ? 'assoc' : '';
});
// — tiempo de estudio —
const icon = n => nativeImage.createFromPath(path.join(__dirname, '..', 'build', 'icon.png')).resize({ width: n, height: n, quality: 'best' });
const unhide = () => { if (win.isMinimized()) win.restore(); win.show(); win.focus(); tray?.destroy(); tray = null; };
// — abrir con Windows — se registra una sola vez: si la apagas (aquí o en Windows), se respeta
let auto = false, first = true;
const real = process.platform !== 'linux', login = require('./login')(app, process.platform);
const autoRead = () => { try { auto = real ? login.read() : !!cache.auto; } catch { auto = false; } return auto; };
const autoSet = on => { try { if (real) login.write(on); } catch {} cache.auto = on; try { writeJson(F.cache, cache); } catch {} return autoRead(); };
h('autostart', on => typeof on === 'boolean' ? autoSet(on) : autoRead());
function showTray(silent) {
  if (tray) return; tray = new Tray(icon(process.platform === 'darwin' ? 18 : 32)); tray.setToolTip('Maqueta');
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Abrir', click: unhide }, { label: 'Salir', click: () => app.quit() }])); tray.on('click', unhide);
  if (process.platform === 'win32' && !cache.told && !silent) { cache.told = true; tray.displayBalloon({ title: 'Maqueta', content: 'Sigo contando tu tiempo desde aquí.', icon: icon(64), noSound: true }); }
}
const leave = () => { if (win && !win.isDestroyed() && !win.isVisible() && !win.isMinimized() && tray && !working && !copying && !auto) setTimeout(() => app.quit(), 1500); };
let ticking = false;
async function tick() {
  if (ticking || !win || win.isDestroyed()) return; ticking = true;
  try {
    const on = data?.settings?.track !== false ? await activity.open(data?.settings?.apps) : [];
    if (on) { working = on.length > 0; win.webContents.send('tick', { daws: on, idle: powerMonitor.getSystemIdleTime(), now: Date.now() }); leave(); }
  } catch {} finally { ticking = false; }
}
const EVERY = +process.env.MAQUETA_TICK || 30000;

// — respaldo —
const dest = () => data?.settings?.backup;
h('pickBackup', async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] }), p = r.filePaths[0]; if (!p) return null; const error = await backup.check(p, data?.roots || []); return { path: p, error, same: !error && await backup.sameDisk(p, data?.roots || []) }; });
h('backup', async keys => {
  if (copying) return { error: 'busy' }; if (!dest()) return { error: 'dest' };
  copying = true; stopCopy = false; let last = 0;
  try {
    const live = cache.songs.filter(s => !s.offline), songs = keys ? live.filter(s => keys.includes(s.key)) : null;
    return await backup.run({ dest: dest(), roots: data.roots, songs, all: live, cancelled: () => stopCopy, onProgress: p => { const n = Date.now(); if (n - last > 120 || p === 1) { last = n; if (!win.isDestroyed()) win.webContents.send('copying', p); } } });
  } catch { return { error: 'fail' }; } finally { copying = false; leave(); }
});
h('stopBackup', () => { stopCopy = true; });
h('openBackup', () => { if (dest()) return shell.openPath(path.join(dest(), 'Respaldo Maqueta')); });
// — actualizaciones —
const look = async () => { const r = await update.check(); if (r.state === 'ready' && win && !win.isDestroyed()) win.webContents.send('update', r); return r; };
h('checkUpdate', look);
h('applyUpdate', () => { app.relaunch({ args: process.argv.slice(1).filter(a => a !== '--oculta') }); quitting = true; app.quit(); });
if (app.isPackaged) { setTimeout(look, 15000); setInterval(look, 3 * 36e5); }
h('reveal', p => { if (known.has(p)) shell.showItemInFolder(p); });
h('copy', t => clipboard.writeText(String(t)));
h('win', a => { if (a === 'min') win.minimize(); if (a === 'close') win.close(); if (a === 'max') win.isMaximized() ? win.unmaximize() : win.maximize(); });

app.on('second-instance', (_e, argv) => { if (argv.includes('--salir')) return app.quit(); if (win && !argv.includes('--oculta')) unhide(); });
app.on('before-quit', () => { quitting = true; });
app.whenReady().then(() => { if (app.isPackaged && cache.auto === undefined) autoSet(true); else autoRead(); register(); protocol.handle('mq', handle); create(); setInterval(tick, EVERY); setTimeout(tick, 2500); app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) create(); else unhide(); }); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
