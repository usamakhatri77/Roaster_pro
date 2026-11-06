/**
 * A tiny PDF writer for payslips and reports — text, lines and filled boxes in Helvetica, no
 * dependencies, no font files (Helvetica is one of the 14 fonts every PDF reader has built in).
 * Coordinates are in points from the TOP-left of an A4 page (595 × 842).
 *
 *   const pdf = createPdf();
 *   pdf.text('Hello', 40, 60, { size: 18, bold: true });
 *   pdf.text('$1,234.00', 555, 60, { align: 'right' });
 *   pdf.rect(40, 80, 515, 1, { fill: '#E9EDF7' });
 *   const buffer = pdf.toBuffer();
 */

export const A4 = { width: 595, height: 842 };

// Helvetica glyph widths (1/1000 em) for ASCII 32–126, from the standard AFM metrics.
// prettier-ignore
const WIDTHS = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];

/** Unicode punctuation we use → its WinAnsiEncoding byte. Anything else non-ASCII becomes "?". */
const WIN_ANSI = { '–': 0x96, '—': 0x97, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '·': 0xb7, '×': 0xd7, '…': 0x85, é: 0xe9 };

function encode(str) {
  const bytes = [];
  for (const ch of String(str)) {
    const code = ch.codePointAt(0);
    const b = code >= 32 && code <= 126 ? code : (WIN_ANSI[ch] ?? 63);
    if (b === 40 || b === 41 || b === 92) bytes.push(92); // escape ( ) \
    bytes.push(b);
  }
  return Buffer.from(bytes).toString('latin1');
}

/** Width of `str` in points. Bold glyphs are ~5% wider — close enough for right-aligning numbers. */
export function textWidth(str, size = 10, bold = false) {
  let units = 0;
  for (const ch of String(str)) {
    const code = ch.codePointAt(0);
    units += code >= 32 && code <= 126 ? WIDTHS[code - 32] : 556;
  }
  return (units / 1000) * size * (bold ? 1.05 : 1);
}

const rgb = (hex = '#000000') => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(3)).join(' ');
};
const num = (n) => Number(n.toFixed(2));

export function createPdf({ width = A4.width, height = A4.height, title = 'Document' } = {}) {
  const pages = [];
  let ops;
  const addPage = () => {
    ops = [];
    pages.push(ops);
  };
  addPage();
  const y = (top) => num(height - top);

  return {
    width,
    height,
    addPage,

    /** Draws one line of text. `y` is the baseline. Long text is clipped with "…" when `maxWidth` is given. */
    text(str, x, top, { size = 10, bold = false, color = '#1B2559', align = 'left', maxWidth } = {}) {
      let s = String(str ?? '');
      if (maxWidth && textWidth(s, size, bold) > maxWidth) {
        while (s.length > 1 && textWidth(`${s}…`, size, bold) > maxWidth) s = s.slice(0, -1);
        s = `${s}…`;
      }
      const w = textWidth(s, size, bold);
      const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
      ops.push(`BT ${rgb(color)} rg /${bold ? 'F2' : 'F1'} ${size} Tf ${num(left)} ${y(top)} Td (${encode(s)}) Tj ET`);
    },

    rect(x, top, w, h, { fill = '#000000' } = {}) {
      ops.push(`${rgb(fill)} rg ${num(x)} ${y(top + h)} ${num(w)} ${num(h)} re f`);
    },

    line(x1, top1, x2, top2, { color = '#E9EDF7', width: lw = 1 } = {}) {
      ops.push(`${rgb(color)} RG ${lw} w ${num(x1)} ${y(top1)} m ${num(x2)} ${y(top2)} l S`);
    },

    /** Serialises the document. */
    toBuffer() {
      const objects = [];
      const add = (body) => objects.push(body) && objects.length;
      const catalog = add('');
      const pagesObj = add('');
      const font1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      const font2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
      const info = add(`<< /Title (${encode(title)}) /Producer (RosterPro) >>`);
      const kids = pages.map((p) => {
        const stream = p.join('\n');
        const content = add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
        return add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 ${font1} 0 R /F2 ${font2} 0 R >> >> /Contents ${content} 0 R >>`);
      });
      objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
      objects[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

      let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
      const offsets = [];
      objects.forEach((body, i) => {
        offsets.push(Buffer.byteLength(out, 'latin1'));
        out += `${i + 1} 0 obj\n${body}\nendobj\n`;
      });
      const xref = Buffer.byteLength(out, 'latin1');
      out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
      out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      return Buffer.from(out, 'latin1');
    },
  };
}
