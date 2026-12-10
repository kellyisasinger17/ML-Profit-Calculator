const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { STANDARDS, parseCents, calculate, comparisonRows, clientQuote, financialCSV } = require('../calculator.js');
const sample = { manufacturing: '1000', materials: '2650', other: '0', desired: '1000' };
function csvRecord(text) {
  const parse = line => Array.from(line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g), match => match[1].replaceAll('""', '"'));
  const [head, row] = text.trim().split('\r\n');
  const headers = parse(head), values = parse(row);
  assert.equal(headers.length, values.length);
  return Object.fromEntries(headers.map((header, i) => [header, values[i]]));
}
test('fixed standards are immutable and distinct', () => {
  assert.deepEqual(STANDARDS, { lowMargin: 45, highMargin: 55, designerShare: 40, maisonShare: 60, taxBasisPoints: 880 });
  assert.ok(Object.isFrozen(STANDARDS));
});
test('matches every supplied standard acceptance figure', () => {
  const r = calculate(sample);
  assert.equal(r.production, 365000);
  for (const [tier, expected] of [
    ['low', { price: 663637, grossProfit: 298637, designer: 119455, retained: 179182, tax: 58400, total: 722037 }],
    ['high', { price: 811112, grossProfit: 446112, designer: 178445, retained: 267667, tax: 71378, total: 882490 }],
  ]) for (const [key, value] of Object.entries(expected)) assert.equal(r[tier][key], value, tier + ' ' + key);
  assert.ok(r.low.actualMargin >= 45);
  assert.ok(r.high.actualMargin >= 55);
});
test('minimum designer compensation raises only the low-end price as specified', () => {
  const r = calculate({ ...sample, desired: '1500' });
  assert.equal(r.minimumPrice, 740000);
  for (const [key, expected] of Object.entries({ price: 740000, grossProfit: 375000, designer: 150000, retained: 225000, tax: 65120, total: 805120, adjusted: true })) assert.equal(r.low[key], expected);
  assert.equal(r.high.price, 811112);
  assert.equal(r.high.adjusted, false);
  assert.equal(r.samePriceFromMinimum, false);
});
test('a high desired minimum can legitimately equalize both pricing options', () => {
  const r = calculate({ ...sample, desired: '3000' });
  assert.equal(r.low.price, 1115000);
  assert.equal(r.high.price, r.low.price);
  assert.equal(r.low.designer, 300000);
  assert.equal(r.samePriceFromMinimum, true);
});
test('zero revenue never produces NaN, Infinity or a misleading margin', () => {
  const r = calculate({});
  assert.equal(r.production, 0);
  assert.equal(r.low.total, 0);
  assert.equal(r.low.actualMargin, null);
  assert.equal(r.low.retainedMargin, null);
  assert.equal(r.samePriceFromMinimum, false);
  assert.ok(comparisonRows(r).some(row => row[0] === 'Actual Gross Margin' && row[1] === '—'));
  const paid = calculate({ desired: '0.01' });
  assert.equal(paid.low.price, 3);
  assert.equal(paid.low.designer, 1);
  assert.equal(paid.samePriceFromMinimum, true);
});
test('decimal USD inputs parse exactly, including grouped values and blanks', () => {
  for (const [input, cents] of [['0.29', 29], ['12.1', 1210], ['.50', 50], ['$1,234.56', 123456], ['', 0], ['  ', 0], ['1.', 100]]) assert.equal(parseCents(input), cents);
  assert.equal(calculate({ materials: '0.01', manufacturing: '0.02', other: '0.03' }).production, 6);
});
test('invalid, negative, overprecise and oversized amounts are rejected', () => {
  for (const value of ['-1', '1.001', 'NaN', 'Infinity', '1e3', '1,23', '12abc', '10000000001', '.']) {
    assert.throws(() => parseCents(value));
    assert.throws(() => calculate({ materials: value }));
  }
  assert.throws(() => calculate({ desired: '10000000000' }), /too large/);
});
test('all costs and distributions reconcile, targets are met and minimum earnings are respected', () => {
  for (const manufacturing of ['0', '0.01', '1000.29', '999999.99']) for (const desired of ['0', '0.01', '1000.01', '1500', '1000000']) {
    const r = calculate({ manufacturing, materials: '0.03', other: '0.17', desired });
    for (const o of [r.low, r.high]) {
      assert.equal(r.production + o.designer + o.retained, o.price);
      assert.equal(o.grossProfit, o.designer + o.retained);
      assert.equal(o.price + o.tax, o.total);
      assert.ok(o.designer >= parseCents(desired));
      assert.ok(BigInt(o.grossProfit) * 100n >= BigInt(o.price) * BigInt(o.targetMargin));
      assert.equal(o.actualMargin, o.grossProfit / o.price * 100);
      assert.equal(o.retainedMargin, o.retained / o.price * 100);
      assert.ok(Math.abs(o.designer - o.grossProfit * 0.4) <= 0.5000001);
    }
  }
});
test('designer minimum is not added to production or deducted from gross profit twice', () => {
  const a = calculate(sample), b = calculate({ ...sample, desired: '1500' });
  assert.equal(a.production, b.production);
  assert.equal(b.low.grossProfit, b.low.price - b.production);
  assert.equal(b.high.grossProfit, a.high.grossProfit);
});
test('client quotes contain only approved external fields', () => {
  const r = calculate(sample);
  const quote = clientQuote({ client: 'Ada', description: 'Emerald ring' }, r.low);
  assert.equal(quote, 'Maison Lançon\nCustom Jewelry Commission\n\nClient: Ada\nCommission: Emerald ring\n\nPre-Tax Price: $6,636.37\nSales Tax (8.8%): $584.00\nCustomer Total: $7,220.37\n\nWhere artistry meets eternity.');
  for (const forbidden of ['Low-End', 'High-End', 'Manufacturing', 'Materials', 'profit', 'margin', 'Designer', '60%', '40%', '1,194.55', '1,791.82']) assert.ok(!quote.includes(forbidden));
});
test('CSV has complete internal figures and separate tax columns', () => {
  const r = calculate(sample), data = csvRecord(financialCSV({ client: 'Ada', description: 'Ring' }, r));
  assert.equal(data['Total Production Cost'], '3650.00');
  assert.equal(data['Designer Desired Minimum'], '1000.00');
  assert.equal(data['Low-End Pre-Tax Price'], '6636.37');
  assert.equal(data['High-End Pre-Tax Price'], '8111.12');
  assert.equal(data['Low-End Sales Tax'], '584.00');
  assert.equal(data['High-End Sales Tax'], '713.78');
  assert.equal(data['Low-End Designer Commission'], '1194.55');
  assert.equal(data['High-End Maison Lançon Profit'], '2676.67');
  assert.equal(data['Additional Customer Cost'], '1604.53');
  assert.equal(data['Additional Designer Earnings'], '589.90');
  assert.equal(data['Additional Maison Lançon Profit'], '884.85');
  assert.equal(comparisonRows(r).length, 13);
});
test('CSV escapes quotes and blocks formulas in supplied text', () => {
  const data = csvRecord(financialCSV({ client: '=SUM(1,2)', description: 'Ring "A"' }, calculate(sample)));
  assert.equal(data.Client, "'=SUM(1,2)");
  assert.equal(data.Commission, 'Ring "A"');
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
