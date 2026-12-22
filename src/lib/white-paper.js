// A photo of a signature usually has slightly off-white paper, which shows as a grey patch on a white box or form
// (22 Dec 2026). The paper is stretched to pure white; the ink keeps its colour.

// Changes the RGBA pixels in place. false = left alone (already white, or not light paper).
export function whitenPixels(px) {
  const counts = new Array(256).fill(0), n = px.length / 4;
  for (let i = 0; i < px.length; i += 4) counts[Math.round((px[i] + px[i + 1] + px[i + 2]) / 3)]++;
  let paper = 0;   // the middle brightness: most of a signature picture is paper
  for (let seen = 0; paper < 255 && (seen += counts[paper]) < n / 2; paper++);
  if (paper < 170 || (paper >= 254 && counts[255] > n / 2)) return false;
  const white = paper - 18;   // a margin for grain and uneven light
  for (let i = 0; i < px.length; i += 4) for (let c = 0; c < 3; c++) px[i + c] = Math.min(255, Math.round(px[i + c] * 255 / white));
  return true;
}

// Data URL in, data URL out. Gives the original back if nothing needs changing or it cannot be read.
export async function whitenPaper(dataUrl) {
  if (typeof document === 'undefined' || !/^data:image\//i.test(dataUrl || '')) return dataUrl;
  try {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);   // see-through parts become white, not black
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height);
    if (!whitenPixels(data.data)) return dataUrl;
    g.putImageData(data, 0, 0);
    return c.toDataURL('image/jpeg', 0.92);
  } catch (e) { console.warn('Signature paper not whitened:', e); return dataUrl; }
}
