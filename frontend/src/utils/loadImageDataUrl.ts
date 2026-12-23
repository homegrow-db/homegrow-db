export async function loadImageDataUrl(url: string, maxDim = 1200, maxBytes = Infinity): Promise<string | null> {
  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objUrl;
      });
      let scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      let quality = 0.85;
      for (let attempt = 0; attempt < 10; attempt++) {
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const jpeg = canvas.toDataURL("image/jpeg", quality);
        if (!jpeg.startsWith("data:image/jpeg;base64,")) return null;
        // Base64 represents three bytes per four characters (including padding).
        const bytes = (jpeg.length - "data:image/jpeg;base64,".length) * 0.75;
        if (bytes <= maxBytes) return jpeg;
        if (quality > 0.75 && bytes < maxBytes * 1.5) {
          quality = 0.7;
        } else {
          scale *= Math.min(0.9, Math.sqrt(maxBytes / bytes));
          quality = 0.7;
        }
      }
      return null;
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}
