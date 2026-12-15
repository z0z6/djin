'use strict';
// Most powłoki Djina (intro, kafelki, pasek) z procesem głównym.
const { contextBridge, ipcRenderer } = require('electron');

const call = async (channel, ...args) => {
  const r = await ipcRenderer.invoke(channel, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.data;
};

contextBridge.exposeInMainWorld('djin', {
  info: () => call('djin:info'),
  settings: () => call('djin:settings'),
  setSettings: (patch) => call('djin:setSettings', patch),
  open: (id, start) => call('djin:open', id, start || null),
  home: () => call('djin:home'),
  ai: () => call('djin:ai'),
  windowControl: (a) => call('djin:window', a),
  openExternal: (u) => call('djin:openExternal', u),
  openData: () => call('djin:openData'),
  on: (channel, fn) => {
    if (!['djin:window', 'djin:ai', 'djin:nav'].includes(channel)) return () => {};
    const h = (_e, p) => fn(p);
    ipcRenderer.on(channel, h);
    return () => ipcRenderer.removeListener(channel, h);
  }
});
