import { raw } from '../core/dom.js';

// Ícones de traço (24x24), desenhados para esta interface.
const P = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.7.7 2.8 2.4 3.1 5.2"/>',
  clipboard: '<rect x="5" y="4" width="14" height="17.5" rx="2.5"/><path d="M9 4.2V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1.2M8.5 10h7M8.5 14h7M8.5 18h4"/>',
  wallet: '<path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h12.5v3.5"/><rect x="3.5" y="8" width="17.5" height="12" rx="2.5"/><path d="M16 14h2.5"/>',
  phone: '<rect x="6.5" y="2" width="11" height="20" rx="2.8"/><path d="M10.5 18.5h3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M19.5 14.6A7.5 7.5 0 0 1 9.4 4.5a7.5 7.5 0 1 0 10.1 10.1z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9.5"/><path d="m8 12.3 2.8 2.8L16.2 9.6"/>',
  clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5.2l3.3 2"/>',
  alert: '<path d="M10.3 3.8 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z"/><path d="M12 9.5v4.2M12 17.2h.01"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="11" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevL: '<path d="m15 18-6-6 6-6"/>',
  chevR: '<path d="m9 18 6-6-6-6"/>',
  chat: '<path d="M20.5 11.6a8.4 8.4 0 0 1-12.3 7.4L3.5 20.5l1.6-4.4A8.4 8.4 0 1 1 20.5 11.6Z"/><path d="M8.6 9.3c.3 2.6 2.9 5.4 5.9 5.8l1.2-1.3-2-1-.9.8c-1-.4-2-1.4-2.4-2.3l.8-.9-1-2-1.4.9Z"/>',
  pix: '<path d="M12 2.8 21.2 12 12 21.2 2.8 12Z"/><path d="m7.4 12 2.3-2.3a3.3 3.3 0 0 1 4.6 0l2.3 2.3-2.3 2.3a3.3 3.3 0 0 1-4.6 0Z"/>',
  receipt: '<path d="M6 2.5h12v19l-2.4-1.6-2.4 1.6-2.4-1.6-2.4 1.6L6 21.5Z"/><path d="M9 7.5h6M9 11.5h6M9 15.5h3.5"/>',
  download: '<path d="M12 3.5v11.5M7 10.5l5 5 5-5M4.5 20.5h15"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
  pen: '<path d="M15.2 4.4a2.1 2.1 0 0 1 3 3L8.5 17.2l-4 1 1-4Z"/><path d="M13.5 6.1l3 3"/><path d="M12.5 20.5h8"/>',
  shield: '<path d="M12 2.8 19.5 6v5.6c0 4.7-3.2 8.3-7.5 9.6-4.3-1.3-7.5-4.9-7.5-9.6V6Z"/><path d="m8.8 12.2 2.3 2.3 4.2-4.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.3 4-6.5 8-6.5s7.2 2.2 8 6.5"/>',
  login: '<path d="M14 3.5h3.5a2.5 2.5 0 0 1 2.5 2.5v12a2.5 2.5 0 0 1-2.5 2.5H14"/><path d="M3.5 12h11M10.5 7.5 15 12l-4.5 4.5"/>',
  play: '<path d="M7 4.8v14.4a.8.8 0 0 0 1.2.7l11.3-7.2a.8.8 0 0 0 0-1.4L8.2 4.1a.8.8 0 0 0-1.2.7Z"/>',
  repeat: '<path d="M17 2.5 20.5 6 17 9.5"/><path d="M3.5 11.5V10a4 4 0 0 1 4-4h13"/><path d="M7 21.5 3.5 18 7 14.5"/><path d="M20.5 12.5V14a4 4 0 0 1-4 4h-13"/>',
  home: '<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v11.5h13V9"/><path d="M10 20.5v-6h4v6"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 9.5h19M6 15h4"/>',
  cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/>',
  file: '<path d="M14 2.5H6.5A2 2 0 0 0 4.5 4.5v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8Z"/><path d="M14 2.5V8h5.5M8.5 13h7M8.5 17h5"/>',
  activity: '<path d="M2.5 12h4l2.5-7 5 14 2.5-7h5"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5.5M12 7.6h.01"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  door: '<path d="M4 21.5h16M6.5 21.5V3.5h11v18"/><circle cx="14.5" cy="12.5" r="1"/>',
  ticket: '<path d="M3.5 7.5a2 2 0 0 0 2-2h13a2 2 0 0 0 2 2v3a2 2 0 0 0 0 3v3a2 2 0 0 0-2 2h-13a2 2 0 0 0-2-2v-3a2 2 0 0 0 0-3Z"/><path d="M14.5 5.5v13" stroke-dasharray="2 2.2"/>',
  body: '<circle cx="12" cy="4.5" r="2"/><path d="M5 9.5 12 8l7 1.5M12 8v7M12 15l-3.5 6.5M12 15l3.5 6.5"/>',
  bell: '<path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15Z"/><path d="M10 21h4"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
};

export function icon(name, cls = '') {
  return raw(`<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`);
}

/** Marca da Arco: um goniômetro com os dois braços nas cores das fitas. */
export function brandMark(size = 40) {
  const ticks = Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI + (i * Math.PI) / 8;
    const r1 = 15.5, r2 = i % 2 ? 13.6 : 12.4;
    return `<line x1="${(20 + r1 * Math.cos(a)).toFixed(2)}" y1="${(27 + r1 * Math.sin(a)).toFixed(2)}" x2="${(20 + r2 * Math.cos(a)).toFixed(2)}" y2="${(27 + r2 * Math.sin(a)).toFixed(2)}"/>`;
  }).join('');
  return raw(`<svg width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true">
    <path d="M4.5 27a15.5 15.5 0 0 1 31 0" fill="none" stroke="currentColor" stroke-opacity=".5" stroke-width="1.6"/>
    <g stroke="currentColor" stroke-opacity=".6" stroke-width="1.2" stroke-linecap="round">${ticks}</g>
    <line x1="20" y1="27" x2="34" y2="19.5" stroke="#3aa3e0" stroke-width="4.2" stroke-linecap="round"/>
    <line x1="20" y1="27" x2="10.5" y2="13.5" stroke="#ec5b8d" stroke-width="4.2" stroke-linecap="round"/>
    <circle cx="20" cy="27" r="3.2" fill="currentColor"/>
  </svg>`);
}
