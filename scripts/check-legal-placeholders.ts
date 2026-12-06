import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LEGAL_PLACEHOLDER_TOKEN = '{{TODO_LEGAL}}';

export interface PlaceholderMatch {
  file: string;
  count: number;
}

const SKIP_DIRS = new Set(['node_modules', 'dist', '.astro', '.git']);

function collectFiles(dir: string, acc: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, acc);
    } else if (entry.isFile()) {
      acc.push(full);
    }
  }
}

export function scanForLegalPlaceholders(srcDir: string): PlaceholderMatch[] {
  const files: string[] = [];
  collectFiles(srcDir, files);
  const matches: PlaceholderMatch[] = [];

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    if (!content.includes(LEGAL_PLACEHOLDER_TOKEN)) continue;
    const count = content.split(LEGAL_PLACEHOLDER_TOKEN).length - 1;
    matches.push({ file, count });
  }

  return matches.sort((a, b) => a.file.localeCompare(b.file));
}

export function isProductionPublishBuild(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.PRODUCTION_RELEASE === 'true' || env.PUBLIC_LIVE_PUBLISH === 'true';
}

export function assertNoLegalPlaceholdersInProduction(
  env: Record<string, string | undefined> = process.env,
  srcDir: string = path.resolve(process.cwd(), 'src')
): { blocked: boolean; matches: PlaceholderMatch[] } {
  const matches = scanForLegalPlaceholders(srcDir);
  if (!isProductionPublishBuild(env)) {
    return { blocked: false, matches };
  }

  if (matches.length > 0) {
    const list = matches.map((m) => ` - ${m.file} (${m.count}x)`).join('\n');
    throw new Error(
      `PRODUCTION BUILD BLOCKED: Unresolved ${LEGAL_PLACEHOLDER_TOKEN} placeholders found in:\n${list}`
    );
  }

  return { blocked: false, matches: [] };
}

const isMainEntry =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainEntry) {
  const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
  try {
    const { matches } = assertNoLegalPlaceholdersInProduction(process.env, srcDir);
    if (matches.length > 0) {
      console.warn(
        `[check-legal-placeholders] Staging build allowed with ${matches.length} file(s) containing ${LEGAL_PLACEHOLDER_TOKEN}.`
      );
    } else {
      console.log('[check-legal-placeholders] No unresolved legal placeholders found.');
    }
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
