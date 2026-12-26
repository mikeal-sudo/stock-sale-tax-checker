/* Works out the right cost and gain when someone sells shares they received from their employer.

   Rules read on 26 December 2026 from IRS Publication 525 (2025), the Instructions for Form 8949 (2025),
   the Instructions for Form 1099-B (2027) and section 423 of the Internal Revenue Code.
   Federal tax only. Nothing about the page is in this file. */
(function (root) {
  "use strict";

  /* Exact arithmetic. Shares and prices keep six decimal places. Money is whole cents. */
  var SIX = 1000000n;
  function parse(text) {
    var t = String(text === undefined || text === null ? "" : text).replace(/[$,\s]/g, "");
    if (!/^\d*\.?\d*$/.test(t) || !/\d/.test(t)) return null;
    var p = t.split(".");
    return BigInt(p[0] || "0") * SIX + BigInt(((p[1] || "") + "000000").slice(0, 6));
  }
  function nearest(n, d) { return Number((n * 2n + d) / (d * 2n)); }
  function cents(text) { var v = parse(text); return v === null ? null : nearest(v, 10000n); }
  function times(shares, price) { return nearest(shares * price, 10000000000n); }

  function money(c) {
    var n = Math.abs(c), whole = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (c < 0 ? "-$" : "$") + whole + "." + String(n % 100).padStart(2, "0");
  }

  function day(iso) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || "");
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3]));
    return d.getUTCDate() === +m[3] ? d : null;
  }
  /* The count starts on the day after the shares were received and includes the day of sale. */
  function heldMoreThan(years, from, to) {
    var d = new Date(from);
    d.setUTCDate(d.getUTCDate() + 1);
    d.setUTCFullYear(d.getUTCFullYear() + years);
    return to >= d;
  }

  var FORM = [
    { id: "shares", label: "Shares sold", kind: "number", help: "Box 1a" },
    { id: "sold", label: "Date sold", kind: "date", help: "Box 1c" },
    { id: "proceeds", label: "Sold for, in total", kind: "money", help: "Box 1d" },
    { id: "formBasis", label: "Cost shown on the form", kind: "money", help: "Box 1e. Leave it empty if the form shows none", optional: true },
    { id: "reported", label: "Was that cost reported to the IRS?", kind: "yesno", help: "Yes if box 12 is checked" }
  ];
  var PLANS = {
    rsu: { name: "RSUs", long: "restricted stock units", fields: [
      { id: "got", label: "Date the shares vested", kind: "date", help: "On your vesting statement" },
      { id: "value", label: "Value of one share that day", kind: "money", help: "On your vesting statement" }] },
    espp: { name: "Stock purchase plan", long: "an employee stock purchase plan", fields: [
      { id: "grant", label: "First day of the offer", kind: "date", help: "Form 3922, box 1" },
      { id: "got", label: "Date you bought", kind: "date", help: "Form 3922, box 2" },
      { id: "grantValue", label: "Value of one share on the first day", kind: "money", help: "Form 3922, box 3" },
      { id: "value", label: "Value of one share when you bought", kind: "money", help: "Form 3922, box 4" },
      { id: "price", label: "Price you paid for one share", kind: "money", help: "Form 3922, box 5" },
      { id: "grantPrice", label: "Price as if bought on the first day", kind: "money", help: "Form 3922, box 8, if filled in", optional: true }] },
    nso: { name: "Stock options", long: "nonqualified stock options", fields: [
      { id: "got", label: "Date you used the options", kind: "date", help: "On your exercise statement" },
      { id: "value", label: "Value of one share that day", kind: "money", help: "On your exercise statement" },
      { id: "price", label: "Price you paid for one share", kind: "money", help: "Your exercise price" }] }
  };

  var EXAMPLES = {
    rsu: { plan: "rsu", shares: "100", sold: "2025-11-03", proceeds: "9,250.00", formBasis: "", reported: "no", got: "2025-08-15", value: "88.00" },
    espp: { plan: "espp", shares: "100", sold: "2025-09-15", proceeds: "5,500.00", formBasis: "3,400.00", reported: "yes",
      grant: "2024-07-01", got: "2024-12-31", grantValue: "40.00", value: "50.00", price: "34.00", grantPrice: "34.00" },
    nso: { plan: "nso", shares: "200", sold: "2025-05-12", proceeds: "12,040.00", formBasis: "3,000.00", reported: "yes",
      got: "2025-05-12", value: "60.00", price: "15.00" }
  };

  /* What is missing or cannot be right. An empty object means the numbers can be used. */
  function problems(x) {
    var bad = {};
    FORM.concat(PLANS[x.plan].fields).forEach(function (f) {
      var v = x[f.id], empty = v === undefined || v === null || String(v).trim() === "";
      if (empty) { if (!f.optional && f.id !== "reported") bad[f.id] = "Needed"; return; }
      if (f.kind === "date" ? !day(v) : f.kind !== "yesno" && parse(v) === null) bad[f.id] = "Check this";
    });
    if (!bad.shares && parse(x.shares) === 0n) bad.shares = "Must be more than 0";
    if (!bad.sold && !bad.got && day(x.sold) < day(x.got)) bad.sold = "Earlier than the day you got the shares";
    if (x.plan === "espp" && !bad.grant && !bad.got && day(x.got) < day(x.grant)) bad.got = "Earlier than the first day of the offer";
    if (x.plan === "nso" && !bad.price && !bad.value && parse(x.price) > parse(x.value)) bad.price = "More than the shares were worth that day";
    return bad;
  }

  function assess(x) {
    var bad = problems(x);
    if (Object.keys(bad).length) return { ready: false, problems: bad };

    var shares = parse(x.shares), got = day(x.got), sold = day(x.sold), proceeds = cents(x.proceeds);
    var value = times(shares, parse(x.value)), paid = x.plan === "rsu" ? 0 : times(shares, parse(x.price));
    var wages, why, special = null, notes = [];

    if (x.plan === "rsu") {
      wages = value;
      why = "Your employer counted the value of the shares on the day they vested as pay.";
    } else if (x.plan === "nso") {
      wages = value - paid;
      why = "Your employer counted the value of the shares less the price you paid as pay.";
    } else {
      special = heldMoreThan(2, day(x.grant), sold) && heldMoreThan(1, got, sold);
      if (special) {
        var atGrant = times(shares, parse(x.grantValue)) - (parse(x.grantPrice) === null ? paid : times(shares, parse(x.grantPrice)));
        wages = Math.max(0, Math.min(atGrant, proceeds - paid));
        why = "You held the shares long enough for the special rule, so only the smaller of these counts as pay: the discount on the first day of the offer, or your whole profit.";
      } else {
        wages = Math.max(0, value - paid);
        why = "You sold before the special holding period ended, so the whole discount on the day you bought counts as pay.";
      }
      var low = parse(x.grantValue) < parse(x.value) ? parse(x.grantValue) : parse(x.value);
      if (parse(x.price) * 100n + SIX / 2n < low * 85n) notes.push("The price is below 85% of both share values. A standard plan cannot go that low, so check the numbers against Form 3922.");
    }

    var basis = paid + wages, gain = proceeds - basis, shown = cents(x.formBasis);
    var long = heldMoreThan(1, got, sold), toIRS = shown !== null && x.reported === "yes", right = shown === basis;
    var formGain = proceeds - (shown || 0);
    var row = { part: long ? "II" : "I", box: long ? (toIRS ? "D" : "E") : (toIRS ? "A" : "B"),
      b: x.got, c: x.sold, d: proceeds, e: toIRS ? shown : basis,
      f: shown !== null && !right ? "B" : "", g: shown === null || right ? null : (toIRS ? shown - basis : 0) };
    row.h = row.d - row.e + (row.g || 0);

    var year = (x.plan === "espp" ? x.sold : x.got).slice(0, 4);
    if (wages > 0) notes.unshift("Find " + money(wages) + " in the wages on your " + year + " Form W-2, box 1. If your employer left it out, you still have to report it as wages.");
    if (gain < 0) notes.push("You made a loss. If you got more of the same shares within 30 days before or after the sale, including by vesting or through a plan, ask a tax preparer about the wash sale rule. It may delay the loss.");

    return { ready: true, plan: x.plan, proceeds: proceeds, paid: paid, wages: wages, basis: basis, gain: gain, shown: shown,
      formGain: formGain, over: formGain - gain, long: long, special: special, why: why, row: row, right: right, notes: notes };
  }

  function extraTax(over, percent) { return Math.round(over * percent / 100); }

  function summary(x, r) {
    var line = function (k, v) { return k + ": " + v; };
    return ["Sale of " + x.shares + " employer shares (" + PLANS[x.plan].long + ")", line("Received", x.got), line("Sold", x.sold), "",
      line("Sold for", money(r.proceeds)), line("Paid", money(r.paid)), line("Already taxed as pay", money(r.wages)), line("Correct cost", money(r.basis)),
      line("Correct gain or loss", money(r.gain) + (r.long ? " (long-term)" : " (short-term)")),
      line("Gain on the broker's form", money(r.formGain)), "",
      "Form 8949, Part " + r.row.part + ", box " + r.row.box + ": (d) " + money(r.row.d) + ", (e) " + money(r.row.e) + ", (f) " + (r.row.f || "blank") +
        ", (g) " + (r.row.g === null ? "blank" : money(r.row.g)) + ", (h) " + money(r.row.h), ""].concat(r.notes).join("\n");
  }

  var api = { FORM: FORM, PLANS: PLANS, EXAMPLES: EXAMPLES, parse: parse, cents: cents, money: money, problems: problems, assess: assess, extraTax: extraTax, summary: summary };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Rules = api;
})(this);
