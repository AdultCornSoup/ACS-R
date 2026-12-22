import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_BUILD_DIR,
  applyCustomPatches,
  checkCustomPatches,
  findBundleFiles,
  loadPatchSpecs,
} from "../scripts/apply-custom-patches.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(__dirname, "../scripts/apply-custom-patches.mjs");

test("apply-custom-patches.mjs --check passes on live bundles", () => {
  const res = checkCustomPatches({ buildDir: DEFAULT_BUILD_DIR });
  assert.equal(res.ok, true, `Missing patches: ${JSON.stringify(res.missing)}`);
  assert.ok(res.total >= 70, `Expected at least 70 patches, got ${res.total}`);

  const out = execFileSync(process.execPath, [SCRIPT, "--check"], { encoding: "utf8" });
  assert.match(out, /Custom bundle patch check OK/);
});

test("apply-custom-patches.mjs replays cleanly from unpatched bundles and is 100% idempotent", () => {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "acs-r-patch-test-"));
  try {
    const live = findBundleFiles(DEFAULT_BUILD_DIR);
    const specs = loadPatchSpecs();

    // Reconstruct clean unpatched bundles by reversing each patch in reverse order
    for (const [key, patches] of Object.entries(specs)) {
      const livePath = live[key];
      let text = readFileSync(livePath, "utf8");
      for (const patch of [...patches].reverse()) {
        assert.ok(text.includes(patch.replace), `Live bundle missing replace for ${patch.id}`);
        text = text.replace(patch.replace, () => patch.find);
      }
      // Give it a different hash name to verify hash-independent auto-discovery
      const renamed = key === "main" ? "main-TESTHASH.js" : "soul_linker-TESTHASH.js";
      writeFileSync(path.join(tmpDir, renamed), text, "utf8");
    }

    // --check must fail on clean unpatched bundles
    const beforeCheck = checkCustomPatches({ buildDir: tmpDir });
    assert.equal(beforeCheck.ok, false);
    assert.equal(beforeCheck.missing.length, beforeCheck.total);

    // First apply: applies every patch cleanly
    const first = applyCustomPatches({ buildDir: tmpDir });
    assert.equal(first.ok, true, JSON.stringify(first.errors));
    for (const s of first.summary) {
      assert.equal(s.applied, s.total);
      assert.equal(s.skipped, 0);
    }

    // Result must be byte-for-byte identical to the live merged bundles
    assert.equal(
      readFileSync(path.join(tmpDir, "main-TESTHASH.js"), "utf8"),
      readFileSync(live.main, "utf8"),
      "Patched main bundle must match live bundle byte-for-byte",
    );
    assert.equal(
      readFileSync(path.join(tmpDir, "soul_linker-TESTHASH.js"), "utf8"),
      readFileSync(live.soul_linker, "utf8"),
      "Patched soul_linker bundle must match live bundle byte-for-byte",
    );

    // --check must now pass
    const afterCheck = checkCustomPatches({ buildDir: tmpDir });
    assert.equal(afterCheck.ok, true);

    // Second apply: 100% idempotent (0 applied, all skipped)
    const second = applyCustomPatches({ buildDir: tmpDir });
    assert.equal(second.ok, true);
    for (const s of second.summary) {
      assert.equal(s.applied, 0);
      assert.equal(s.skipped, s.total);
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("apply-custom-patches.mjs fails loudly without writing when an anchor is missing", () => {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "acs-r-patch-fail-"));
  try {
    const live = findBundleFiles(DEFAULT_BUILD_DIR);
    copyFileSync(live.soul_linker, path.join(tmpDir, "soul_linker-BROKEN.js"));
    const brokenMain = path.join(tmpDir, "main-BROKEN.js");
    writeFileSync(brokenMain, "// empty upstream bundle without anchors\n", "utf8");

    const res = applyCustomPatches({ buildDir: tmpDir });
    assert.equal(res.ok, false);
    assert.ok(res.errors.length > 0);
    assert.equal(readFileSync(brokenMain, "utf8"), "// empty upstream bundle without anchors\n");
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
