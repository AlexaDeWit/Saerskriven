import { Result } from 'effect';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { scratchDirectory } from './cli.fixtures.js';
import { readTextFile, writeFile } from './files.js';

const directory = scratchDirectory('files');

describe('text files at the edge', () => {
  it('writes a text and reads back what it wrote', () => {
    const path = join(directory, 'written.txt');
    expect(writeFile(path, 'Særskriven\n')).toEqual(Result.succeed(undefined));
    expect(readTextFile(path)).toEqual(Result.succeed('Særskriven\n'));
  });

  it('names the path and the reason where a file is not there', () => {
    const path = join(directory, 'absent.txt');
    expect(readTextFile(path)).toEqual(
      Result.fail(`cannot read ${path}: it does not exist`),
    );
  });

  it('says that a folder is one where a file is asked for', () => {
    expect(readTextFile(directory)).toEqual(
      Result.fail(`cannot read ${directory}: it is a folder, not a file`),
    );
  });

  it('names the path and the reason where a file cannot be written', () => {
    const path = join(directory, 'absent', 'written.txt');
    expect(writeFile(path, '')).toEqual(
      Result.fail(
        `cannot write ${path}: it, or the folder it goes in, does not exist`,
      ),
    );
    expect(existsSync(path)).toBe(false);
  });
});
