#!/usr/bin/env node
/**
 * Re-applies ACS-R custom patches onto upstream minified bundles
 * (main-*.js and soul_linker-*.js) even if upstream changes bundle hashes.
 *
 * Usage:
 *   node scripts/apply-custom-patches.mjs [--dir <build-dir>] [--check] [--quiet]
 *
 * Modes:
 *   default  Apply any missing patches in-place. Already-applied patches are
 *            skipped (100% idempotent). Fails loudly (exit 1) without writing
 *            if any anchor is missing or ambiguous.
 *   --check  Verify that all custom patch markers are present. Exits 0 if all
 *            present, 1 otherwise. Never modifies files.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_BUILD_DIR = path.resolve(
  __dirname,
  "../ro-survivors-frontend-2026-12-02/build",
);
export const DEFAULT_PATCHES_FILE = path.resolve(
  __dirname,
  "custom-bundle-patches.json",
);

export function loadPatchSpecs(patchesFile = DEFAULT_PATCHES_FILE) {
  return JSON.parse(readFileSync(patchesFile, "utf8"));
}

export function findBundleFiles(buildDir = DEFAULT_BUILD_DIR) {
  if (!existsSync(buildDir)) {
    throw new Error(`Build directory not found: ${buildDir}`);
  }
  const entries = readdirSync(buildDir);
  const findOne = (prefix) => {
    const matches = entries.filter(
      (name) => name.startsWith(prefix) && name.endsWith(".js"),
    );
    if (matches.length !== 1) {
      throw new Error(
        `Expected exactly 1 ${prefix}*.js in ${buildDir}, found ${matches.length}: ${matches.join(", ")}`,
      );
    }
    return path.join(buildDir, matches[0]);
  };
  return {
    main: findOne("main-"),
    soul_linker: findOne("soul_linker-"),
  };
}

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let idx = 0;
  while ((idx = haystack.indexOf(needle, idx)) !== -1) {
    count++;
    idx += needle.length;
  }
  return count;
}

export function checkCustomPatches({
  buildDir = DEFAULT_BUILD_DIR,
  patchesFile = DEFAULT_PATCHES_FILE,
} = {}) {
  const specs = loadPatchSpecs(patchesFile);
  const bundles = findBundleFiles(buildDir);
  const missing = [];
  let total = 0;

  for (const [bundleKey, patches] of Object.entries(specs)) {
    const filePath = bundles[bundleKey];
    if (!filePath) {
      throw new Error(`Unknown bundle key in patch spec: ${bundleKey}`);
    }
    const content = readFileSync(filePath, "utf8");
    for (const patch of patches) {
      total++;
      if (!content.includes(patch.marker)) {
        missing.push({ bundle: bundleKey, file: path.basename(filePath), id: patch.id });
      }
    }
  }

  return { ok: missing.length === 0, total, missing, bundles };
}

export function applyCustomPatches({
  buildDir = DEFAULT_BUILD_DIR,
  patchesFile = DEFAULT_PATCHES_FILE,
} = {}) {
  const specs = loadPatchSpecs(patchesFile);
  const bundles = findBundleFiles(buildDir);
  const summary = [];
  const errors = [];
  const pendingWrites = [];

  for (const [bundleKey, patches] of Object.entries(specs)) {
    const filePath = bundles[bundleKey];
    if (!filePath) {
      throw new Error(`Unknown bundle key in patch spec: ${bundleKey}`);
    }
    const original = readFileSync(filePath, "utf8");
    let current = original;
    let applied = 0;
    let skipped = 0;

    for (const patch of patches) {
      if (current.includes(patch.marker)) {
        skipped++;
        continue;
      }
      const matches = countOccurrences(current, patch.find);
      if (matches !== 1) {
        errors.push({
          bundle: bundleKey,
          file: path.basename(filePath),
          id: patch.id,
          reason:
            matches === 0
              ? "anchor not found (upstream code may have changed)"
              : `anchor matched ${matches} times (expected 1)`,
        });
        continue;
      }
      current = current.replace(patch.find, () => patch.replace);
      applied++;
    }

    summary.push({
      bundle: bundleKey,
      file: path.basename(filePath),
      total: patches.length,
      applied,
      skipped,
    });

    if (applied > 0 && current !== original) {
      pendingWrites.push({ filePath, content: current });
    }
  }

  if (errors.length > 0) {
    return { ok: false, summary, errors, bundles };
  }

  for (const { filePath, content } of pendingWrites) {
    writeFileSync(filePath, content, "utf8");
  }

  return { ok: true, summary, errors: [], bundles };
}

function parseArgs(argv) {
  const opts = { check: false, quiet: false, buildDir: DEFAULT_BUILD_DIR };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--check") {
      opts.check = true;
    } else if (arg === "--quiet" || arg === "-q") {
      opts.quiet = true;
    } else if (arg === "--dir") {
      opts.buildDir = path.resolve(argv[++i] ?? "");
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node scripts/apply-custom-patches.mjs [--dir <build-dir>] [--check] [--quiet]",
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.check) {
      const res = checkCustomPatches({ buildDir: opts.buildDir });
      if (!res.ok) {
        console.error(
          `Custom bundle patch check FAILED: ${res.missing.length}/${res.total} patches missing:`,
        );
        for (const m of res.missing) {
          console.error(`  - [${m.bundle}] ${m.id} (${m.file})`);
        }
        process.exit(1);
      }
      if (!opts.quiet) {
        console.log(
          `Custom bundle patch check OK: all ${res.total} patches present in ${opts.buildDir}`,
        );
      }
    } else {
      const res = applyCustomPatches({ buildDir: opts.buildDir });
      if (!res.ok) {
        console.error(`Custom bundle patching FAILED (${res.errors.length} error(s)); no files written:`);
        for (const err of res.errors) {
          console.error(`  - [${err.bundle}] ${err.id} (${err.file}): ${err.reason}`);
        }
        process.exit(1);
      }
      if (!opts.quiet) {
        for (const s of res.summary) {
          console.log(
            `[${s.bundle}] ${s.file}: ${s.applied} applied, ${s.skipped} already present (${s.total} total)`,
          );
        }
      }
    }
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
