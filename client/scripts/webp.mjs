// Joins still WebP pictures into one animated WebP, with no dependencies.
// Each frame is a file Chrome made; only the container around them is new
// (developers.google.com/speed/webp/docs/riff_container).

const chunk = (name, data) => {
  const head = Buffer.alloc(8);
  head.write(name, 0, "latin1");
  head.writeUInt32LE(data.length, 4);
  return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]);
};

/** The picture itself (VP8 or VP8L), without the file around it. */
function picture(file) {
  for (let at = 12; at < file.length; ) {
    const name = file.toString("latin1", at, at + 4), size = file.readUInt32LE(at + 4);
    const end = at + 8 + size + (size % 2);
    if (name === "VP8 " || name === "VP8L") return file.subarray(at, end);
    at = end;
  }
  throw new Error("not a WebP picture");
}

/** `frames`: [{ file, ms }], all `width` × `height`. Loops for ever. */
export function animatedWebp(frames, width, height) {
  const size = Buffer.alloc(10);
  size[0] = 0x02; // it is an animation
  size.writeUIntLE(width - 1, 4, 3);
  size.writeUIntLE(height - 1, 7, 3);
  const body = [Buffer.from("WEBP"), chunk("VP8X", size), chunk("ANIM", Buffer.from([0x15, 0x0b, 0x0d, 0xff, 0, 0]))];
  for (const { file, ms } of frames) {
    const head = Buffer.alloc(16);
    head.writeUIntLE(width - 1, 6, 3);
    head.writeUIntLE(height - 1, 9, 3);
    head.writeUIntLE(Math.max(20, Math.round(ms)), 12, 3);
    head[15] = 0x02; // replaces the frame before it
    body.push(chunk("ANMF", Buffer.concat([head, picture(file)])));
  }
  const all = Buffer.concat(body);
  const riff = Buffer.alloc(8);
  riff.write("RIFF", 0, "latin1");
  riff.writeUInt32LE(all.length, 4);
  return Buffer.concat([riff, all]);
}
