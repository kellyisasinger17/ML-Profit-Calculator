const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { STANDARDS, parseCents, calculate, allocationPercentages, comparisonRows, clientQuote, financialCSV } = require('../calculator.js');
const sample = { manufacturing: '1220', materials: '545', other: '0', designer: '1500' };
test('revised standards are immutable', () => {
  assert.deepEqual(STANDARDS, { standardMargin: 35, preferredMargin: 45, taxRate: 8.875 });
  assert.ok(Object.isFrozen(STANDARDS));
});
test('matches all real commission acceptance calculations', () => {
  const r = calculate(sample);
  assert.equal(r.production, 176500); assert.equal(r.designer, 150000); assert.equal(r.basis, 326500);
  for (const [tier, expected] of [
    ['standard', { price: 502308, designer: 150000, contribution: 175808, tax: 44580, total: 546888 }],
    ['preferred', { price: 593637, designer: 150000, contribution: 267137, tax: 52685, total: 646322 }],
  ]) for (const [key, value] of Object.entries(expected)) assert.equal(r[tier][key], value, tier + ' ' + key);
  assert.equal(r.preferred.contribution - r.standard.contribution, 91329);
  assert.equal(r.preferred.designer - r.standard.designer, 0);
  assert.equal(r.standard.contributionMargin.toFixed(2), '35.00');
  assert.equal(r.preferred.contributionMargin.toFixed(2), '45.00');
});
test('costs reconcile exactly, prices round up and compensation stays fixed across margin and tax adjustments', () => {
  for (const materials of ['0', '0.01', '0.02', '3650.29', '999999.99'])
    for (const designer of ['0', '0.01', '1500'])
      for (const standardMargin of ['25', '35', '45.125', '75'])
        for (const preferredMargin of [standardMargin, '75'])
          for (const taxRate of ['0', '8.875', '10.125', '100']) {
            const r = calculate({ materials, designer, standardMargin, preferredMargin, taxRate });
            assert.equal(r.basis, r.production + r.designer);
            for (const o of [r.standard, r.preferred]) {
              assert.equal(r.production + o.designer + o.contribution, o.price);
              assert.equal(o.designer, parseCents(designer));
              assert.equal(o.price + o.tax, o.total);
              const denominator = BigInt(100000 - Math.round(o.targetMargin * 1000));
              assert.ok(BigInt(o.price) * denominator >= BigInt(r.basis) * 100000n);
              if (o.price) assert.ok(BigInt(o.price - 1) * denominator < BigInt(r.basis) * 100000n);
              assert.equal(o.contributionMargin, o.price ? o.contribution / o.price * 100 : null);
              assert.equal(o.beforeDesignerMargin, o.price ? (o.price - r.production) / o.price * 100 : null);
              assert.equal(o.markup, r.basis ? o.contribution / r.basis * 100 : null);
              const units = BigInt(Math.round(Number(taxRate) * 1000));
              assert.equal(o.tax, Number((BigInt(o.price) * units * 2n + 100000n) / 200000n));
            }
          }
});
test('zero values, empty monetary fields, equal margins and separately rounded tax are valid', () => {
  const r = calculate({ materials: '', designer: '' });
  for (const o of [r.standard, r.preferred]) {
    assert.equal(o.price, 0); assert.equal(o.contributionMargin, null); assert.equal(o.markup, null); assert.equal(o.beforeDesignerMargin, null);
  }
  assert.ok(comparisonRows(r).some(row => row[0] === 'Actual Business Contribution Margin' && row[1] === '—'));
  const equal = calculate({ ...sample, preferredMargin: '35' }); assert.deepEqual(equal.standard, equal.preferred);
  const halfCent = calculate({ materials: '0.01', standardMargin: '50', preferredMargin: '50', taxRate: '25' });
  assert.equal(halfCent.standard.price, 2); assert.equal(halfCent.standard.tax, 1); assert.equal(halfCent.standard.total, 3);
});
test('decimal USD input is exact and invalid amounts are rejected', () => {
  for (const [value, cents] of [['0.29', 29], ['.50', 50], ['$1,234.56', 123456], ['', 0], ['1.', 100]]) assert.equal(parseCents(value), cents);
  for (const value of ['-1', '1.001', 'NaN', 'Infinity', '1e3', '1,23', '12abc', '10000000001', '.']) {
    assert.throws(() => parseCents(value)); assert.throws(() => calculate({ designer: value }));
  }
  assert.throws(() => calculate({ designer: '10000000000' }), /too large/);
});
test('percentage limits reject malformed values and preferred below standard', () => {
  for (const key of ['standardMargin', 'preferredMargin'])
    for (const value of ['24.999', '75.001', '100', '-1', '', 'NaN', '35.0001', '1e2']) assert.throws(() => calculate({ [key]: value }));
  for (const taxRate of ['-0.001', '100.001', '', 'Infinity', '8.8751']) assert.throws(() => calculate({ taxRate }));
  assert.throws(() => calculate({ standardMargin: '46', preferredMargin: '45' }), /at least/);
  assert.equal(calculate({ standardMargin: '75', preferredMargin: '75' }).preferred.targetMargin, 75);
});
test('client quotes contain only approved external details', () => {
  const r = calculate(sample);
  for (const o of [r.standard, r.preferred]) {
    const quote = clientQuote({ client: 'Ada', description: 'Emerald ring' }, o);
    assert.match(quote, /Client: Ada\nCommission: Emerald ring/);
    assert.ok(quote.includes('Total Amount Due: '));
    assert.ok(!/Standard|Preferred|Manufacturing|Materials|profit|margin|Designer|Growth|Basis/.test(quote));
  }
  assert.match(clientQuote({}, r.standard), /Total Amount Due: \$5,468\.88/);
});
test('CSV includes revised financial fields, accurate figures and safe text', () => {
  const csv = financialCSV({ client: '=SUM(1,2)', description: 'Ring "A"' }, calculate(sample));
  const parse = line => Array.from(line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g), m => m[1].replaceAll('""', '"'));
  const [headers, values] = csv.trim().split('\r\n').map(parse);
  assert.equal(headers.length, values.length);
  const data = Object.fromEntries(headers.map((h, i) => [h, values[i]]));
  for (const [key, value] of Object.entries({ 'Total Production Cost': '1765.00', 'Total Cost Basis': '3265.00', 'Standard Pre-Tax Selling Price': '5023.08', 'Preferred Pre-Tax Selling Price': '5936.37', 'Standard Sales Tax': '445.80', 'Preferred Sales Tax': '526.85', 'Standard Designer Compensation': '1500.00', 'Preferred Designer Compensation': '1500.00', 'Preferred Maison Lançon Business Contribution': '2671.37', 'Additional Maison Lançon Business Contribution': '913.29', 'Sales Tax Rate': '8.875%' })) assert.equal(data[key], value);
  assert.equal(data.Client, "'=SUM(1,2)"); assert.equal(data.Commission, 'Ring "A"');
  assert.ok(!/40%|60%|Growth|Adjusted Pricing|Retained Profit|Desired Minimum|Gross Margin/.test(csv));
});

test('static application has no build, authentication, persistent storage or data-transmission APIs', () => {
  assert.ok(!fs.existsSync('package.json'));
  const js = fs.readFileSync('calculator.js', 'utf8');
  assert.ok(!/\b(fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|sendBeacon)\b/.test(js));
  const html = fs.readFileSync('index.html', 'utf8');
  assert.match(html, /name="robots" content="noindex, nofollow"/);
  assert.match(html, /https:\/\/fonts\.googleapis\.com\/css2\?family=Cormorant/);
  assert.ok(!fs.readFileSync('styles.css', 'utf8').includes('Inter'));
  assert.match(fs.readFileSync('netlify.toml', 'utf8'), /publish = "\."/);
});

test('displayed allocation percentages reconcile to 100 without changing dollar amounts', () => {
  for (const amounts of [[1, 1, 1], [176500, 150000, 175808], [176500, 150000, 267137], [0, 1, 2], [1, 0, 0]]) {
    assert.equal(allocationPercentages(amounts).reduce((sum, p) => sum + Math.round(p * 100), 0), 10000);
  }
  assert.deepEqual(allocationPercentages([0, 0, 0]), [null, null, null]);
});
