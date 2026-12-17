/**
 * Memperkecil gambar unggahan di peramban sebelum disimpan. Foto kamera sering berukuran
 * beberapa MB padahal tampil kurang dari 1000 px; ini menghemat IndexedDB, cadangan, dan data
 * pembaca. Bila hasilnya tidak lebih kecil, berkas asli dipakai apa adanya.
 */
const SKIP_BELOW_BYTES = 200 * 1024;
const KEEP_IF_DIMENSIONS_FIT_BELOW_BYTES = 600 * 1024;

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

function renameWithExtension(name: string, extension: string): string {
  const base = name.replace(/\.[^.]+$/, '') || 'gambar';
  return `${base}.${extension}`;
}

export async function downscaleImageFile(
  file: File,
  maxDimension = 1600,
  quality = 0.82,
): Promise<File> {
  // GIF bisa beranimasi dan akan kehilangan animasinya bila digambar ulang
  if (file.type === 'image/gif' || file.size < SKIP_BELOW_BYTES) return file;
  if (typeof createImageBitmap !== 'function') return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    const scale = Math.min(1, maxDimension / longest);
    if (scale === 1 && file.size < KEEP_IF_DIMENSIONS_FIT_BELOW_BYTES) return file;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    // WebP bila didukung; peramban yang tidak mendukung mengembalikan PNG dari toBlob, jadi
    // hasilnya diperiksa lalu dicoba lagi sebagai JPEG.
    let blob = await canvasToBlob(canvas, 'image/webp', quality);
    if (!blob || blob.type !== 'image/webp') {
      blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    }
    if (!blob || blob.size >= file.size) return file;

    const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return new File([blob], renameWithExtension(file.name, extension), {type: blob.type});
  } catch {
    return file;
  } finally {
    bitmap.close();
  }
}
