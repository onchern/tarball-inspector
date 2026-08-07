import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseArgs } from '../src/cli.ts';
import { duplicateSummary } from '../src/dupes.ts';

test('parseArgs accepts duplicate and json flags', () => {
  const options = parseArgs(['bundle.tar.gz', '--dupes', '--json']);
  assert.equal(options.archive, 'bundle.tar.gz');
  assert.equal(options.dupes, true);
  assert.equal(options.json, true);
});

test('parseArgs rejects missing archive', () => {
  assert.throws(() => parseArgs(['--dupes']), /missing archive path/);
});

test('duplicateSummary reports empty groups', () => {
  assert.equal(duplicateSummary([]), 'no duplicate paths');
});
