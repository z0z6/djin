const { webFrame } = require('electron');
webFrame.executeJavaScript(require('fs').readFileSync(require('path').join(__dirname, 'capacitor-mock.js'), 'utf8'));
