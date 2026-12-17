import sharp from 'sharp';

const options = { limitInputPixels: 16000000, failOn: 'warning' };

// Reports must remain legible: no resizing, quality reduction or PDF rasterisation.
// Keep the original if lossless encoding cannot safely save meaningful space.
export async function compressReportUpload(file) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.mime) || file.buffer.length < 128 * 1024) return file;
  try {
    const metadata = await sharp(file.buffer, options).metadata();
    // Avoid dropping animation, high bit depth, special colour spaces or colour profiles.
    if ((metadata.pages || 1) !== 1 || metadata.depth !== 'uchar' || metadata.icc || !['srgb', 'b-w'].includes(metadata.space)) return file;
    const buffer = await sharp(file.buffer, options).keepMetadata()
      .webp({ lossless: true, exact: true, effort: 4 }).timeout({ seconds: 8 }).toBuffer();
    if (buffer.length >= file.buffer.length * .95) return file;
    // Verify exact decoded pixels as well as dimensions, before replacing an original.
    const original = await sharp(file.buffer, options).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const decoded = await sharp(buffer, options).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (original.info.width !== decoded.info.width || original.info.height !== decoded.info.height || !original.data.equals(decoded.data)) return file;
    return { ...file, buffer, size: buffer.length, mime: 'image/webp', mimetype: 'image/webp', extension: 'webp',
      originalname: file.originalname.replace(/\.[^.]+$/, '.webp') };
  } catch {
    // Compression is optional. A decoder/size/time limit must not lose the upload.
    return file;
  }
}
