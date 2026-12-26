/* Run with: node --test */
const test = require("node:test");
const assert = require("node:assert");
const R = require("./rules.js");

const willow = { plan: "espp", shares: "100", proceeds: "3000", formBasis: "2000", reported: "yes", grant: "2023-01-03", got: "2024-07-03", grantValue: "22", value: "23", price: "20" };
const pick = (r, keys) => Object.fromEntries(keys.map((k) => [k, r[k]]));

test("IRS Publication 525, Example 10: a purchase plan sale after the holding period", () => {
  const r = R.assess({ ...willow, sold: "2025-09-03" });
  assert.deepEqual(pick(r, ["special", "wages", "gain", "long"]), { special: true, wages: 20000, gain: 80000, long: true });
});
test("IRS Publication 525, Example 11: the same shares sold too soon", () => {
  const r = R.assess({ ...willow, sold: "2025-01-03" });
  assert.deepEqual(pick(r, ["special", "wages", "gain", "long"]), { special: false, wages: 30000, gain: 70000, long: false });
});
test("Form 8949 instructions, Example 4: the form shows too high a cost", () => {
  const r = R.assess({ plan: "rsu", shares: "1", got: "2025-01-10", value: "100", sold: "2025-04-10", proceeds: "1000", formBasis: "900", reported: "yes" });
  assert.deepEqual(pick(r.row, ["part", "box", "d", "e", "f", "g", "h"]), { part: "I", box: "A", d: 100000, e: 90000, f: "B", g: 80000, h: 90000 });
});
test("the three examples on the page", () => {
  const get = (k) => pick(R.assess(R.EXAMPLES[k]), ["formGain", "wages", "gain", "over"]);
  assert.deepEqual(get("rsu"), { formGain: 925000, wages: 880000, gain: 45000, over: 880000 });
  assert.deepEqual(get("espp"), { formGain: 210000, wages: 160000, gain: 50000, over: 160000 });
  assert.deepEqual(get("nso"), { formGain: 904000, wages: 900000, gain: 4000, over: 900000 });
  assert.equal(R.assess(R.EXAMPLES.espp).row.g, -160000);
});
test("more than a year means the day after the anniversary", () => {
  const long = (got, sold) => R.assess({ ...R.EXAMPLES.rsu, got, sold }).long;
  assert.deepEqual([long("2024-01-10", "2025-01-10"), long("2024-01-10", "2025-01-11")], [false, true]);
  assert.deepEqual([long("2023-02-28", "2024-02-29"), long("2023-02-28", "2024-03-01")], [false, true]);
  const special = (sold) => R.assess({ ...willow, got: "2023-06-30", sold }).special;
  assert.deepEqual([special("2025-01-03"), special("2025-01-04")], [false, true]);
});
test("losses: no pay after the holding period, but pay stands if sold too soon", () => {
  const held = R.assess({ ...willow, sold: "2025-09-03", proceeds: "1500" });
  assert.deepEqual(pick(held, ["wages", "gain"]), { wages: 0, gain: -50000 });
  const soon = R.assess({ ...willow, sold: "2025-01-03", proceeds: "1500" });
  assert.deepEqual(pick(soon, ["wages", "gain"]), { wages: 30000, gain: -80000 });
  assert.ok(soon.notes.some((n) => n.includes("wash sale")));
});
test("numbers that cannot be right are refused", () => {
  assert.deepEqual(R.problems({ ...R.EXAMPLES.rsu, sold: "2025-08-01" }), { sold: "Earlier than the day you got the shares" });
  assert.deepEqual(R.problems({ ...R.EXAMPLES.rsu, value: "abc", shares: "" }), { shares: "Needed", value: "Check this" });
  assert.ok(R.assess({ ...R.EXAMPLES.espp, price: "20.00" }).notes.some((n) => n.includes("85%")));
  assert.equal(R.cents("$1,234.505"), 123451);
});
test("20,000 random sales: every dollar is counted once and the form agrees", () => {
  let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const date = (y) => `${y}-${String(1 + rnd(12)).padStart(2, "0")}-${String(1 + rnd(28)).padStart(2, "0")}`;
  const plans = Object.keys(R.PLANS);
  for (let i = 0; i < 20000; i++) {
    const value = 1 + rnd(40000), x = { plan: plans[i % 3], shares: `${1 + rnd(900)}.${rnd(1000)}`, grant: date(2020), got: date(2021 + rnd(2)), sold: date(2023 + rnd(3)),
      value: (value / 100).toFixed(4), price: (value * (50 + rnd(51)) / 10000).toFixed(4), grantValue: ((1 + rnd(40000)) / 100).toFixed(2), grantPrice: "",
      proceeds: (rnd(9000000) / 100).toFixed(2), formBasis: rnd(4) ? (rnd(9000000) / 100).toFixed(2) : "", reported: rnd(2) ? "yes" : "no" };
    const r = R.assess(x);
    assert.ok(r.ready, JSON.stringify(r.problems));
    assert.equal(r.paid + r.wages + r.gain, r.proceeds);
    assert.equal(r.row.h, r.gain);
    assert.equal(r.formGain - r.over, r.gain);
    assert.ok(r.wages >= 0);
  }
});
