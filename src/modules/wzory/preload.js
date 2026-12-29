'use strict';
// Most modułu Wzory z procesem głównym Djina.
const { contextBridge, ipcRenderer } = require('electron');

const call = async (channel, ...args) => {
  const r = await ipcRenderer.invoke(channel, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.data;
};

contextBridge.exposeInMainWorld('api', {
  info: () => call('app:info'),
  getState: () => call('state:get'),
  setSettings: (patch) => call('settings:set', patch),
  studentsPool: () => call('students:pool'),
  studentDocs: (personal) => call('student:docs', personal),
  saveStudent: (s) => call('student:save', s),
  importStudents: (list) => call('students:import', list),
  saveDraft: (d) => call('draft:save', d),
  getDraft: (id) => call('draft:get', id),
  deleteDraft: (id) => call('draft:delete', id),
  pickFiles: (kind) => call('file:pick', kind),
  analyzeDocx: (src) => call('docx:analyze', src),
  docxText: (b64) => call('docx:text', b64),
  saveOwnTemplate: (t) => call('template:saveOwn', t),
  ownTemplateFile: (id) => call('template:file', id),
  deleteOwnTemplate: (id) => call('template:deleteOwn', id),
  fillDocx: (o) => call('docx:fill', o),
  saveFile: (f) => call('file:save', f),
  saveAll: (o) => call('files:saveAll', o),
  savePdf: (f) => call('file:savePdf', f),
  aiRun: (req, student) => call('ai:run', req, student),
  aiStatus: () => call('ai:status'),
  openModule: (id, start) => call('open:module', id, start),
  showFile: (p) => call('shell:showFile', p),
  openFile: (p) => call('shell:openFile', p)
});
