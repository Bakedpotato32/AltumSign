function uint8ToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function dataUrlBytes(url) {
  const b64 = (url || '').split(',')[1] || '';
  return Math.round((b64.length * 3) / 4);
}

let avifSupportCache = null;
export function supportsAvif() {
  if (avifSupportCache !== null) return avifSupportCache;
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    avifSupportCache = c.toDataURL('image/avif', 0.5).startsWith('data:image/avif');
  } catch {
    avifSupportCache = false;
  }
  return avifSupportCache;
}

// Pure 24-bit Windows BMP Encoder (No external dependencies)
export function canvasToBmpDataUrl(canvas) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  const rgba = ctx.getImageData(0, 0, w, h).data;

  const rowStride = Math.ceil((w * 3) / 4) * 4;
  const pixelBytes = rowStride * h;
  const fileSize = 54 + pixelBytes;
  const buf = new ArrayBuffer(fileSize);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);

  // BITMAPFILEHEADER (14 bytes)
  out[0] = 0x42; // 'B'
  out[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER (40 bytes)
  view.setUint32(14, 40, true);
  view.setInt32(18, w, true);
  view.setInt32(22, h, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true); // 24-bit RGB
  view.setUint32(30, 0, true);  // BI_RGB
  view.setUint32(34, pixelBytes, true);
  view.setInt32(38, 2835, true); // 72 DPI
  view.setInt32(42, 2835, true);
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  // Bottom-up BGR rows
  for (let y = 0; y < h; y++) {
    const srcY = h - 1 - y;
    const dstRow = 54 + y * rowStride;
    for (let x = 0; x < w; x++) {
      const si = (srcY * w + x) * 4;
      const di = dstRow + x * 3;
      out[di] = rgba[si + 2];     // B
      out[di + 1] = rgba[si + 1]; // G
      out[di + 2] = rgba[si];     // R
    }
  }

  return 'data:image/bmp;base64,' + uint8ToBase64(out);
}

// Pure Single-Page PDF 1.4 Generator wrapping a JPEG stream (/DCTDecode)
export function jpegDataUrlToPdfDataUrl(jpegUrl, widthPx, heightPx, dpi = 200) {
  const jpegBytes = base64ToUint8(jpegUrl.split(',')[1] || '');
  const wPt = ((widthPx / Math.max(72, dpi)) * 72).toFixed(2);
  const hPt = ((heightPx / Math.max(72, dpi)) * 72).toFixed(2);

  const enc = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let bytePos = 0;

  function pushStr(str) {
    const b = enc.encode(str);
    chunks.push(b);
    bytePos += b.length;
  }
  function pushBytes(b) {
    chunks.push(b);
    bytePos += b.length;
  }

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // 1: Catalog
  offsets.push(bytePos);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets.push(bytePos);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  offsets.push(bytePos);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject (Raw JPEG)
  offsets.push(bytePos);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // 5: Page Content Stream
  const content = `q ${wPt} 0 0 ${hPt} 0 0 cm /Im0 Do Q\n`;
  offsets.push(bytePos);
  pushStr(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);

  // Cross-reference table
  const xrefPos = bytePos;
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) {
    pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
  }

  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  const merged = new Uint8Array(bytePos);
  let cursor = 0;
  for (const c of chunks) {
    merged.set(c, cursor);
    cursor += c.length;
  }

  return 'data:application/pdf;base64,' + uint8ToBase64(merged);
}

export function downscaleCanvas(src, factor = 0.82) {
  const next = document.createElement('canvas');
  next.width = Math.max(48, Math.round(src.width * factor));
  next.height = Math.max(48, Math.round(src.height * factor));
  const nctx = next.getContext('2d');
  nctx.fillStyle = '#ffffff';
  nctx.fillRect(0, 0, next.width, next.height);
  nctx.drawImage(src, 0, 0, next.width, next.height);
  return next;
}

