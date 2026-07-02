import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const BLOCK_SIZE = 512;

export interface TarEntry {
  path: string;
  size: number;
  type: string;
  mode: number;
  mtimeSeconds: number;
}

export interface TarParseOptions {
  includeDirectories?: boolean;
}

function readString(block: Buffer, offset: number, length: number): string {
  const field = block.subarray(offset, offset + length);
  const end = field.indexOf(0);
  return (end === -1 ? field : field.subarray(0, end)).toString('utf8');
}

function readOctal(block: Buffer, offset: number, length: number): number {
  const text = readString(block, offset, length).trim();
  if (text.length === 0) return 0;
  const value = Number.parseInt(text, 8);
  if (!Number.isFinite(value)) {
    throw new Error(`tar header has invalid octal field: ${text}`);
  }
  return value;
}

function isZeroBlock(block: Buffer): boolean {
  for (const byte of block) {
    if (byte !== 0) return false;
  }
  return true;
}

function parsePax(data: Buffer): Map<string, string> {
  const values = new Map<string, string>();
  let offset = 0;
  while (offset < data.length) {
    const space = data.indexOf(0x20, offset);
    if (space === -1) break;
    const lengthText = data.subarray(offset, space).toString('ascii');
    const recordLength = Number.parseInt(lengthText, 10);
    if (!Number.isFinite(recordLength) || recordLength <= 0) break;
    const recordEnd = offset + recordLength;
    if (recordEnd > data.length) break;
    const record = data.subarray(space + 1, recordEnd - 1).toString('utf8');
    const equals = record.indexOf('=');
    if (equals > 0) {
      values.set(record.slice(0, equals), record.slice(equals + 1));
    }
    offset = recordEnd;
  }
  return values;
}

function joinPath(prefix: string, name: string): string {
  return prefix.length > 0 ? `${prefix}/${name}` : name;
}

export function parseTar(buffer: Buffer, options: TarParseOptions = {}): TarEntry[] {
  const entries: TarEntry[] = [];
  let offset = 0;
  let longName: string | null = null;
  let paxPath: string | null = null;
  let paxSize: number | null = null;

  while (offset + BLOCK_SIZE <= buffer.length) {
    const header = buffer.subarray(offset, offset + BLOCK_SIZE);
    if (isZeroBlock(header)) break;

    const name = readString(header, 0, 100);
    const mode = readOctal(header, 100, 8);
    const size = readOctal(header, 124, 12);
    const mtimeSeconds = readOctal(header, 136, 12);
    const typeFlag = readString(header, 156, 1) || '0';
    const prefix = readString(header, 345, 155);
    const dataStart = offset + BLOCK_SIZE;
    const dataEnd = dataStart + size;
    if (dataEnd > buffer.length) {
      throw new Error(`tar entry ${name || '(unnamed)'} exceeds archive bounds`);
    }
    const data = buffer.subarray(dataStart, dataEnd);

    if (typeFlag === 'L') {
      longName = readString(data, 0, data.length);
    } else if (typeFlag === 'x') {
      const pax = parsePax(data);
      paxPath = pax.get('path') ?? paxPath;
      const sizeText = pax.get('size');
      if (sizeText !== undefined) {
        const parsed = Number.parseInt(sizeText, 10);
        if (Number.isFinite(parsed)) paxSize = parsed;
      }
    } else if (typeFlag !== 'g') {
      const path = paxPath ?? longName ?? joinPath(prefix, name);
      const entrySize = paxSize ?? size;
      const entryType = typeFlag === '0' ? 'file' : typeFlag === '5' ? 'directory' : typeFlag;
      if (options.includeDirectories !== false || entryType !== 'directory') {
        entries.push({ path, size: entrySize, type: entryType, mode, mtimeSeconds });
      }
      longName = null;
      paxPath = null;
      paxSize = null;
    }

    offset = dataStart + Math.ceil(size / BLOCK_SIZE) * BLOCK_SIZE;
  }

  return entries;
}

export function readArchive(path: string): Buffer {
  const raw = readFileSync(path);
  return raw.length >= 2 && raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw;
}
