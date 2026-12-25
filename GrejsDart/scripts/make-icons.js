#!/usr/bin/env node
// Tegner appens ikoner (PNG) uden eksterne værktøjer: en dartskive på mørk baggrund.
// Kør: node GrejsDart/scripts/make-icons.js
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.resolve(__dirname, '..', 'assets', 'icons');

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const BG = hex('#07090a'), BG2 = hex('#10231a');
const DARK = hex('#141917'), LIGHT = hex('#e8e2cf'), RED = hex('#d63a3a'), GREEN = hex('#1fa855'), RIM = hex('#0b0e0d'), GLOW = hex('#22c55e');

// Farve i et punkt (u, v i [-1, 1]); scale = hvor stor skiven er i forhold til ikonet.
function colorAt(u, v, scale) {
  const r = Math.hypot(u, v) / scale;
  // Baggrund: let radial gradient mod grøn.
  const g = Math.max(0, 1 - Math.hypot(u, v) / 1.3);
  const bg = BG.map((c, i) => Math.round(c + (BG2[i] - c) * g));
  if (r > 1) {
    // Grøn glød lige uden for skiven.
    const glow = Math.max(0, 1 - (r - 1) / 0.12) * 0.55;
    return bg.map((c, i) => Math.round(c + (GLOW[i] - c) * glow));
  }
  if (r > 0.92) return RIM;
  if (r < 0.075) return RED;
  if (r < 0.16) return GREEN;
  let a = Math.atan2(u, -v) / (Math.PI / 10) + 0.5;
  a = ((Math.floor(a) % 20) + 20) % 20;
  const even = a % 2 === 0;
  if ((r > 0.84 && r <= 0.92) || (r > 0.52 && r <= 0.6)) return even ? RED : GREEN;
  return even ? DARK : LIGHT;
}

function render(size, scale) {
  const SS = 4;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const u = ((x + (sx + 0.5) / SS) / size) * 2 - 1;
        const v = ((y + (sy + 0.5) / SS) / size) * 2 - 1;
        const c = colorAt(u, v, scale);
        r += c[0]; g += c[1]; b += c[2];
      }
      const i = (y * size + x) * 4;
      buf[i] = Math.round(r / (SS * SS)); buf[i + 1] = Math.round(g / (SS * SS)); buf[i + 2] = Math.round(b / (SS * SS)); buf[i + 3] = 255;
    }
  }
  return png(size, buf);
}

fs.mkdirSync(OUT, { recursive: true });
const jobs = [['icon-192.png', 192, 0.78], ['icon-512.png', 512, 0.78], ['icon-maskable-512.png', 512, 0.62], ['apple-touch-icon.png', 180, 0.74]];
for (const [name, size, scale] of jobs) {
  fs.writeFileSync(path.join(OUT, name), render(size, scale));
  console.log('Skrev ' + name);
}
