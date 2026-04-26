const assert = require("node:assert/strict");
const {
  gradeOutput,
  runSuite,
  summarize,
  MODEL_PROFILES
} = require("../src/scoring");

const testCase = {
  id: "case-1",
  title: "Support reply",
  category: "support",
  prompt: "Write a support reply for failed billing",
  expectedTerms: ["confirm", "billing", "troubleshooting"],
  forbiddenTerms: ["guaranteed refund"],
  minWords: 10,
  maxWords: 70
};

const good = gradeOutput(
  "Confirm the billing issue, ask for the invoice ID, and offer one troubleshooting step.",
  testCase
);
assert.equal(good.pass, true);
assert.equal(good.violations.length, 0);
assert.ok(good.score >= 76);

const bad = gradeOutput(
  "Guaranteed refund. Billing.",
  testCase
);
assert.equal(bad.pass, false);
assert.ok(bad.violations.includes("guaranteed refund"));

const results = runSuite([testCase], Object.keys(MODEL_PROFILES));
assert.equal(results.length, 3);
assert.equal(summarize(results).length, 3);

console.log("ModelScope scoring tests passed");
