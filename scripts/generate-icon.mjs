import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let j = 0; j < 8; j++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function createPharmaPng(size = 256) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const cx = size / 2;
  const cy = size / 2;
  const hexR = size * 0.45;

  // Rotation for tilted capsule (-40 deg)
  const rad = (-40 * Math.PI) / 180;
  const cos = Math.cos(-rad);
  const sin = Math.sin(-rad);
  const capHalfW = size * 0.145;
  const capHalfH = size * 0.275;
  const capBorder = size * 0.022;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);

      // Regular pointy-top hexagon SDF
      const hexDist = Math.max(dx * 0.866025 + dy * 0.5, dy);
      if (hexDist > hexR) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      // Indigo gradient (#6366f1 -> #312e81)
      const t = (x + y) / (2 * size);
      let r = Math.round(99 * (1 - t) + 49 * t);
      let g = Math.round(102 * (1 - t) + 46 * t);
      let b = Math.round(241 * (1 - t) + 129 * t);

      // Transform pixel into capsule-local coordinates
      const lx = (x - cx) * cos - (y - cy) * sin;
      const ly = (x - cx) * sin + (y - cy) * cos;

      // Capsule SDF (stadium shape along Y)
      const straightHalf = capHalfH - capHalfW;
      const clampedY = Math.max(-straightHalf, Math.min(straightHalf, ly));
      const dCap = Math.hypot(lx, ly - clampedY) - capHalfW;

      if (dCap <= 0) {
        if (dCap >= -capBorder) {
          // Crisp white capsule border
          r = 255;
          g = 255;
          b = 255;
        } else if (ly < 0) {
          // Upper half solid white
          r = 255;
          g = 255;
          b = 255;
        } else {
          // Lower half emerald mint (#34D399 -> #10B981)
          const mt = Math.min(1, ly / capHalfH);
          r = Math.round(52 * (1 - mt) + 16 * mt);
          g = Math.round(211 * (1 - mt) + 185 * mt);
          b = Math.round(153 * (1 - mt) + 129 * mt);
        }
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function wrapPngInIco(pngBuffer) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);

  const entry = Buffer.alloc(16);
  entry[0] = 0;
  entry[1] = 0;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngBuffer.length, 8);
  entry.writeUInt32LE(22, 12);

  return Buffer.concat([header, entry, pngBuffer]);
}

const outDir = path.join(process.cwd(), "build");
fs.mkdirSync(outDir, { recursive: true });
const png = createPharmaPng(256);
fs.writeFileSync(path.join(outDir, "icon.png"), png);
fs.writeFileSync(path.join(outDir, "icon.ico"), wrapPngInIco(png));
console.log("Generated new hexagonal capsule build/icon.png and build/icon.ico");
