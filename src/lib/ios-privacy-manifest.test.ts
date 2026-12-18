/**
 * Guards the iOS privacy manifest declared in `app.config.ts`
 * (`ios.privacyManifests`): the manifest Expo merges into
 * `PrivacyInfo.xcprivacy` during prebuild must declare the required-reason API
 * categories and reasons shipped by installed packages, the template-default
 * collected data types, and `NSPrivacyTracking: false`, and
 * `docs/release-checklist.md` must name the manifest.
 */

import type { ExpoConfig } from 'expo/config';

// tsconfig loads only the jest types, so Node's globals and modules are typed
// locally here (the same workaround as store-privacy-answers.test.ts).
declare const __dirname: string;

type Dirent = { name: string; isDirectory(): boolean; isFile(): boolean };
type Fs = {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { withFileTypes: true }): Dirent[];
  existsSync(path: string): boolean;
};
type Path = {
  join(...parts: string[]): string;
  resolve(...parts: string[]): string;
  relative(from: string, to: string): string;
};

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Node modules are typed locally in this test
const fs: Fs = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Node modules are typed locally in this test
const path: Path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const DOC = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'release-checklist.md'), 'utf8');

type PrivacyManifests = NonNullable<NonNullable<ExpoConfig['ios']>['privacyManifests']>;
type MergedPrivacyInfo = {
  NSPrivacyAccessedAPITypes: {
    NSPrivacyAccessedAPIType: string;
    NSPrivacyAccessedAPITypeReasons: string[];
  }[];
  NSPrivacyCollectedDataTypes: {
    NSPrivacyCollectedDataType: string;
    NSPrivacyCollectedDataTypeLinked: boolean;
    NSPrivacyCollectedDataTypeTracking: boolean;
    NSPrivacyCollectedDataTypePurposes: string[];
  }[];
  NSPrivacyTracking: boolean;
  NSPrivacyTrackingDomains: string[];
};
type ConfigPlugins = {
  IOSConfig: {
    PrivacyInfo: {
      mergePrivacyInfo(
        existing: Record<string, never>,
        manifests: PrivacyManifests,
      ): MergedPrivacyInfo;
    };
  };
};

// Expo's own merge, the one prebuild runs in `withPrivacyInfo`.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- JS entry point, typed locally above
const { mergePrivacyInfo } = (require('expo/config-plugins') as ConfigPlugins).IOSConfig.PrivacyInfo;

// Required-reason API categories and reasons declared by the template.
const EXPECTED_REASONS: Record<string, string[]> = {
  NSPrivacyAccessedAPICategoryUserDefaults: ['CA92.1'],
  NSPrivacyAccessedAPICategoryFileTimestamp: ['C617.1', '0A2A.1', '3B52.1'],
  NSPrivacyAccessedAPICategoryDiskSpace: ['E174.1', '85F4.1'],
  NSPrivacyAccessedAPICategorySystemBootTime: ['35F9.1'],
};

// Template-default collected data types (summary (a) of docs/store-privacy-answers.md).
const EXPECTED_COLLECTED_DATA_TYPES = [
  'NSPrivacyCollectedDataTypeName',
  'NSPrivacyCollectedDataTypeEmailAddress',
  'NSPrivacyCollectedDataTypePhoneNumber',
  'NSPrivacyCollectedDataTypePhysicalAddress',
  'NSPrivacyCollectedDataTypePurchaseHistory',
  'NSPrivacyCollectedDataTypeCoarseLocation',
];
const APP_FUNCTIONALITY = 'NSPrivacyCollectedDataTypePurposeAppFunctionality';

// Keys the dependency scan must find; guards against a broken scan passing empty.
const POSITIVE_CONTROL_CATEGORIES = Object.keys(EXPECTED_REASONS);
const POSITIVE_CONTROL_REASONS = ['CA92.1', 'C617.1', 'E174.1', '35F9.1'];

// Optional integration env vars; the manifest must be declared with them set too.
const OPTIONAL_SDK_ENV: Record<string, string> = {
  EXPO_PUBLIC_ONESIGNAL_APP_ID: '00000000-0000-0000-0000-000000000000',
  EXPO_PUBLIC_SENTRY_DSN: 'https://examplePublicKey@o0.ingest.sentry.io/0',
  EXPO_PUBLIC_APPLE_PAY_MERCHANT_ID: 'merchant.com.example.storefront',
  EXPO_PUBLIC_APP_UNIVERSAL_LINK_DOMAINS: 'shop.example.com',
};

function loadConfig(env: Record<string, string> = {}): ExpoConfig {
  const saved: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(env)) {
    saved[key] = process.env[key];
    process.env[key] = value;
  }
  let config: ExpoConfig | undefined;
  try {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- re-import to re-run module-scope env reads
      config = (require('../../app.config') as { default: () => ExpoConfig }).default();
    });
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
  if (!config) throw new Error('app.config.ts did not export a default config function');
  return config;
}

function declaredManifests(env: Record<string, string> = {}): PrivacyManifests {
  const manifests = loadConfig(env).ios?.privacyManifests;
  if (!manifests) {
    throw new Error(
      'app.config.ts has no ios.privacyManifests; declare the iOS privacy manifest there (see docs/release-checklist.md)',
    );
  }
  return manifests;
}

function mergedManifest(env: Record<string, string> = {}): MergedPrivacyInfo {
  return mergePrivacyInfo({}, declaredManifests(env));
}

// Directories that never ship in the app and only slow the node_modules walk.
const PRUNED_DIRS = new Set(['example', 'android', '__tests__', '.git']);

function privacyManifestFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (PRUNED_DIRS.has(entry.name)) continue;
      files.push(...privacyManifestFiles(full));
    } else if (entry.isFile() && entry.name === 'PrivacyInfo.xcprivacy') {
      files.push(full);
    }
  }
  return files;
}

type ApiReasonPair = { category: string; reason: string };

// Plain XML text scan: each accessed-API entry is one `<dict>` inside
// NSPrivacyAccessedAPITypes (no nested dicts), so splitting on `<dict>` is safe.
function scanApiReasons(source: string): ApiReasonPair[] {
  const pairs: ApiReasonPair[] = [];
  for (const chunk of source.split('<dict>').slice(1)) {
    const block = chunk.split('</dict>')[0];
    const category = block.match(
      /<key>NSPrivacyAccessedAPIType<\/key>\s*<string>([^<]+)<\/string>/,
    )?.[1];
    if (!category) continue;
    const reasons =
      block.match(
        /<key>NSPrivacyAccessedAPITypeReasons<\/key>\s*<array>([\s\S]*?)<\/array>/,
      )?.[1] ?? '';
    for (const match of reasons.matchAll(/<string>([^<]+)<\/string>/g)) {
      pairs.push({ category, reason: match[1] });
    }
  }
  return pairs;
}

describe('ios.privacyManifests', () => {
  it('declares ios.privacyManifests in app.config.ts', () => {
    const manifests = declaredManifests();
    expect(Array.isArray(manifests.NSPrivacyAccessedAPITypes)).toBe(true);
  });

  it('keeps the privacy manifest when optional integrations are configured', () => {
    const config = loadConfig(OPTIONAL_SDK_ENV);
    expect(config.ios?.privacyManifests?.NSPrivacyTracking).toBe(false);
    expect(config.ios?.privacyManifests?.NSPrivacyCollectedDataTypes).toHaveLength(
      EXPECTED_COLLECTED_DATA_TYPES.length,
    );
  });

  it('declares NSPrivacyTracking false', () => {
    const merged = mergedManifest();
    expect(merged.NSPrivacyTracking).toBe(false);
    expect(merged.NSPrivacyTrackingDomains).toEqual([]);
  });

  it('declares every required-reason API category and reason shipped by installed packages', () => {
    const merged = mergedManifest();

    const declared = new Map(
      merged.NSPrivacyAccessedAPITypes.map((entry) => [
        entry.NSPrivacyAccessedAPIType,
        [...entry.NSPrivacyAccessedAPITypeReasons].sort(),
      ]),
    );
    expect([...declared.keys()].sort()).toEqual(Object.keys(EXPECTED_REASONS).sort());
    for (const [category, reasons] of Object.entries(EXPECTED_REASONS)) {
      expect(declared.get(category)).toEqual([...reasons].sort());
    }

    const nodeModules = path.join(REPO_ROOT, 'node_modules');
    if (!fs.existsSync(nodeModules)) {
      throw new Error(
        'node_modules is missing: run `npm ci` before the ios privacy manifest test so the dependency scan can run',
      );
    }
    const files = privacyManifestFiles(nodeModules);
    if (files.length === 0) {
      throw new Error(
        'no PrivacyInfo.xcprivacy files found under node_modules: the dependency scan is broken',
      );
    }

    const shippedCategories = new Set<string>();
    const shippedReasons = new Set<string>();
    for (const file of files) {
      for (const { category, reason } of scanApiReasons(fs.readFileSync(file, 'utf8'))) {
        shippedCategories.add(category);
        shippedReasons.add(`${category} ${reason}`);
        const declaredReasons = declared.get(category);
        if (!declaredReasons?.includes(reason)) {
          throw new Error(
            `${path.relative(REPO_ROOT, file)} uses ${category} reason ${reason}, which is not declared in app.config.ts ios.privacyManifests`,
          );
        }
      }
    }

    for (const category of POSITIVE_CONTROL_CATEGORIES) {
      if (!shippedCategories.has(category)) {
        throw new Error(
          `the dependency scan found no PrivacyInfo.xcprivacy declaring ${category}; the scan is broken`,
        );
      }
    }
    for (const reason of POSITIVE_CONTROL_REASONS) {
      if (![...shippedReasons].some((pair) => pair.endsWith(` ${reason}`))) {
        throw new Error(
          `the dependency scan found no PrivacyInfo.xcprivacy declaring reason ${reason}; the scan is broken`,
        );
      }
    }
  });

  it('declares the template-default collected data types', () => {
    const merged = mergedManifest();
    const declared = merged.NSPrivacyCollectedDataTypes;

    expect(declared.map((entry) => entry.NSPrivacyCollectedDataType).sort()).toEqual(
      [...EXPECTED_COLLECTED_DATA_TYPES].sort(),
    );
    for (const dataType of EXPECTED_COLLECTED_DATA_TYPES) {
      expect(declared.find((entry) => entry.NSPrivacyCollectedDataType === dataType)).toEqual({
        NSPrivacyCollectedDataType: dataType,
        NSPrivacyCollectedDataTypeLinked: true,
        NSPrivacyCollectedDataTypeTracking: false,
        NSPrivacyCollectedDataTypePurposes: [APP_FUNCTIONALITY],
      });
    }
  });

  it('names the privacy manifest in docs/release-checklist.md', () => {
    expect(DOC).toContain('PrivacyInfo.xcprivacy');
    expect(DOC).toContain('ios.privacyManifests');
  });
});
