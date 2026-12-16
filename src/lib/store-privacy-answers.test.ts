/**
 * Keeps `docs/store-privacy-answers.md` in sync with the code: every
 * `EXPO_PUBLIC_` key read by an analytics / monitoring / push module must be
 * listed in the doc, every such SDK must be named, and the Answers table must
 * keep its rows with the store-form columns filled in.
 */

// tsconfig loads only the jest types, so Node's globals and modules are typed
// locally here (the only workaround this file needs).
declare const __dirname: string;

type Dirent = { name: string; isDirectory(): boolean; isFile(): boolean };
type Fs = {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { withFileTypes: true }): Dirent[];
};
type Path = { join(...parts: string[]): string; resolve(...parts: string[]): string };
type PackageJson = { dependencies?: Record<string, string> };

const fs: Fs = require('fs');
const path: Path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const SRC_DIR = path.join(REPO_ROOT, 'src');
const DOC = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'store-privacy-answers.md'), 'utf8');
const PACKAGE_JSON: PackageJson = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'),
);

const SDK_PACKAGES = ['posthog-react-native', '@sentry/react-native', 'react-native-onesignal'];

// Optional SDKs shipped in dependencies that send data off the device when configured.
const DATA_PACKAGES = [
  'posthog-react-native',
  '@sentry/react-native',
  'react-native-onesignal',
  'expo-updates',
];

// Keys the scanner must find; guards against a broken scan passing with an empty set.
const POSITIVE_CONTROL = [
  'EXPO_PUBLIC_POSTHOG_KEY',
  'EXPO_PUBLIC_POSTHOG_HOST',
  'EXPO_PUBLIC_SENTRY_DSN',
  'EXPO_PUBLIC_ONESIGNAL_APP_ID',
];

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(full));
    else if (entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

function importedSdks(source: string): string[] {
  return SDK_PACKAGES.filter((pkg) => {
    const quoted = `['"]${pkg.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}['"]`;
    return new RegExp(`(from\\s+${quoted}|require\\(\\s*${quoted}\\s*\\)|import\\s+${quoted})`).test(
      source,
    );
  });
}

const sdkFiles = sourceFiles(SRC_DIR)
  .map((file) => ({ file, source: fs.readFileSync(file, 'utf8') }))
  .map(({ file, source }) => ({ file, source, sdks: importedSdks(source) }))
  .filter(({ sdks }) => sdks.length > 0);

const envKeys = new Set<string>();
for (const { source } of sdkFiles) {
  for (const match of source.match(/EXPO_PUBLIC_[A-Z0-9_]+/g) ?? []) envKeys.add(match);
}

function answersTable(): Record<string, string>[] {
  const lines = DOC.split('\n').filter((line) => line.trim().startsWith('|'));
  const cells = (line: string) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim());
  const header = lines.map(cells).find((row) => row[0] === 'ID' && row.includes('Apple label value'));
  if (!header) throw new Error('Answers table header not found in docs/store-privacy-answers.md');
  return lines
    .map(cells)
    .filter((row) => /^(PH|SE|OS|SH|EX)-\d+$/.test(row[0]))
    .map((row) => Object.fromEntries(header.map((name, i) => [name, row[i] ?? ''])));
}

describe('docs/store-privacy-answers.md', () => {
  it('finds the analytics, monitoring and push env keys in src/', () => {
    for (const key of POSITIVE_CONTROL) expect([...envKeys]).toContain(key);
  });

  it.each([...envKeys].sort())('lists %s in backticks', (key) => {
    const listed = DOC.includes(`\`${key}\``);
    if (!listed) throw new Error(`${key} is read in src/ but missing from docs/store-privacy-answers.md`);
    expect(listed).toBe(true);
  });

  it('names every SDK package imported in src/', () => {
    const imported = new Set(sdkFiles.flatMap(({ sdks }) => sdks));
    expect(imported.size).toBeGreaterThan(0);
    for (const pkg of imported) {
      if (!DOC.includes(pkg)) throw new Error(`${pkg} is imported in src/ but missing from the doc`);
    }
  });

  it('names every data-collecting SDK package from package.json in the doc', () => {
    const installed = DATA_PACKAGES.filter((pkg) => PACKAGE_JSON.dependencies?.[pkg]);
    expect(installed.length).toBeGreaterThan(0);
    for (const pkg of installed) {
      if (!DOC.includes(`\`${pkg}\``)) {
        throw new Error(`${pkg} is a dependency but missing from docs/store-privacy-answers.md`);
      }
    }
  });

  it('documents Expo Update when expo-updates is installed', () => {
    if (!PACKAGE_JSON.dependencies?.['expo-updates']) return;
    if (!DOC.includes('`EAS_PROJECT_ID`')) {
      throw new Error(
        'expo-updates is a dependency but `EAS_PROJECT_ID` is missing from docs/store-privacy-answers.md',
      );
    }
    const exRows = answersTable().filter((row) => (row.ID ?? '').startsWith('EX-'));
    if (exRows.length === 0) {
      throw new Error(
        'expo-updates is a dependency but docs/store-privacy-answers.md has no EX- row',
      );
    }
  });

  it('keeps at least 24 unique Answers rows with the store columns filled', () => {
    const rows = answersTable();
    expect(rows.length).toBeGreaterThanOrEqual(24);
    const ids = rows.map((row) => row.ID);
    expect(new Set(ids).size).toBe(ids.length);
    for (const row of rows) {
      for (const column of ['Collected?', 'Linked to you?', 'Apple label value', 'Play Data safety value']) {
        if (!row[column]) throw new Error(`${row.ID}: "${column}" is empty`);
      }
    }
  });
});
