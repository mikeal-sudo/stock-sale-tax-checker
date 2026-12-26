/* Draws the page. All the tax rules are in rules.js. */
(function () {
  "use strict";
  var R = window.Rules, plan = "rsu", example = true, rate = "22", data = {};
  Object.keys(R.PLANS).forEach(function (k) { data[k] = Object.assign({}, R.EXAMPLES[k]); });

  function $(id) { return document.getElementById(id); }
  function make(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function button(text, cls, run) { var b = make("button", "btn " + cls, text); b.type = "button"; b.addEventListener("click", function () { run(b); }); return b; }
  function longDate(iso) { return new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); }

  function drawPlans() {
    var box = $("plans");
    Object.keys(R.PLANS).forEach(function (k) {
      var label = make("label"), input = make("input");
      input.type = "radio"; input.name = "plan"; input.value = k; input.checked = k === plan;
      input.addEventListener("change", function () { choose(k); });
      add(box, add(label, input, make("span", null, R.PLANS[k].name)));
    });
  }

  function choose(k) {
    plan = k;
    document.querySelectorAll("#plans input").forEach(function (i) { i.checked = i.value === k; });
    drawForm(); drawResult();
  }

  function field(f) {
    var box = make("div", "field"), id = "f-" + f.id, x = data[plan];
    var help = make("small", null, f.help); help.id = id + "-help";
    if (f.kind === "yesno") {
      box = make("fieldset", "field yesno");
      add(box, make("legend", null, f.label));
      ["yes", "no"].forEach(function (v) {
        var l = make("label"), i = make("input");
        i.type = "radio"; i.name = id; i.value = v; i.checked = x[f.id] === v;
        i.addEventListener("change", function () { x[f.id] = v; drawResult(); });
        add(box, add(l, i, make("span", null, v === "yes" ? "Yes" : "No")));
      });
      return add(box, help);
    }
    var label = make("label", null, f.label), input = make("input");
    label.htmlFor = id; input.id = id; input.value = x[f.id] || "";
    input.type = f.kind === "date" ? "date" : "text";
    if (f.kind !== "date") input.inputMode = "decimal";
    input.setAttribute("aria-describedby", id + "-help " + id + "-bad");
    input.addEventListener("input", function () { x[f.id] = input.value; drawResult(); });
    var bad = make("small", "bad"); bad.id = id + "-bad";
    return add(box, label, input, help, bad);
  }

  function drawForm() {
    var form = clear($("form"));
    if (example) add(form, add(make("p", "note"), make("span", null, "These are example numbers. "), button("Clear and use mine", "link", function () {
      example = false;
      Object.keys(data).forEach(function (k) { data[k] = { plan: k, reported: "no" }; });
      drawForm(); drawResult(); $("f-shares").focus();
    })));
    else add(form, add(make("p", "note"), button("Show the example again", "link", function () {
      example = true;
      Object.keys(data).forEach(function (k) { data[k] = Object.assign({}, R.EXAMPLES[k]); });
      drawForm(); drawResult();
    })));
    var one = make("div", "group"), two = make("div", "group");
    add(one, make("h2", null, "From the broker's form (1099-B)")); R.FORM.forEach(function (f) { add(one, field(f)); });
    add(two, make("h2", null, "From your employer's records")); R.PLANS[plan].fields.forEach(function (f) { add(two, field(f)); });
    add(form, one, two);
  }

  function row(cls, label, left, right) {
    var tr = make("tr", cls), th = make("th", null, label); th.scope = "row";
    return add(tr, th, left, right);
  }

  function drawResult() {
    var r = R.assess(data[plan]), box = clear($("result")), after = clear($("after"));
    var fields = R.FORM.concat(R.PLANS[plan].fields);
    fields.forEach(function (f) {
      var b = $("f-" + f.id + "-bad"), why = !r.ready && r.problems[f.id];
      if (b) { b.textContent = why && why !== "Needed" ? why : ""; $("f-" + f.id).setAttribute("aria-invalid", b.textContent ? "true" : "false"); }
    });
    if (!r.ready) {
      add(box, make("h2", null, "Your result will appear here"));
      var need = fields.filter(function (f) { return r.problems[f.id]; }), ul = make("ul", "need");
      need.forEach(function (f) { add(ul, make("li", null, f.label + (r.problems[f.id] === "Needed" ? "" : ": " + r.problems[f.id].toLowerCase()))); });
      add(box, make("p", null, "Still to fill in or correct:"), ul);
      return;
    }

    var m = R.money, verdict = make("p", "verdict"), more = "";
    verdict.setAttribute("role", "status");
    if (r.over > 0) {
      add(verdict, make("mark", null, m(r.over)), document.createTextNode(" too much gain on the form"));
      more = r.over === r.wages ? "You already paid tax on this amount as pay, so it would be taxed twice." : r.wages > 0 ? m(r.wages) + " of this was already taxed as pay. The rest is what you paid for the shares." : "The form leaves out what you paid for the shares.";
    } else if (r.over < 0) {
      add(verdict, make("mark", null, m(-r.over)), document.createTextNode(" too little gain on the form"));
      more = "The form shows a cost that is higher than yours.";
    } else {
      add(verdict, make("mark", null, "The form is right"));
      more = "The cost on the form already includes the part taxed as pay.";
    }
    add(box, verdict, make("p", "more", more));

    var table = make("table", "compare"), head = make("tr");
    ["", "The broker's form", "What really happened"].forEach(function (t) { var th = make(t ? "th" : "td", null, t); if (t) th.scope = "col"; add(head, th); });
    var gap = make("td", "gap", r.right ? "included" : "left out");
    var paidWrong = r.shown !== null && r.shown !== r.paid;
    add(table, add(make("thead"), head), add(make("tbody"),
      row(null, "Sold for", make("td", null, m(r.proceeds)), make("td", null, m(r.proceeds))),
      row(null, "Cost", make("td", null, r.shown === null ? "none shown" : m(r.shown)), make("td", null, m(r.paid))),
      row("pay", "Already taxed as pay", paidWrong && !r.right ? make("td", "gap", "not shown") : gap, make("td", null, m(r.wages))),
      row("gain", r.gain < 0 ? "Gain or loss" : "Gain", make("td", null, m(r.formGain)), make("td", null, m(r.gain)))));
    add(box, table);

    add(box, make("p", "why", r.why));
    if (r.over > 0) {
      var p = make("p", "tax"), select = make("select"), out = make("b");
      [10, 12, 15, 20, 22, 24, 32, 35, 37].forEach(function (n) { var o = make("option", null, n + "%"); o.value = n; o.selected = String(n) === rate; add(select, o); });
      select.setAttribute("aria-label", "Your tax rate");
      var show = function () { rate = select.value; out.textContent = m(R.extraTax(r.over, +rate)); };
      select.addEventListener("change", show); show();
      add(p, document.createTextNode("At a tax rate of "), select, document.createTextNode(" that is about "), out, document.createTextNode(" of extra tax."));
      add(box, p);
    }

    add(after, make("h2", null, r.right ? "How it goes on Form 8949" : "What to write on Form 8949"));
    add(after, make("p", null, "Part " + r.row.part + " (" + (r.long ? "held for more than a year" : "held for a year or less") + "), with box " + r.row.box + " checked at the top."));
    var cols = [["a", "Description", data[plan].shares + " shares"], ["b", "Date acquired", longDate(r.row.b)], ["c", "Date sold", longDate(r.row.c)], ["d", "Proceeds", m(r.row.d)],
      ["e", "Cost", m(r.row.e)], ["f", "Code", r.row.f || "blank"], ["g", "Adjustment", r.row.g === null ? "blank" : r.row.g < 0 ? "(" + m(-r.row.g) + ")" : m(r.row.g)], ["h", "Gain or loss", r.row.h < 0 ? "(" + m(-r.row.h) + ")" : m(r.row.h)]];
    var dl = make("dl", "line");
    cols.forEach(function (c) { add(dl, add(make("div", c[0] === "g" && r.row.g ? "hot" : null), add(make("dt"), make("b", null, "(" + c[0] + ")"), document.createTextNode(" " + c[1])), make("dd", null, c[2]))); });
    add(after, dl);
    if (r.row.g < 0) add(after, make("p", "small", "The brackets mean a minus. Code B tells the IRS that the cost on the broker's form is wrong."));

    add(after, make("h2", null, "Before you file"));
    var list = make("ul", "checks");
    r.notes.forEach(function (n) { add(list, make("li", null, n)); });
    add(list, make("li", null, "Keep your " + (plan === "espp" ? "Form 3922" : plan === "rsu" ? "vesting statement" : "exercise statement") + " with your tax records. It proves the correct cost."));
    add(after, list, add(make("p", "row"),
      button("Copy a summary for your tax preparer", "solid", function (b) { copyText(R.summary(data[plan], r)).then(function () { flash(b, "Copied"); }, function () { flash(b, "Copying failed"); }); }),
      button("Print", "", function () { window.print(); })));
  }

  function flash(b, text) {
    var old = b.dataset.text || b.textContent;
    b.dataset.text = old; b.textContent = text;
    window.setTimeout(function () { b.textContent = old; }, 2500);
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (ok, fail) {
      var t = document.body.appendChild(make("textarea")); t.value = text; t.select();
      var done = document.execCommand("copy"); document.body.removeChild(t);
      if (done) ok(); else fail();
    });
  }

  var hash = location.hash.slice(1);
  if (R.PLANS[hash]) plan = hash;
  drawPlans(); drawForm(); drawResult();
})();
