# Stock Sale Tax Checker

**Open it:** https://mikeal-sudo.github.io/stock-sale-tax-checker/

When you sell shares you got from your employer, the broker's tax form (Form 1099-B) leaves out the part that was already taxed as wages. If you copy the form as it is, you can pay tax on the same money twice. This page works out the real gain and shows what to write on Form 8949.

![The broker's form next to what really happened, with $8,800.00 too much gain on the form](screenshot.png)

Three made-up examples: [RSUs](https://mikeal-sudo.github.io/stock-sale-tax-checker/#rsu), [a stock purchase plan](https://mikeal-sudo.github.io/stock-sale-tax-checker/#espp) and [stock options](https://mikeal-sudo.github.io/stock-sale-tax-checker/#nso).

## What it does

- Covers restricted stock units (RSUs), employee stock purchase plans and nonqualified stock options.
- Puts the broker's form next to what really happened, so the missing line is easy to see.
- Works out whether the gain is short-term or long-term, and applies the special holding rule for stock purchase plans.
- Fills in the Form 8949 line: the box to check, code B and the adjustment.
- Lists what to check before filing, such as whether the amount is in the wages on Form W-2.

## How it is tested

Run `node --test` (Node 18 or later). There are 8 tests. They include:

- three worked examples published by the IRS: Examples 10 and 11 in Publication 525, and Example 4 in the Instructions for Form 8949
- the one-year and two-year holding periods, counted to the day
- 20,000 random sales, checking that every dollar is counted once and that the Form 8949 line comes to the real gain

## Files

| File | What it holds |
|---|---|
| `rules.js` | The tax rules and the arithmetic, in whole cents |
| `rules.test.js` | The tests |
| `index.html`, `page.js`, `style.css` | The page |

## Sources

IRS Publication 525 (2025), the Instructions for Form 8949 (2025), the Instructions for Form 1099-B (2027) and section 423 of the Internal Revenue Code, read on December 26, 2026.

## Limits

It covers US federal tax only. It leaves out incentive stock options (ISOs), the alternative minimum tax and state tax. Enter shares from different dates separately. This is general information and not tax advice.

## About

This project is part of Micheal Adeleke's portfolio. He has more than 11 years of experience in wealth management and banking, including company stock plans, and has passed the FINRA Securities Industry Essentials (SIE) exam.
