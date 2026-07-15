import { parseTar, readArchive, type TarEntry } from './tar.ts';
import { duplicateSummary, findDuplicates } from './dupes.ts';
import { pathToFileURL } from 'node:url';

export interface CliOptions {
  archive: string;
  dupes: boolean;
  json: boolean;
}

const USAGE = `Usage: tlist <archive.tar|archive.tar.gz> [--dupes] [--json]

List tar entries with path, size, and type. With --dupes, print only
paths that occur more than once and include the number of entries.`;

function usageError(message: string): never {
  throw new Error(`${message}\n\n${USAGE}`);
}

export function parseArgs(argv: string[]): CliOptions {
  let archive: string | null = null;
  let dupes = false;
  let json = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--dupes') {
      dupes = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else if (arg.startsWith('-')) {
      usageError(`unknown option: ${arg}`);
    } else if (archive === null) {
      archive = arg;
    } else {
      usageError(`unexpected argument: ${arg}`);
    }
  }
  if (archive === null) usageError('missing archive path');
  return { archive, dupes, json };
}

function printEntries(entries: TarEntry[]): void {
  for (const entry of entries) {
    console.log(`${entry.path}\t${entry.size}\t${entry.type}`);
  }
}

function printDuplicates(entries: TarEntry[]): void {
  const groups = findDuplicates(entries);
  for (const group of groups) {
    console.log(`${group.path}\t${group.count}\t${group.totalSize}`);
  }
  console.error(duplicateSummary(groups));
}

function printJson(entries: TarEntry[]): void {
  const payload = {
    entries,
    duplicates: findDuplicates(entries).map((group) => ({
      path: group.path,
      count: group.count,
      totalSize: group.totalSize,
    })),
  };
  console.log(JSON.stringify(payload, null, 2));
}

export function main(argv: string[] = process.argv.slice(2)): number {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    return 2;
  }

  try {
    const entries = parseTar(readArchive(options.archive));
    if (options.json) {
      printJson(entries);
    } else if (options.dupes) {
      printDuplicates(entries);
    } else {
      printEntries(entries);
    }
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`tlist: ${message}`);
    return 1;
  }
}

const invokedDirectly = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  process.exitCode = main();
}
