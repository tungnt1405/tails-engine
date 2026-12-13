import zlib from 'node:zlib';

const CRC32_LOOKUP_TABLE = buildCrc32LookupTable();

export function createZipArchiveBuffer(archiveEntries) {
  const localFileChunks = [];
  const centralDirectoryChunks = [];
  let currentOffset = 0;

  for (const entry of archiveEntries) {
    const fileNameBuffer = Buffer.from(entry.path, 'utf8');
    const uncompressedBuffer = Buffer.isBuffer(entry.content)
      ? entry.content
      : Buffer.from(entry.content, 'utf8');
    const compressedBuffer = zlib.deflateRawSync(uncompressedBuffer);
    const crc32Checksum = computeCrc32(uncompressedBuffer);

    const localHeader = buildLocalFileHeader(
      fileNameBuffer,
      crc32Checksum,
      compressedBuffer.length,
      uncompressedBuffer.length
    );

    localFileChunks.push(localHeader, fileNameBuffer, compressedBuffer);

    const centralHeader = buildCentralDirectoryHeader(
      fileNameBuffer,
      crc32Checksum,
      compressedBuffer.length,
      uncompressedBuffer.length,
      currentOffset
    );

    centralDirectoryChunks.push(centralHeader, fileNameBuffer);
    currentOffset += localHeader.length + fileNameBuffer.length + compressedBuffer.length;
  }

  const centralDirectoryBuffer = Buffer.concat(centralDirectoryChunks);
  const endOfCentralDirectory = buildEndOfCentralDirectoryRecord(
    archiveEntries.length,
    centralDirectoryBuffer.length,
    currentOffset
  );

  return Buffer.concat([...localFileChunks, centralDirectoryBuffer, endOfCentralDirectory]);
}

function buildLocalFileHeader(fileNameBuffer, crc32Checksum, compressedSize, uncompressedSize) {
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(0x0800, 6);
  header.writeUInt16LE(8, 8);
  header.writeUInt16LE(0, 10);
  header.writeUInt16LE(0, 12);
  header.writeUInt32LE(crc32Checksum, 14);
  header.writeUInt32LE(compressedSize, 18);
  header.writeUInt32LE(uncompressedSize, 22);
  header.writeUInt16LE(fileNameBuffer.length, 26);
  header.writeUInt16LE(0, 28);
  return header;
}

function buildCentralDirectoryHeader(fileNameBuffer, crc32Checksum, compressedSize, uncompressedSize, localHeaderOffset) {
  const header = Buffer.alloc(46);
  header.writeUInt32LE(0x02014b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(20, 6);
  header.writeUInt16LE(0x0800, 8);
  header.writeUInt16LE(8, 10);
  header.writeUInt16LE(0, 12);
  header.writeUInt16LE(0, 14);
  header.writeUInt32LE(crc32Checksum, 16);
  header.writeUInt32LE(compressedSize, 20);
  header.writeUInt32LE(uncompressedSize, 24);
  header.writeUInt16LE(fileNameBuffer.length, 28);
  header.writeUInt16LE(0, 30);
  header.writeUInt16LE(0, 32);
  header.writeUInt16LE(0, 34);
  header.writeUInt16LE(0, 36);
  header.writeUInt32LE(0, 38);
  header.writeUInt32LE(localHeaderOffset, 42);
  return header;
}

function buildEndOfCentralDirectoryRecord(entryCount, centralDirectorySize, centralDirectoryOffset) {
  const record = Buffer.alloc(22);
  record.writeUInt32LE(0x06054b50, 0);
  record.writeUInt16LE(0, 4);
  record.writeUInt16LE(0, 6);
  record.writeUInt16LE(entryCount, 8);
  record.writeUInt16LE(entryCount, 10);
  record.writeUInt32LE(centralDirectorySize, 12);
  record.writeUInt32LE(centralDirectoryOffset, 16);
  record.writeUInt16LE(0, 20);
  return record;
}

function buildCrc32LookupTable() {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
}

function computeCrc32(buffer) {
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    crc = CRC32_LOOKUP_TABLE[(crc ^ buffer[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
