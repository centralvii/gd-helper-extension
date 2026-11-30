import { ZipLogEntryInfo } from '../types/logs';

const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const LFH_SIGNATURE = 0x04034b50;

/**
 * Lists .log and .txt entries inside a .zip File by reading only the Central Directory
 * from the tail of the file (without loading or decompressing the archive into RAM).
 */
export async function listZipLogEntries(file: File): Promise<ZipLogEntryInfo[]> {
  const tailSize = Math.min(file.size, 65557);
  const tailStart = file.size - tailSize;
  const tailBuf = await file.slice(tailStart, file.size).arrayBuffer();
  const tailView = new DataView(tailBuf);

  let eocdOffset = -1;
  for (let i = tailBuf.byteLength - 22; i >= 0; i--) {
    if (tailView.getUint32(i, true) === EOCD_SIGNATURE) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Некорректный ZIP-архив: не найден заголовок Central Directory');
  }

  const cdSize = tailView.getUint32(eocdOffset + 12, true);
  const cdOffset = tailView.getUint32(eocdOffset + 16, true);

  if (cdOffset === 0xffffffff || cdSize === 0xffffffff) {
    throw new Error('Архив использует ZIP64; распакуйте лог локально перед загрузкой');
  }

  const cdBuf = await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer();
  const cdView = new DataView(cdBuf);
  const decoder = new TextDecoder('utf-8');
  const entries: ZipLogEntryInfo[] = [];

  let pos = 0;
  while (pos + 46 <= cdBuf.byteLength) {
    if (cdView.getUint32(pos, true) !== CD_SIGNATURE) break;

    const compressionMethod = cdView.getUint16(pos + 10, true);
    const compressedSize = cdView.getUint32(pos + 20, true);
    const uncompressedSize = cdView.getUint32(pos + 24, true);
    const nameLen = cdView.getUint16(pos + 28, true);
    const extraLen = cdView.getUint16(pos + 30, true);
    const commentLen = cdView.getUint16(pos + 32, true);
    const localHeaderOffset = cdView.getUint32(pos + 42, true);

    const nameBytes = new Uint8Array(cdBuf, pos + 46, nameLen);
    const name = decoder.decode(nameBytes);

    pos += 46 + nameLen + extraLen + commentLen;

    if (
      !name.endsWith('/') &&
      !name.startsWith('__MACOSX/') &&
      /\.(log|txt)$/i.test(name)
    ) {
      entries.push({
        name,
        compressedSize,
        uncompressedSize,
        compressionMethod,
        localHeaderOffset,
      });
    }
  }

  entries.sort((a, b) => b.uncompressedSize - a.uncompressedSize);
  return entries;
}

/**
 * Opens a streaming ReadableStream for a single ZIP entry using native DecompressionStream
 * so large compressed logs are decoded chunk-by-chunk without full memory buffering.
 */
export async function openZipEntryStream(
  file: File,
  entry: ZipLogEntryInfo
): Promise<ReadableStream<Uint8Array>> {
  const lfhBuf = await file
    .slice(entry.localHeaderOffset, entry.localHeaderOffset + 30)
    .arrayBuffer();
  const lfhView = new DataView(lfhBuf);

  if (lfhView.getUint32(0, true) !== LFH_SIGNATURE) {
    throw new Error(`Повреждённый заголовок файла «${entry.name}» в ZIP-архиве`);
  }

  const nameLen = lfhView.getUint16(26, true);
  const extraLen = lfhView.getUint16(28, true);
  const dataOffset = entry.localHeaderOffset + 30 + nameLen + extraLen;
  const rawStream = file.slice(dataOffset, dataOffset + entry.compressedSize).stream();

  if (entry.compressionMethod === 0) {
    return rawStream;
  }

  if (entry.compressionMethod === 8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Браузер не поддерживает потоковую распаковку Deflate (DecompressionStream)');
    }
    return rawStream.pipeThrough(
      new DecompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>
    );
  }

  throw new Error(
    `Неподдерживаемый метод сжатия (${entry.compressionMethod}) для файла «${entry.name}»`
  );
}
