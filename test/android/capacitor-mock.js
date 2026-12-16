// Atrapa mostu Capacitora (Android) do testu www/ w Electronie: Filesystem/Preferences/Share w localStorage.
(function () {
  const ls = window.localStorage;
  const k = (o) => `fs:${o.directory || 'DATA'}:${o.path}`;
  const impl = {
    Filesystem: {
      readFile: (o) => { const v = ls.getItem(k(o)); if (v == null) throw new Error('File does not exist'); return { data: v }; },
      writeFile: (o) => { ls.setItem(k(o), o.data); return { uri: 'file:///mock/' + o.path }; },
      deleteFile: (o) => { ls.removeItem(k(o)); return {}; },
      readdir: (o) => ({ files: Object.keys(ls).filter((x) => x.startsWith(`fs:${o.directory || 'DATA'}:${o.path}/`)).map((x) => ({ name: x.split('/').pop(), type: 'file' })) }),
      mkdir: () => ({}), rmdir: () => ({}), stat: (o) => ({ type: 'file', size: (ls.getItem(k(o)) || '').length, uri: 'file:///mock/' + o.path }),
      rename: (o) => { const v = ls.getItem(k({ path: o.from, directory: o.directory })); ls.setItem(k({ path: o.to, directory: o.toDirectory || o.directory }), v); ls.removeItem(k({ path: o.from, directory: o.directory })); return {}; },
      copy: (o) => { ls.setItem(k({ path: o.to, directory: o.toDirectory || o.directory }), ls.getItem(k({ path: o.from, directory: o.directory }))); return {}; },
      getUri: (o) => ({ uri: 'file:///mock/' + o.path })
    },
    Preferences: {
      get: (o) => ({ value: ls.getItem('pref:' + o.key) }),
      set: (o) => { ls.setItem('pref:' + o.key, o.value); return {}; },
      remove: (o) => { ls.removeItem('pref:' + o.key); return {}; }
    },
    Share: { share: (o) => { (window.__shared = window.__shared || []).push(o); return {}; }, canShare: () => ({ value: true }) },
    App: { addListener: () => ({}) }
  };
  window.androidBridge = { postMessage() {} };
  window.Capacitor = {
    PluginHeaders: Object.entries(impl).map(([name, m]) => ({ name, methods: Object.keys(m).map((n) => ({ name: n, rtype: 'promise' })) })),
    nativePromise: async (p, m, o) => impl[p][m](o || {}),
    nativeCallback: () => 'cb'
  };
})();
