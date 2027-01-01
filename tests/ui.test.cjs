const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const src = fs.readFileSync("static/app.js", "utf8");
const data = new Map();
const ctx = {
  localStorage: {
    getItem: (k) => data.get(k),
    setItem: (k, v) => data.set(k, v),
  },
  $: () => null,
};
vm.createContext(ctx);
function load(from, to) {
  vm.runInContext(
    src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from))),
    ctx,
  );
}
load("function dayKey", "async function allRows");
load("function ensure", "async function add");
load("let sendingEmail", "setInterval(");
test("local calendar day and inclusive rolling boundaries", () => {
  const today = new Date(2027, 0, 2, 14);
  const matches = (days, period) =>
    ctx.inRange(new Date(2027, 0, 2 - days, 0), period, "", "", today);
  assert(matches(0, "Today"));
  assert(!matches(1, "Today"));
  for (const n of [7, 30, 90]) {
    assert(matches(n - 1, n + " days"));
    assert(!matches(n, n + " days"));
    assert(!matches(-1, n + " days"));
  }
});
test("custom inclusive calendar range", () => {
  for (const d of [1, 2, 3, 4])
    assert.equal(
      ctx.inRange(
        new Date(2026, 5, d, 12),
        "Custom",
        "2026-06-02",
        "2026-06-03",
      ),
      d >= 2 && d <= 3,
    );
});
test("duplicate requests suppressed both during and after sending", async () => {
  data.clear();
  let calls = 0;
  const send = async () => {
    calls++;
    return { data: null };
  };
  const first = ctx.sendOnce(send);
  await assert.rejects(ctx.sendOnce(send), /timer/);
  await first;
  await assert.rejects(ctx.sendOnce(send), /timer/);
  assert.equal(calls, 1);
  assert(ctx.cooldown() > 0);
});
test("provider 429 gives guidance and a retry countdown", async () => {
  data.clear();
  await assert.rejects(
    ctx.sendOnce(async () => ({
      error: { status: 429, code: "over_email_send_rate_limit" },
    })),
    /one hour/,
  );
  assert(ctx.cooldown() > 0);
});
