import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { findDuplicates } from '../src/dupes.ts';
import { parseTar, readArchive } from '../src/tar.ts';

interface FixtureEntry {
  path: string;
  data?: string;
  type?: string;
}

function writeOctal(block: Buffer, offset: number, length: number, value: number): void {
  const text = value.toString(8).padStart(length - 1, '0') + '\0';
  block.write(text, offset, length, 'ascii');
}

function tarHeader(path: string, data: Buffer, type: string): Buffer {
  const block = Buffer.alloc(512);
  block.write(path, 0, 100, 'utf8');
  writeOctal(block, 100, 8, 0o644);
  writeOctal(block, 108, 8, 0);
  writeOctal(block, 116, 8, 0);
  writeOctal(block, 124, 12, data.length);
  writeOctal(block, 136, 12, 1700000000);
  block.write(type, 156, 1, 'ascii');
  block.fill(0x20, 148, 156);
  let sum = 0;
  for (const byte of block) sum += byte;
  writeOctal(block, 148, 8, sum);
  return block;
}

function makeTar(items: FixtureEntry[]): Buffer {
  const parts: Buffer[] = [];
  for (const item of items) {
    const data = Buffer.from(item.data ?? '');
    parts.push(tarHeader(item.path, data, item.type ?? '0'));
    if (data.length > 0) {
      const padded = Buffer.alloc(Math.ceil(data.length / 512) * 512);
      data.copy(padded);
      parts.push(padded);
    }
  }
  parts.push(Buffer.alloc(1024));
  return Buffer.concat(parts);
}

test('parseTar reads file paths and sizes', () => {
  const archive = makeTar([
    { path: 'logs/access.log', data: 'abc' },
    { path: 'logs/error.log', data: 'de' },
  ]);
  const entries = parseTar(archive);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.map((entry) => entry.path), ['logs/access.log', 'logs/error.log']);
  assert.deepEqual(entries.map((entry) => entry.size), [3, 2]);
  assert.deepEqual(entries.map((entry) => entry.type), ['file', 'file']);
});

test('parseTar can omit directory entries', () => {
  const archive = makeTar([
    { path: 'logs/', type: '5' },
    { path: 'logs/access.log', data: 'abc' },
  ]);
  assert.equal(parseTar(archive).length, 2);
  assert.equal(parseTar(archive, { includeDirectories: false }).length, 1);
});

test('findDuplicates groups repeated paths', () => {
  const entries = parseTar(makeTar([
    { path: 'logs/access.log', data: 'one' },
    { path: 'logs/access.log', data: 'two' },
    { path: 'logs/error.log', data: 'x' },
  ]));
  const groups = findDuplicates(entries);
  assert.equal(groups.length, 1);
  assert.equal(groups[0]?.path, 'logs/access.log');
  assert.equal(groups[0]?.count, 2);
  assert.equal(groups[0]?.totalSize, 6);
});

test('readArchive accepts gzip streams', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tlist-'));
  const file = join(dir, 'bundle.tar.gz');
  try {
    writeFileSync(file, gzipSync(makeTar([{ path: 'logs/access.log', data: 'abc' }])));
    const entries = parseTar(readArchive(file));
    assert.equal(entries[0]?.path, 'logs/access.log');
    assert.equal(entries[0]?.size, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