export function exportCanvasWithTarget(sourceCanvas, { mime, autoKB, targetKB, manualQ, dpi }) {
  const targetBytes = Math.max(5, targetKB || 20) * 1024;

  // Handle AVIF fallback gracefully if WebView doesn't encode AVIF
  let effectiveMime = mime;
  let avifFallback = false;
  if (mime === 'image/avif' && !supportsAvif()) {
    effectiveMime = 'image/webp';
    avifFallback = true;
  }

  // --- MANUAL QUALITY MODE ---
  if (!autoKB) {
    if (effectiveMime === 'application/pdf') {
      const jpgUrl = sourceCanvas.toDataURL('image/jpeg', manualQ);
      const pdfUrl = jpegDataUrlToPdfDataUrl(jpgUrl, sourceCanvas.width, sourceCanvas.height, dpi);
      return {
        url: pdfUrl,
        previewUrl: jpgUrl,
        kb: dataUrlBytes(pdfUrl) / 1024,
        quality: `PDF ${Math.round(manualQ * 100)}%`,
        effectiveMime
      };
    }
    if (effectiveMime === 'image/bmp') {
      const bmpUrl = canvasToBmpDataUrl(sourceCanvas);
      return {
        url: bmpUrl,
        previewUrl: bmpUrl,
        kb: dataUrlBytes(bmpUrl) / 1024,
        quality: '24-bit Raw',
        effectiveMime
      };
    }
    if (effectiveMime === 'image/png') {
      const pngUrl = sourceCanvas.toDataURL('image/png');
      return {
        url: pngUrl,
        previewUrl: pngUrl,
        kb: dataUrlBytes(pngUrl) / 1024,
        quality: 'Lossless',
        effectiveMime
      };
    }
    const url = sourceCanvas.toDataURL(effectiveMime, manualQ);
    return {
      url,
      previewUrl: url,
      kb: dataUrlBytes(url) / 1024,
      quality: (avifFallback ? 'WEBP ' : '') + Math.round(manualQ * 100) + '%',
      effectiveMime
    };
  }

  // --- AUTO-FIT UNDER TARGET KB MODE ---
  let workCanvas = sourceCanvas;

  // PDF: reserve ~900 bytes for PDF header/xref, binary search JPEG quality
  if (effectiveMime === 'application/pdf') {
    const jpegBudget = Math.max(2500, targetBytes - 900);
    for (let attempt = 0; attempt < 6; attempt++) {
      let min = 0.08, max = 0.96, bestJpg = null, bestQ = 0.08;
      const lowest = workCanvas.toDataURL('image/jpeg', min);
      if (dataUrlBytes(lowest) <= jpegBudget) {
        bestJpg = lowest;
        for (let i = 0; i < 8; i++) {
          const mid = (min + max) / 2;
          const url = workCanvas.toDataURL('image/jpeg', mid);
          if (dataUrlBytes(url) <= jpegBudget) { bestJpg = url; bestQ = mid; min = mid; }
          else { max = mid; }
        }
        const pdfUrl = jpegDataUrlToPdfDataUrl(bestJpg, workCanvas.width, workCanvas.height, dpi);
        return {
          url: pdfUrl,
          previewUrl: bestJpg,
          kb: dataUrlBytes(pdfUrl) / 1024,
          quality: `PDF ${Math.round(bestQ * 100)}%`,
          effectiveMime
        };
      }
      workCanvas = downscaleCanvas(workCanvas, 0.82);
    }
    const fbJpg = workCanvas.toDataURL('image/jpeg', 0.08);
    const fbPdf = jpegDataUrlToPdfDataUrl(fbJpg, workCanvas.width, workCanvas.height, dpi);
    return { url: fbPdf, previewUrl: fbJpg, kb: dataUrlBytes(fbPdf) / 1024, quality: 'PDF 8%', effectiveMime };
  }

  // BMP & PNG (Uncompressed / Lossless -> scale down to fit KB)
  if (effectiveMime === 'image/bmp' || effectiveMime === 'image/png') {
    for (let attempt = 0; attempt < 9; attempt++) {
      const url = effectiveMime === 'image/bmp'
        ? canvasToBmpDataUrl(workCanvas)
        : workCanvas.toDataURL('image/png');
      const bytes = dataUrlBytes(url);
      if (bytes <= targetBytes || attempt === 8) {
        return {
          url,
          previewUrl: url,
          kb: bytes / 1024,
          quality: attempt === 0
            ? (effectiveMime === 'image/bmp' ? '24-bit Raw' : 'Lossless')
            : `Scaled ${workCanvas.width}×${workCanvas.height}`,
          effectiveMime
        };
      }
      workCanvas = downscaleCanvas(workCanvas, 0.78);
    }
  }

  // JPG / WEBP / AVIF (Binary search quality + scale fallback)
  for (let attempt = 0; attempt < 6; attempt++) {
    let min = 0.08, max = 0.96, bestUrl = null, bestQ = 0.08;
    const lowest = workCanvas.toDataURL(effectiveMime, min);
    if (dataUrlBytes(lowest) <= targetBytes) {
      bestUrl = lowest;
      for (let i = 0; i < 8; i++) {
        const mid = (min + max) / 2;
        const url = workCanvas.toDataURL(effectiveMime, mid);
        if (dataUrlBytes(url) <= targetBytes) { bestUrl = url; bestQ = mid; min = mid; }
        else { max = mid; }
      }
      return {
        url: bestUrl,
        previewUrl: bestUrl,
        kb: dataUrlBytes(bestUrl) / 1024,
        quality: (avifFallback ? 'WEBP ' : '') + Math.round(bestQ * 100) + '%',
        effectiveMime
      };
    }
    workCanvas = downscaleCanvas(workCanvas, 0.82);
  }

  const fallback = workCanvas.toDataURL(effectiveMime, 0.08);
  return {
    url: fallback,
    previewUrl: fallback,
    kb: dataUrlBytes(fallback) / 1024,
    quality: (avifFallback ? 'WEBP ' : '') + '8%',
    effectiveMime
  };
}
