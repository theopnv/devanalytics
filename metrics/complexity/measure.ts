import { glob, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse, TSError } from '@typescript-eslint/typescript-estree';
import { nameFunctions } from './naming.ts';
import type { FunctionRow } from './metric.ts';
import { scoreFunction } from './score.ts';

export interface MeasureOptions {
  /** Globs relative to the root. A file that one of them matches is measured. */
  include: readonly string[];
  /** Globs relative to the root. A file that one of them matches is skipped. */
  exclude: readonly string[];
  /** Globs relative to the root. A file that one of them matches gets `is_test`. */
  testPatterns: readonly string[];
}

const JSX_FILE = /\.(tsx|jsx|js|mjs|cjs)$/;

/** Lists the files that the include globs match and the exclude globs do not, as sorted paths with `/` separators. */
export async function listFiles(root: string, { include, exclude }: Pick<MeasureOptions, 'include' | 'exclude'>): Promise<string[]> {
  const files = new Set<string>();
  for (const pattern of include) {
    for await (const entry of glob(pattern, { cwd: root, withFileTypes: true, exclude: (entry) => entry.name === 'node_modules' })) {
      if (entry.isFile()) {
        files.add(path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
      }
    }
  }
  return [...files].filter((file) => !exclude.some((pattern) => path.posix.matchesGlob(file, pattern))).sort();
}

function parseFile(file: string, code: string) {
  try {
    return parse(code, { loc: true, range: true, jsx: JSX_FILE.test(file) });
  } catch (error) {
    if (error instanceof TSError) {
      throw new Error(`${file}:${error.location.start.line}: ${error.message}`, { cause: error });
    }
    throw error;
  }
}

async function fileRecords(file: string, root: string, options: MeasureOptions): Promise<FunctionRow[]> {
  const program = parseFile(file, await readFile(path.join(root, file), 'utf8'));
  const isTest = options.testPatterns.some((pattern) => path.posix.matchesGlob(file, pattern));
  return nameFunctions(program).map(({ node, qualifiedName, start }) => ({
    file,
    qualified_name: qualifiedName,
    line: start.line,
    ...scoreFunction(node),
    is_test: isTest,
  }));
}

/** Measures every function in the files of `root` that the options select. */
export async function measure(root: string, options: MeasureOptions): Promise<FunctionRow[]> {
  const records: FunctionRow[] = [];
  for (const file of await listFiles(root, options)) {
    records.push(...await fileRecords(file, root, options));
  }
  return records.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.qualified_name.localeCompare(b.qualified_name));
}
