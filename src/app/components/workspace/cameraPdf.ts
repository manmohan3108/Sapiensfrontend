// The document endpoint accepts PDFs. Embed the browser's JPEG without a second lossy conversion.
export function cameraPdf(jpeg: Blob, width: number, height: number): File {
  if (jpeg.type !== 'image/jpeg' || !jpeg.size || !Number.isSafeInteger(width) || !Number.isSafeInteger(height)
    || width < 1 || height < 1) throw new Error('Invalid camera frame');

  const scale = 842 / Math.max(width, height);
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const header = '%PDF-1.4\n';
  const parts: BlobPart[] = [header];
  const offsets: number[] = [];
  // All non-image content is ASCII, so character counts are byte offsets.
  let offset = header.length;
  function object(...content: (string | Blob)[]) {
    offsets.push(offset);
    for (const part of [`${offsets.length} 0 obj\n`, ...content, '\nendobj\n']) {
      parts.push(part);
      offset += typeof part === 'string' ? part.length : part.size;
    }
  }
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Count 1 /Kids [3 0 R] >>');
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Photo 4 0 R >> >> /Contents 5 0 R >>`);
  object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.size} >>\nstream\n`, jpeg, '\nendstream');
  const draw = `q ${w} 0 0 ${h} 0 0 cm /Photo Do Q\n`;
  object(`<< /Length ${draw.length} >>\nstream\n${draw}endstream`);
  const count = offsets.length + 1;
  parts.push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (const start of offsets) parts.push(`${String(start).padStart(10, '0')} 00000 n \n`);
  parts.push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`);
  return new File(parts, `Photo-${new Date().toISOString().replace(/[:.]/g, '-')}.pdf`, { type: 'application/pdf' });
}
