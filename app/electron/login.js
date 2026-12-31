// Abrir al encender la computadora.
const NAME = 'Maqueta', ARGS = ['--oculta'];
module.exports = (app, platform) => {
  const read = () => {
    const l = app.getLoginItemSettings({ args: ARGS });
    // en Windows, openAtLogin ignora el nombre con que se registró: hay que buscar la entrada por su nombre
    return platform === 'win32' ? (l.launchItems || []).some(i => i.name === NAME && i.scope === 'user' && i.enabled) : !!l.openAtLogin;
  };
  const write = on => { app.setLoginItemSettings({ name: NAME, args: ARGS, openAtLogin: on, enabled: on }); return read(); };
  return { read, write };
};
