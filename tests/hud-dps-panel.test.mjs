import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const front = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const css = readFileSync(new URL("standalone-content.css", front), "utf8");
const html = readFileSync(new URL("index.html", front), "utf8");

test("展開的本局傷害面板位於倍速／自動欄左側，並與其頂端對齊", () => {
  const rule = css.match(/\n#dps \{([^}]*)\}/);
  assert.ok(rule, "#dps override exists");
  // minimap inset + minimap + 8px + 56px strip + 8px
  assert.match(rule[1], /right:\s*calc\(var\(--col-r, 12px\) \+ var\(--col-w, 160px\) \+ 72px\)/);
  assert.match(rule[1], /top:\s*var\(--col-t, 12px\)/);
  assert.match(css, /@media \(pointer: coarse\) \{\s*#dps \{ top: calc\(var\(--col-t, 12px\) \+ 52px\); \}/);
  assert.match(css, /#battle-controls \{[^}]*width: 56px/);
  assert.ok(html.indexOf("standalone-content.css") > html.indexOf("build/main-"), "override loads after the bundle CSS");
});
