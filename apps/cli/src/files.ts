import { withinTextBytes } from '@saerskriven/formats';
import { fileReasonOf, type WriteTarget } from '@saerskriven/mcp';
import { Result } from 'effect';
import {
  existsSync,
  lstatSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';

/** A file as UTF-8 text, or a sentence naming the path and the reason. */
export function readTextFile(path: string): Result.Result<string, string> {
  return Result.try({
    try: () => readFileSync(path, 'utf8'),
    catch: (error) => `cannot read ${path}: ${fileReasonOf(error, 'read')}`,
  });
}

/**
 * Nothing where the path is inside the shared read bound, or the caller's own
 * refusal carrying the size measured where it is past it. A size that cannot
 * be measured passes, leaving the read that follows to say why.
 */
export function withinReadBound<Failure>(
  path: string,
  refusal: (observed: number) => Failure,
): Result.Result<void, Failure> {
  const size = sizeOf(path);
  return size === undefined || withinTextBytes(size)
    ? Result.succeed(undefined)
    : Result.fail(refusal(size));
}

/**
 * The content written to a path, text as UTF-8 and bytes as they are, or a
 * sentence naming the path and the reason.
 */
export function writeFile(
  path: string,
  content: string | Uint8Array,
): Result.Result<void, string> {
  return Result.try({
    try: () => {
      writeFileSync(path, content);
    },
    catch: (error) => `cannot write ${path}: ${fileReasonOf(error, 'write')}`,
  });
}

/**
 * The target with a symbolic link at its path followed to the file it names,
 * so a write renamed onto it replaces that file rather than the link. A path
 * that does not resolve is kept as given.
 */
export function resolved(target: WriteTarget): WriteTarget {
  return {
    file: target.file,
    path: Result.getOrElse(
      Result.try(() => realpathSync(target.path)),
      () => target.path,
    ),
  };
}

/** Whether the path is a symbolic link naming nothing that exists. */
export function danglingLink(path: string): boolean {
  return Result.getOrElse(
    Result.try(() => lstatSync(path).isSymbolicLink() && !existsSync(path)),
    () => false,
  );
}

/**
 * Whether two paths name one file, by device and inode, so a link, a hard
 * link or a case-insensitive spelling all match. A path that cannot be
 * measured names no file.
 */
export function sameFile(first: string, second: string): boolean {
  return Result.getOrElse(
    Result.try(() => {
      const one = statSync(first);
      const other = statSync(second);
      return one.dev === other.dev && one.ino === other.ino;
    }),
    () => false,
  );
}

function sizeOf(path: string): number | undefined {
  return Result.getOrUndefined(Result.try(() => statSync(path).size));
}
