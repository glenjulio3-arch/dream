// Tiny PDF writer: A4 pages, Helvetica text, JPEG images. No dependencies.
// Coordinates are in points from the TOP-left corner (converted to PDF's bottom-left internally).
export const A4 = { w: 595.28, h: 841.89 };

// Helvetica is a WinAnsi font: map common typography to plain ASCII and drop what it can't show.
export function pdfSafe(s) {
  return String(s ?? '')
    .replace(/[–—]/g, '-').replace(/[·•]/g, '-').replace(/×/g, 'x').replace(/≈/g, '~').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/…/g, '...').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/→/g, '->').replace(/±/g, '+/-')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e\n]/g, '');
}
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

// Approximate Helvetica advance widths (fraction of font size); good enough for line wrapping.
function cw(ch) {
  if (ch === ' ') return 0.278;
  if ('iljtfI.,:;!|\'`'.includes(ch)) return 0.26;
  if ('mwMW@'.includes(ch)) return 0.86;
  if (/[A-Z]/.test(ch)) return 0.68;
  if (/[0-9]/.test(ch)) return 0.556;
  return 0.52;
}
export function textWidth(s, size) { let w = 0; for (const ch of s) w += cw(ch); return w * size; }

export function wrap(text, size, maxW) {
  const out = [];
  for (const para of pdfSafe(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      if (!word) continue;
      const t = line ? line + ' ' + word : word;
      if (textWidth(t, size) <= maxW || !line) line = t; else { out.push(line); line = word; }
    }
    out.push(line);
  }
  return out;
}

export class Pdf {
  constructor() { this.pages = []; this.images = []; }
  addPage() { const p = { ops: [], imgs: new Set() }; this.pages.push(p); return p; }
  // img: {bytes: Uint8Array (JPEG), w, h} -> handle
  addImage(img) { const id = this.images.length; this.images.push(img); return id; }
  text(p, x, y, str, { size = 10, bold = false, color = null } = {}) {
    const c = color ? `${color.map((v) => v.toFixed(3)).join(' ')} rg ` : '';
    p.ops.push(`BT ${c}/${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(2)} ${(A4.h - y - size).toFixed(2)} Td (${esc(pdfSafe(str))}) Tj ET${color ? ' 0 0 0 rg' : ''}`);
  }
  rect(p, x, y, w, h, rgb) { p.ops.push(`${rgb.map((v) => v.toFixed(3)).join(' ')} rg ${x.toFixed(2)} ${(A4.h - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f 0 0 0 rg`); }
  line(p, x1, y1, x2, y2, rgb = [0.75, 0.75, 0.75]) { p.ops.push(`${rgb.join(' ')} RG 0.6 w ${x1.toFixed(2)} ${(A4.h - y1).toFixed(2)} m ${x2.toFixed(2)} ${(A4.h - y2).toFixed(2)} l S 0 0 0 RG`); }
  image(p, id, x, y, w, h) { p.imgs.add(id); p.ops.push(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${(A4.h - y - h).toFixed(2)} cm /Im${id} Do Q`); }

  build() {
    const enc = new TextEncoder();
    const parts = []; const offsets = []; let len = 0;
    const push = (x) => { const b = typeof x === 'string' ? latin1(x) : x; parts.push(b); len += b.length; };
    const latin1 = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff; return b; };
    const obj = (n, body) => { offsets[n] = len; push(`${n} 0 obj\n`); for (const b of [].concat(body)) push(b); push('\nendobj\n'); };
    const nImg = this.images.length, nPg = this.pages.length;
    const imgObj = (i) => 5 + i, pageObj = (i) => 5 + nImg + i * 2, contObj = (i) => 6 + nImg + i * 2;
    push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Count ${nPg} /Kids [${this.pages.map((_, i) => `${pageObj(i)} 0 R`).join(' ')}] >>`);
    obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    this.images.forEach((im, i) => obj(imgObj(i), [`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`, im.bytes, '\nendstream']));
    this.pages.forEach((p, i) => {
      const xo = [...p.imgs].map((id) => `/Im${id} ${imgObj(id)} 0 R`).join(' ');
      obj(pageObj(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xo ? ` /XObject << ${xo} >>` : ''} >> /Contents ${contObj(i)} 0 R >>`);
      const content = latin1(p.ops.join('\n'));
      obj(contObj(i), [`<< /Length ${content.length} >>\nstream\n`, content, '\nendstream']);
    });
    const total = 5 + nImg + nPg * 2;
    const xref = len;
    let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
    for (let n = 1; n < total; n++) x += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
    push(x + `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    void enc;
    const out = new Uint8Array(len); let o = 0;
    for (const b of parts) { out.set(b, o); o += b.length; }
    return out;
  }
}
