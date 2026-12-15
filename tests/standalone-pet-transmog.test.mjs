import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { petTransmogLook, petTransmogTarget, setPetTransmog, transmogChoices } from "../ro-survivors-frontend-2026-12-02/standalone-pet-transmog.js";
import { validateLook } from "../ro-survivors-frontend-2026-12-02/standalone-town-protocol.js";

const front = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const bundle = readFileSync(new URL("build/main-B5fPZH1M.js", front), "utf8");
const pets = { poring: { id: "poring" }, lunatic: { id: "lunatic" }, erdi: { id: "erdi", scale: 1 }, maya: { id: "maya", scale: .6 } };
const petList = Object.values(pets);
const accSheets = new Set(["poring", "lunatic"]);
const store = () => ({ pets: { poring: { intimacy: 400, at: 1, acc: true }, erdi: { intimacy: 250, at: 2 } } });

test("a pet can only take the look of a pet the account owns", () => {
  const s = store();
  assert.equal(setPetTransmog(s, "poring", "maya", pets), false, "maya is not owned");
  assert.equal(setPetTransmog(s, "poring", "ghost", pets), false, "not a pet");
  assert.equal(setPetTransmog(s, "lunatic", "erdi", pets), false, "lunatic itself is not owned");
  assert.equal(s.pets.poring.look, undefined);
  assert.equal(setPetTransmog(s, "poring", "erdi", pets), true);
  assert.equal(s.pets.poring.look, "erdi");
  assert.deepEqual(transmogChoices("poring", s, petList), ["erdi"]);
  assert.deepEqual(transmogChoices("erdi", s, petList), ["poring"]);
});

test("the look is drawn, intimacy and the accessory flag are kept", () => {
  const s = store();
  setPetTransmog(s, "poring", "erdi", pets);
  assert.equal(petTransmogLook("poring", "poring_acc", s, { pets, accSheets }), "erdi", "erdi has no accessory sheet: plain sheet");
  assert.equal(petTransmogLook("poring", "poring", s, { pets, accSheets }), "erdi");
  assert.deepEqual(s.pets.poring, { intimacy: 400, at: 1, acc: true, look: "erdi" });
  s.pets.lunatic = { intimacy: 1, at: 3 };
  setPetTransmog(s, "poring", "lunatic", pets);
  assert.equal(petTransmogLook("poring", "poring_acc", s, { pets, accSheets }), "lunatic_acc", "target with an accessory sheet keeps it");
  assert.equal(petTransmogLook("erdi", "erdi", s, { pets, accSheets }), "erdi", "other pets keep their own look");
});

test("the look survives a save round trip and is ignored while its pet is not owned", () => {
  const s = store();
  setPetTransmog(s, "poring", "erdi", pets);
  const imported = JSON.parse(JSON.stringify(s));
  assert.equal(petTransmogTarget("poring", imported, pets), "erdi");
  delete imported.pets.erdi;
  assert.equal(petTransmogTarget("poring", imported, pets), null);
  assert.equal(petTransmogLook("poring", "poring_acc", imported, { pets, accSheets }), "poring_acc");
  assert.equal(imported.pets.poring.look, "erdi", "kept for when erdi is owned again");
  assert.equal(petTransmogTarget("poring", { pets: { poring: { look: "erdi" }, erdi: {} } }, { poring: {} }), null, "unregistered pet");
});

test("restoring the original look clears the override", () => {
  const s = store();
  setPetTransmog(s, "poring", "erdi", pets);
  assert.equal(setPetTransmog(s, "poring", null, pets), true);
  assert.equal(s.pets.poring.look, undefined);
  setPetTransmog(s, "poring", "erdi", pets);
  assert.equal(setPetTransmog(s, "poring", "poring", pets), true);
  assert.equal(petTransmogLook("poring", "poring", s, { pets, accSheets }), "poring");
});

test("the bundle's look helper applies the look and keeps a raw mode for the album grid", () => {
  const start = bundle.indexOf("function oo(");
  const source = bundle.slice(start, bundle.indexOf("function Wo(", start));
  const context = { Ln: () => store(), z5: accSheets, $n: pets, petTransmogLook };
  vm.createContext(context);
  vm.runInContext(source, context);
  const s = store();
  setPetTransmog(s, "poring", "erdi", pets);
  assert.equal(context.oo("poring", s), "erdi");
  assert.equal(context.oo("poring", s, true), "poring_acc");
  assert.ok(bundle.includes("new JH(this,this.pet,n.pet)"), "pet lines and sounds stay the real pet's");
  assert.ok(bundle.includes("Tt(Wo(oo(Ye.id,I,!0)))"), "album cells show each pet's own look");
  assert.equal(bundle.split("mountPetTransmog({root:Z,petId:ae.id,").length, 2);
});

test("other players in town accept the transmogged look id", () => {
  const jobs = new Set(["swordsman"]);
  const equipment = { items: new Set(), pets: new Set(["poring", "poring_acc", "erdi"]) };
  assert.equal(validateLook({ job: "swordsman", gender: "m", pet: "erdi" }, jobs, equipment).pet, "erdi");
  assert.equal(validateLook({ job: "swordsman", gender: "m", pet: "../erdi" }, jobs, equipment).pet, undefined);
});
