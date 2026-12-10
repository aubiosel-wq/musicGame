import { PAGE_HEIGHT, PAGE_WIDTH, sheetPages } from './score-notation.js';

export function encodePdf(images) {
  const pieces = [];
  const offsets = [0];
  const encoder = new TextEncoder();
  let length = 0;
  function append(part) {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    pieces.push(bytes);
    length += bytes.byteLength;
  }
  function object(body, data) {
    offsets.push(length);
    append(`${offsets.length - 1} 0 obj\n${body}`);
    if (data) {
      append('\nstream\n');
      append(data);
      append('\nendstream');
    }
    append('\nendobj\n');
  }

  append('%PDF-1.4\n');
  append(Uint8Array.from([37, 226, 227, 207, 211, 10]));
  object('<< /Type /Catalog /Pages 2 0 R >>');
  const kids = images.map((_, index) => `${3 + index * 3} 0 R`).join(' ');
  object(`<< /Type /Pages /Count ${images.length} /Kids [${kids}] >>`);
  images.forEach(({ bytes, width, height }, index) => {
    const page = 3 + index * 3;
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}]
      /Resources << /XObject << /Sheet ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>`);
    object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height}
      /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.byteLength} >>`, bytes);
    const content = encoder.encode(`q ${PAGE_WIDTH} 0 0 ${PAGE_HEIGHT} 0 0 cm /Sheet Do Q\n`);
    object(`<< /Length ${content.byteLength} >>`, content);
  });
  const xref = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  offsets.slice(1).forEach((offset) => append(`${String(offset).padStart(10, '0')} 00000 n \n`));
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(pieces, { type: 'application/pdf' });
}

async function renderPage(svg) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('The sheet music page could not be drawn.'));
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_WIDTH * 4;
    canvas.height = PAGE_HEIGHT * 4;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('This browser could not draw the PDF.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', .985));
    if (!jpeg) throw new Error('The sheet music page could not be encoded.');
    return { bytes: new Uint8Array(await jpeg.arrayBuffer()), width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function sheetPdf(score, title, bpm) {
  const pages = [];
  for (const svg of sheetPages(score, title, bpm)) pages.push(await renderPage(svg));
  return encodePdf(pages);
}
