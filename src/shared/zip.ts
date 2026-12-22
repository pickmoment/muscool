const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n;
});

// Only the checksum needs the actual bytes. Keep the WAVs as Blob references
// when assembling the archive and never read a whole long recording at once.
async function crc32(blob: Blob, signal?: AbortSignal) {
  let crc = 0xffffffff;
  const chunk = 1024 * 1024;
  for (let from = 0; from < blob.size; from += chunk) {
    signal?.throwIfAborted();
    const to = Math.min(blob.size, from + chunk);
    const bytes = new Uint8Array(await blob.slice(from, to).arrayBuffer());
    signal?.throwIfAborted();
    if (bytes.length !== to - from) throw Error('ZIP에 담을 파일을 끝까지 읽지 못했어요.');
    for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const localSize = 30,
  centralSize = 46,
  endSize = 22;
const tooLarge = 'ZIP 크기 한도를 넘었어요. 파트를 나눠서 내보내 주세요.';

// Single-disk ZIP32 with STORE records. Validate all offsets before reading
// any audio. The all-ones sizes and count are reserved for ZIP64.
export async function zipFiles(
  files: { name: string; blob: Blob }[],
  signal?: AbortSignal,
): Promise<Blob> {
  signal?.throwIfAborted();
  if (files.length >= 0xffff) throw Error(tooLarge);
  const encoder = new TextEncoder();
  const seen = new Set<string>();
  let dataSize = 0,
    directorySize = 0;
  const entries = files.map(({ name, blob }) => {
    const key = name.normalize('NFC').toLowerCase();
    const encoded = encoder.encode(name);
    if (
      !name ||
      name !== name.trim() ||
      name.endsWith('.') ||
      encoded.length > 0xffff ||
      /[\\/:*?"<>|\x00-\x1f\ud800-\udfff]/u.test(name) ||
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name)
    )
      throw Error('ZIP 파일 이름을 확인해 주세요.');
    if (seen.has(key)) throw Error('ZIP에 같은 이름의 파일이 있어요.');
    seen.add(key);
    const offset = dataSize;
    dataSize += localSize + encoded.length + blob.size;
    directorySize += centralSize + encoded.length;
    if (dataSize + directorySize + endSize >= 0xffffffff) throw Error(tooLarge);
    return { encoded, blob, offset };
  });
  const data: BlobPart[] = [],
    directory: BlobPart[] = [];
  const now = new Date();
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >>> 1);
  for (const { encoded, blob, offset } of entries) {
    const local = new DataView(new ArrayBuffer(localSize));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 names, method at byte 8 remains 0 (STORE).
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, await crc32(blob, signal), true);
    local.setUint32(18, blob.size, true);
    local.setUint32(22, blob.size, true);
    local.setUint16(26, encoded.length, true);
    data.push(local.buffer, encoded, blob);

    const central = new DataView(new ArrayBuffer(centralSize));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer, 6, localSize - 4).set(new Uint8Array(local.buffer, 4));
    central.setUint32(42, offset, true);
    directory.push(central.buffer, encoded);
  }
  signal?.throwIfAborted();
  const end = new DataView(new ArrayBuffer(endSize));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, dataSize, true);
  return new Blob([...data, ...directory, end.buffer], { type: 'application/zip' });
}
