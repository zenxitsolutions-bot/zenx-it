import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { compressReportUpload } from '../../src/utils/compressReportUpload.js';

test('report compression saves space with exactly equal pixels and dimensions', async () => {
  const svg = Buffer.from('<svg width="1200" height="1800"><rect width="1200" height="1800" fill="white"/><text x="50" y="90" font-size="32">Patient report: 12.75 mg/dL</text><path d="M50 120H1150" stroke="black"/></svg>');
  const buffer = await sharp(svg).png({ compressionLevel: 0 }).toBuffer();
  const file = { buffer, mime: 'image/png', originalname: 'report.png', extension: 'png' };
  const result = await compressReportUpload(file);
  assert.equal(result.mime, 'image/webp');assert.equal(result.originalname, 'report.webp');
  assert.ok(result.buffer.length < buffer.length * .95);
  const before = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const after = await sharp(result.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual(after.info, before.info);assert.deepEqual(after.data, before.data);
  console.log(`Lossless report fixture: ${buffer.length} -> ${result.buffer.length} bytes`);
});

test('PDFs, small files, unsafe decoder inputs and larger encodings retain original bytes', async () => {
  for (const file of [
    { buffer: Buffer.alloc(150000, 1), mime: 'application/pdf' },
    { buffer: Buffer.alloc(200), mime: 'image/png' },
    { buffer: Buffer.alloc(150000, 1), mime: 'image/png' },
  ]) assert.equal(await compressReportUpload(file), file);
  const raw = Buffer.alloc(300 * 300 * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 73 + (i >> 4) * 29) % 256;
  const buffer = await sharp(raw, { raw: { width: 300, height: 300, channels: 3 } }).webp({ lossless: true }).toBuffer();
  const file = { buffer, mime: 'image/webp', originalname: 'noise.webp' };
  const result = await compressReportUpload(file);assert.ok(result.buffer.length <= buffer.length);
});
