/**
 * Guards the Android target API level recorded in `docs/release-checklist.md`:
 * the installed react-native version catalog must target API 36 or higher, the
 * latest recorded table row must match the installed react-native and catalog,
 * and no Gradle SDK override may be configured without extending this test.
 */

// tsconfig loads only the jest types, so Node's globals and modules are typed
// locally here (the same workaround as store-privacy-answers.test.ts).
declare const __dirname: string;

type Fs = {
  readFileSync(path: string, encoding: 'utf8'): string;
};
type Path = { join(...parts: string[]): string; resolve(...parts: string[]): string };
type PackageJson = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

const fs: Fs = require('fs');
const path: Path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const DOC = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'release-checklist.md'), 'utf8');
const TOML = fs.readFileSync(
  path.join(REPO_ROOT, 'node_modules', 'react-native', 'gradle', 'libs.versions.toml'),
  'utf8',
);
const RN_VERSION: string = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, 'node_modules', 'react-native', 'package.json'), 'utf8'),
).version;
const PACKAGE_JSON: PackageJson = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'),
);
const APP_CONFIG = fs.readFileSync(path.join(REPO_ROOT, 'app.config.ts'), 'utf8');

const MIN_TARGET_SDK = 36;
const TABLE_HEADER = [
  'Date',
  'Expo SDK',
  'react-native',
  'Source',
  'targetSdkVersion',
  'minSdkVersion',
  'compileSdkVersion',
  'Build id',
];

function catalogValue(key: string): number {
  const match = TOML.match(new RegExp(`^\\s*${key}\\s*=\\s*"(\\d+)"`, 'm'));
  if (!match) throw new Error(`${key} not found in react-native/gradle/libs.versions.toml`);
  return Number(match[1]);
}

// Split on `|` and trim cells, so column padding/alignment never matters.
function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function latestRow(): Record<string, string> {
  const lines = DOC.split('\n');
  const headerIndex = lines.findIndex((line) => {
    if (!line.trim().startsWith('|')) return false;
    const cells = tableCells(line);
    return (
      cells.length === TABLE_HEADER.length && TABLE_HEADER.every((name, i) => cells[i] === name)
    );
  });
  if (headerIndex === -1) {
    throw new Error(
      'Android target API level table not found in docs/release-checklist.md; add a row (with its header) to docs/release-checklist.md after each Expo SDK or react-native upgrade',
    );
  }
  const dataRows: string[][] = [];
  for (let i = headerIndex + 1; i < lines.length && lines[i].trim().startsWith('|'); i += 1) {
    const cells = tableCells(lines[i]);
    if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
    dataRows.push(cells);
  }
  const last = dataRows[dataRows.length - 1];
  if (!last) {
    throw new Error(
      'Android target API level table has no data row in docs/release-checklist.md; add a row to docs/release-checklist.md for the installed react-native',
    );
  }
  return Object.fromEntries(TABLE_HEADER.map((name, i) => [name, last[i] ?? '']));
}

describe('docs/release-checklist.md Android target API level', () => {
  it('react-native version catalog targets API 36 or higher', () => {
    expect(catalogValue('targetSdk')).toBeGreaterThanOrEqual(MIN_TARGET_SDK);
  });

  it('latest recorded row matches the installed react-native catalog', () => {
    const row = latestRow();
    expect(row['react-native']).toBe(RN_VERSION);
    expect(row.targetSdkVersion).toBe(String(catalogValue('targetSdk')));
    expect(row.minSdkVersion).toBe(String(catalogValue('minSdk')));
    expect(row.compileSdkVersion).toBe(String(catalogValue('compileSdk')));
  });

  it('latest recorded row targets API 36 or higher', () => {
    expect(Number(latestRow().targetSdkVersion)).toBeGreaterThanOrEqual(MIN_TARGET_SDK);
  });

  it('no Gradle SDK override is configured', () => {
    const pkg = 'expo-build-properties';
    const installed = Boolean(
      PACKAGE_JSON.dependencies?.[pkg] ?? PACKAGE_JSON.devDependencies?.[pkg],
    );
    if (installed) {
      throw new Error(
        `${pkg} is installed: the test must be extended to read the Gradle SDK override before adding it`,
      );
    }
    if (APP_CONFIG.includes(pkg)) {
      throw new Error(
        `app.config.ts mentions ${pkg}: the test must be extended to read the Gradle SDK override before adding it`,
      );
    }
    expect(installed).toBe(false);
    expect(APP_CONFIG.includes(pkg)).toBe(false);
  });
});
