import fs from "node:fs";
import zlib from "node:zlib";
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type),
    length = Buffer.alloc(4),
    crc = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}
function distance(x, y, x1, y1, x2, y2) {
  const t = Math.max(
    0,
    Math.min(
      1,
      ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) /
        ((x2 - x1) ** 2 + (y2 - y1) ** 2),
    ),
  );
  return Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1));
}
for (const n of [192, 512]) {
  const raw = Buffer.alloc(n * (n * 4 + 1));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const px = (x / n) * 192,
        py = (y / n) * 192;
      const a = Math.min(
        distance(px, py, 48, 142, 96, 44),
        distance(px, py, 96, 44, 144, 142),
        distance(px, py, 66, 111, 126, 111),
      );
      const border =
        ((Math.abs(px - 37) < 0.75 || Math.abs(px - 155) < 0.75) &&
          py >= 30 &&
          py <= 162) ||
        ((Math.abs(py - 30) < 0.75 || Math.abs(py - 162) < 0.75) &&
          px >= 37 &&
          px <= 155);
      const color =
        a < 4 ? [193, 167, 123] : border ? [119, 107, 83] : [17, 25, 31];
      const i = y * (n * 4 + 1) + 1 + x * 4;
      raw.set([...color, 255], i);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(n, 0);
  header.writeUInt32BE(n, 4);
  header[8] = 8;
  header[9] = 6;
  fs.writeFileSync(
    `public/icon-${n}.png`,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("IDAT", zlib.deflateSync(raw)),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}
