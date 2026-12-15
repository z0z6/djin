'use strict';
// Ikony Djina – cienka linia, w kolorze tekstu (currentColor). viewBox 24×24.
(function (root) {
  const P = {
    lamp: '<path d="M3 15.5c0-2.2 3-3.5 7-3.5 2.5 0 4.6.5 5.8 1.4L20 10.5c.6-.4 1.2.2.8.8L17.6 15c-.9 1.9-3.9 3-7.6 3-4 0-7-1.2-7-2.5Z"/><path d="M8.5 12.2c.2-1.6 1.6-2.4 3-2.4s2.8.8 3 2.4"/><path d="M11.5 9.8V8.4"/><circle cx="11.5" cy="7.5" r=".9"/><path d="M8 18.2 7 20h9l-1-1.8"/><path d="M3.3 14.8C1.6 14.3 1.4 12 3 11.6"/>',
    scroll: '<path d="M6 4h11a2 2 0 0 1 2 2v1h-3"/><path d="M6 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7"/><path d="M6 4a2 2 0 0 1 2 2v1H4"/><path d="M8 11h6M8 14h6M8 17h4"/>',
    map: '<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Z"/><path d="M9 4v14M15 6v14"/><path d="M5.5 10.5c1.5-.2 2.3.6 3 1.6M11 13.5c1.2-.3 2.2.1 3 .8M16.5 11.5l1.5-1.5"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/><circle cx="12" cy="12" r=".8"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v1.5M5 4.5l1 1.2M19 4.5l-1 1.2"/>',
    half: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17"/><path d="M12 3.5a8.5 8.5 0 0 0 0 17Z" fill="currentColor" fill-opacity=".25" stroke="none"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
    books: '<path d="M4 4.5h4v15H4zM8 6.5h4v13H8z"/><path d="m13 6.8 3.8-1 3.5 13.2-3.8 1z"/><path d="M5.5 8h1M9.5 10h1M15 9.5l2.5-.7"/>',
    stamp: '<path d="M9 4.5a3 3 0 0 1 6 0c0 1.8-1.5 3-1.5 5.5h-3C10.5 7.5 9 6.3 9 4.5Z"/><path d="M5 13h14v3.5H5z"/><path d="M6.5 19.5h11"/>',
    flask: '<path d="M9.5 3.5h5M10.5 3.5v5.2L5 18.2c-.8 1.4.2 2.3 1.6 2.3h10.8c1.4 0 2.4-.9 1.6-2.3l-5.5-9.5V3.5"/><path d="M7.5 14.5h9"/><path d="M15.5 1.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="currentColor"/>',
    users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c.4-3.3 3-5 6-5s5.6 1.7 6 5"/><circle cx="17" cy="9.5" r="2.4"/><path d="M16.5 14.2c2.4.1 4.2 1.5 4.5 4.3"/>',
    clipboard: '<rect x="5" y="4.5" width="14" height="16" rx="2"/><path d="M9 4.5V3.5h6v1"/><path d="M8.5 10l1.3 1.3L12 9M8.5 15l1.3 1.3L12 14M14 10.5h2.5M14 15.5h2.5"/>',
    sheet: '<rect x="4.5" y="3.5" width="15" height="17" rx="1.6"/><path d="M4.5 8.5h15M4.5 13h15M4.5 17.5h15M9.5 3.5v17"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12 19.5 3.5M16 7l2.5 2.5M14 9l2 2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
    chevron: '<path d="m9 5 7 7-7 7"/>',
    back: '<path d="m15 5-7 7 7 7"/>',
    sparkles: '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z"/><path d="M18.5 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/><path d="M5.5 15.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/>',
    sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    shield: '<path d="M12 3 5 6v5.5c0 4.5 3 8 7 9.5 4-1.5 7-5 7-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.5v.5"/>',
    min: '<path d="M6 12h12"/>',
    max: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
    close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>'
  };
  const icon = (name, size = 20, sw = 1.6) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
  root.dIcon = icon;
})(window);
