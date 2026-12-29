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
  pupils: () => call('djin:pupils'),
  school: () => call('djin:school'),
  setSchool: (form) => call('djin:setSchool', form),
  data: { list: () => call('djin:data:list'), preview: (sel) => call('djin:data:preview', sel), remove: (sel) => call('djin:data:remove', sel) },
  vault: {
    export: (pw) => call('djin:vault:export', pw), pick: () => call('djin:vault:pick'), open: (token, pw) => call('djin:vault:open', token, pw),
    apply: (token, sel) => call('djin:vault:apply', token, sel), cancel: (token) => call('djin:vault:cancel', token)
  },
  ai: () => call('djin:ai'),
  windowControl: (a) => call('djin:window', a),
  openExternal: (u) => call('djin:openExternal', u),
  openData: () => call('djin:openData'),
  aiCenter: {
    status: (id) => call('djin:ai:status', id),
    current: () => call('djin:ai:current'),
    consent: (id) => call('djin:ai:consent', id),
    install: (id) => call('djin:ai:install', id),
    login: (id, mode) => call('djin:ai:login', id, mode),
    code: (id, code) => call('djin:ai:code', id, code),
    cancel: (id) => call('djin:ai:cancel', id),
    logout: (id) => call('djin:ai:logout', id),
    plan: (id, v) => call('djin:ai:plan', id, v),
    setKey: (k) => call('djin:ai:setKey', k),
    setApiKey: (k) => call('djin:ai:setApiKey', k),
    test: (id) => call('djin:ai:test', id),
    use: (id) => call('djin:ai:use', id)
  },
  on: (channel, fn) => {
    if (!['djin:window', 'djin:ai', 'djin:nav', 'djin:acc', 'djin:open-ai'].includes(channel)) return () => {};
    const h = (_e, p) => fn(p);
    ipcRenderer.on(channel, h);
    return () => ipcRenderer.removeListener(channel, h);
  }
});
