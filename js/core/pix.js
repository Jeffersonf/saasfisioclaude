// Geração de Pix Copia e Cola (BR Code / EMV-QRCPS-MPM) com CRC16-CCITT.
// No back-end real, o txid e o payload viriam da API do PSP (cobrança imediata, /cob).

const f = (id, value) => `${id}${String(value.length).padStart(2, '0')}${value}`;

function crc16(payload) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

const clean = (s, max) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, max);

export function pixPayload({ chave, nome, cidade, valor, txid }) {
  const gui = f('00', 'br.gov.bcb.pix') + f('01', chave);
  const body =
    f('00', '01') +
    f('26', gui) +
    f('52', '0000') +
    f('53', '986') +
    f('54', valor.toFixed(2)) +
    f('58', 'BR') +
    f('59', clean(nome, 25)) +
    f('60', clean(cidade, 15)) +
    f('62', f('05', clean(txid, 25).replace(/ /g, '') || '***')) +
    '6304';
  return body + crc16(body);
}

/** Desenha o QR Code em SVG usando a biblioteca vendorizada (js/vendor/qrcode.js). */
export function qrSvg(text, size = 220) {
  const lib = globalThis.qrcode;
  if (!lib) {
    return `<svg viewBox="0 0 10 10" width="${size}" height="${size}" role="img" aria-label="QR Code indisponível"><rect width="10" height="10" rx="1" fill="currentColor" opacity=".08"/></svg>`;
  }
  const qr = lib(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 2} ${r + 2}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 4} ${n + 4}" width="${size}" height="${size}" role="img" aria-label="QR Code Pix" shape-rendering="crispEdges"><rect width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#14122b"/></svg>`;
}
