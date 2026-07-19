// Headless smoke test: load the renderer, verify shim+libs+engine wired, and
// round-trip a real GET_STATE message popup->engine. Exits non-zero on failure.
const { app, BrowserWindow } = require('electron');
const path = require('path');
app.disableHardwareAcceleration();
const errors = [];
app.whenReady().then(() => {
  const w = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, nodeIntegration: false, webSecurity: false } });
  w.webContents.on('console-message', (_e, level, message) => { if (level >= 2) errors.push('[console' + level + '] ' + message); });
  w.webContents.on('did-fail-load', (_e, code, desc, url) => errors.push('did-fail-load ' + code + ' ' + desc + ' ' + url));
  w.webContents.on('render-process-gone', (_e, d) => errors.push('render-process-gone ' + JSON.stringify(d)));
  w.webContents.on('did-finish-load', async () => {
    try {
      await new Promise((r) => setTimeout(r, 2500));
      const probe = await w.webContents.executeJavaScript(`({
        chromeShim: (typeof chrome!=='undefined') && !!(chrome.runtime && chrome.storage && chrome.storage.local && chrome.alarms && chrome.action),
        ethers: typeof ethers!=='undefined',
        nacl: typeof nacl!=='undefined',
        sendMsg: typeof sendMsg==='function'
      })`);
      probe.getState = await w.webContents.executeJavaScript(
        `new Promise(res=>{ try{ chrome.runtime.sendMessage({type:'GET_STATE'}, r=>res(r)); }catch(e){ res({error:String(e)}); } })`
      );
      console.log('PROBE ' + JSON.stringify(probe));
    } catch (err) { errors.push('probe-threw ' + err.message); }
    console.log('ERRORS ' + JSON.stringify(errors));
    app.exit(errors.length ? 1 : 0);
  });
  w.loadFile(path.join(__dirname, 'renderer', 'index.html'));
});
setTimeout(() => { console.log('TIMEOUT ' + JSON.stringify(errors)); app.exit(2); }, 25000);
