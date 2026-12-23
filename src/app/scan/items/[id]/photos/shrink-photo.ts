// Shrinks a photo in the browser before upload: longest side at most 1600 px, JPEG, upright. Vercel refuses request
// bodies above 4.5 MB and tablet photos are larger. The server still processes and checks whatever it receives.
export const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024;
const EDGES = [1600, 1280, 1024];
const QUALITIES = [0.85, 0.7, 0.55];
export const CANNOT_READ_PHOTO = "This browser cannot read that photo. Take it again with the camera, or choose a JPEG.";

type Decoded = { source: CanvasImageSource; width: number; height: number; close: () => void };

async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // fall through to an <img> element
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // Browsers apply the EXIF orientation to <img>, so naturalWidth and naturalHeight are the upright size.
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toJpeg(source: Decoded, edge: number, quality: number): Promise<Blob | null> {
  const scale = Math.min(1, edge / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return Promise.resolve(null);
  context.drawImage(source.source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

export async function shrinkPhoto(file: File): Promise<{ ok: true; blob: Blob } | { ok: false; error: string }> {
  let decoded: Decoded;
  try {
    decoded = await decode(file);
  } catch {
    // A format the browser cannot decode (for example HEIC) goes up unchanged when it is small enough; the server converts it.
    return file.size <= MAX_UPLOAD_BYTES ? { ok: true, blob: file } : { ok: false, error: CANNOT_READ_PHOTO };
  }
  try {
    let smallest: Blob | null = null;
    for (const edge of EDGES) {
      for (const quality of QUALITIES) {
        const blob = await toJpeg(decoded, edge, quality);
        if (!blob) continue;
        if (blob.size <= MAX_UPLOAD_BYTES) return { ok: true, blob };
        if (!smallest || blob.size < smallest.size) smallest = blob;
      }
    }
    return smallest && smallest.size <= MAX_UPLOAD_BYTES ? { ok: true, blob: smallest } : { ok: false, error: "That photo is too large to send. Take it again with a lower camera setting." };
  } finally {
    decoded.close();
  }
}
