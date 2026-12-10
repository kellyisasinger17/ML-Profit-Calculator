import { describe, it, expect } from 'vitest';
import { calculate, defaults, csv, quote, hundredths, complementaryShare, comparisonRows, internalSummary, type Inputs } from './finance';
const sample: Inputs = { ...defaults, materials: '3650.00', desiredEarnings: '1706.38' };
const standard = { ...sample, enforceMinimum: false };
function record(text: string) {
  const lines = text.trim().split('\r\n');
  const cells = (line: string) => Array.from(line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g), match => match[1].replaceAll('""', '"'));
  const headers = cells(lines[0]), values = cells(lines[1]);
  expect(headers).toHaveLength(values.length);
  return Object.fromEntries(headers.map((header, i) => [header, values[i]]));
}
describe('55/45 gross profit pricing', () => {
  it('matches the standard pricing acceptance figures without enforcement', () => {
    const r = calculate(standard);
    expect(r.production).toBe(365000);
    expect(r.low).toMatchObject({ price: 663636, grossProfit: 298636, retainedProfit: 164250, compensation: 134386, tax: 58400, total: 722036, belowTarget: true, adjusted: false, targetDifference: -36252 });
    expect(r.high).toMatchObject({ price: 811111, grossProfit: 446111, retainedProfit: 245361, compensation: 200750, tax: 71378, total: 882489, belowTarget: false, adjusted: false });
  });
  it('raises only the low-end price to satisfy the desired earnings', () => {
    const r = calculate(sample);
    expect(defaults.enforceMinimum).toBe(true);
    expect(r.minimumPrice).toBe(744196);
    expect(r.low).toMatchObject({ price: 744196, compensation: 170638, grossProfit: 379196, retainedProfit: 208558, adjusted: true, belowTarget: false, tax: 65489, total: 809685 });
    expect(r.low.actualGrossMargin).toBeGreaterThan(45);
    expect(r.high.price).toBe(811111);
    expect(r.high.adjusted).toBe(false);
    expect(r.samePriceFromMinimum).toBe(false);
  });
  it('keeps production independent of desired earnings and the compensation distribution', () => {
    const a = calculate(standard), b = calculate({ ...standard, desiredEarnings: '9999.99' });
    expect(b.production).toBe(a.production);
    expect(b.low.price).toBe(a.low.price);
    expect(b.low.grossProfit).toBe(a.low.grossProfit);
    expect(b.low.belowTarget).toBe(true);
  });
  it('allows identical tier prices when the earnings floor dominates both margins', () => {
    const r = calculate({ ...sample, desiredEarnings: '3000' });
    expect(r.low.price).toBe(r.high.price);
    expect(r.samePriceFromMinimum).toBe(true);
    expect(r.low.compensation).toBeGreaterThanOrEqual(300000);
  });
  it('handles zero costs, zero revenue and positive earnings without division by zero', () => {
    const zero = calculate(defaults);
    expect(zero.low.price).toBe(0);
    expect(zero.low.actualGrossMargin).toBeNull();
    expect(zero.low.retainedMargin).toBeNull();
    const paid = calculate({ ...defaults, desiredEarnings: '1.01' });
    expect(paid.low.compensation).toBeGreaterThanOrEqual(101);
    expect(paid.samePriceFromMinimum).toBe(true);
    const unpaid = calculate({ ...defaults, desiredEarnings: '1.01', enforceMinimum: false });
    expect(unpaid.low.price).toBe(0);
    expect(unpaid.low.belowTarget).toBe(true);
  });
  it('updates complementary shares exactly with two decimal places', () => {
    expect(complementaryShare('55')).toBe('45.00');
    expect(complementaryShare('60.01')).toBe('39.99');
    expect(complementaryShare('100')).toBe('0.00');
    expect(complementaryShare('')).toBe('');
    expect(complementaryShare('-1')).toBe('');
    expect(complementaryShare('101')).toBe('');
    const r = calculate({ ...sample, maisonShare: '60.01' });
    expect(r.maisonShare + r.brodyShare).toBe(100);
    expect(r.low.compensation).toBeGreaterThanOrEqual(170638);
    expect(r.low.retainedProfit).toBe(r.low.grossProfit - r.low.compensation);
  });
  it('requires a positive Brody share only when enforcing positive desired earnings', () => {
    expect(() => calculate({ ...sample, maisonShare: '100' })).toThrow('greater than 0%');
    const r = calculate({ ...standard, maisonShare: '100' });
    expect(r.minimumPrice).toBeNull();
    expect(r.low.compensation).toBe(0);
    expect(r.low.retainedProfit).toBe(r.low.grossProfit);
    expect(r.low.belowTarget).toBe(true);
    expect(calculate({ ...defaults, maisonShare: '100' }).low.price).toBe(0);
    expect(calculate({ ...sample, maisonShare: '0' }).low.retainedProfit).toBe(0);
  });
  it('rounds the required selling price upward at fractional-cent boundaries', () => {
    const r = calculate({ ...defaults, materials: '0.01', desiredEarnings: '0.01', maisonShare: '66.67' });
    expect(r.minimumPrice).toBe(5);
    expect(r.low.compensation).toBeGreaterThanOrEqual(1);
    const tinyShare = calculate({ ...defaults, desiredEarnings: '0.01', maisonShare: '99.99' });
    expect(tinyShare.low.price).toBe(10000);
    expect(tinyShare.low.compensation).toBe(1);
  });
  it('rounds Brody first and allocates the remaining gross profit to Maison Lançon', () => {
    const r = calculate({ ...defaults, materials: '0.01', low: '50', high: '50', maisonShare: '50' });
    expect(r.low.grossProfit).toBe(1);
    expect(r.low.compensation).toBe(1);
    expect(r.low.retainedProfit).toBe(0);
  });
  it('reconciles costs, distributions and tax across costs, margins and share changes', () => {
    for (const materials of ['0', '0.01', '3650.29', '999999.99']) {
      for (const maisonShare of ['0', '25.25', '55', '99.99']) {
        for (const enforceMinimum of [false, true]) {
          const r = calculate({ ...sample, materials, maisonShare, enforceMinimum, low: '0', high: '99.99' });
          for (const o of [r.low, r.high]) {
            expect(r.production + o.compensation + o.retainedProfit).toBe(o.price);
            expect(o.compensation + o.retainedProfit).toBe(o.grossProfit);
            expect(o.price + o.tax).toBe(o.total);
            if (enforceMinimum) expect(o.compensation).toBeGreaterThanOrEqual(r.desiredEarnings);
            if (o.price) {
              expect(o.actualGrossMargin).toBe(o.grossProfit / o.price * 100);
              expect(o.retainedMargin).toBe(o.retainedProfit / o.price * 100);
            }
          }
        }
      }
    }
  });
  it('isolates sales tax from revenue, shares, compensation and profitability', () => {
    const a = calculate(sample), b = calculate({ ...sample, tax: '0' });
    for (const tier of ['low', 'high'] as const) {
      expect(b[tier].price).toBe(a[tier].price);
      expect(b[tier].compensation).toBe(a[tier].compensation);
      expect(b[tier].retainedProfit).toBe(a[tier].retainedProfit);
      expect(b[tier].tax).toBe(0);
    }
  });
  it('parses decimal and empty monetary inputs exactly', () => {
    expect(hundredths('0.29')).toBe(29);
    expect(hundredths('12.1')).toBe(1210);
    expect(hundredths('')).toBe(0);
    expect(calculate({ ...defaults, materials: '0.01', manufacturing: '0.02', other: '0.03' }).production).toBe(6);
  });
  it.each([{ low: '100' }, { low: '-1' }, { high: '44' }, { tax: '-1' }, { materials: '-1' }, { desiredEarnings: '1.111' }, { maisonShare: '100.01' }, { maisonShare: '-1' }, { maisonShare: '' }, { low: '' }, { tax: 'NaN' }, { materials: '10000000001' }])('rejects invalid inputs %j', change => {
    expect(() => calculate({ ...sample, ...change })).toThrow();
  });
  it('keeps client quotes limited to description, pricing and tax', () => {
    const text = quote({ ...sample, client: 'Private client', commission: 'Emerald ring' }, calculate(sample).low);
    expect(text).toContain('Commission: Emerald ring');
    expect(text).toContain('$8,096.85');
    for (const forbidden of ['Private client', 'Low-End', 'High-End', 'Brody', 'margin', 'profit', 'Materials', 'Manufacturing', '1,706.38', '3,650.00', '55%', '45%', 'Enforcement']) expect(text).not.toContain(forbidden);
  });
  it('exports all financial measures, enforcement and separate tax columns', () => {
    const r = calculate(standard), data = record(csv(standard, r));
    expect(data['Total Production Cost']).toBe('3650.00');
    expect(data['Brody’s Desired Earnings']).toBe('1706.38');
    expect(data['Minimum Earnings Enforcement']).toBe('Disabled');
    expect(data['Maison Lançon Profit Share']).toBe('55.00%');
    expect(data['Brody’s Profit Share']).toBe('45.00%');
    expect(data['Low-End Gross Profit']).toBe('2986.36');
    expect(data['Low-End Brody’s Compensation']).toBe('1343.86');
    expect(data['Low-End Maison Lançon Retained Profit']).toBe('1642.50');
    expect(data['Low-End Sales Tax']).toBe('584.00');
    expect(data['High-End Sales Tax']).toBe('713.78');
    expect(data['High-End Client Total']).toBe('8824.89');
    expect(data['Low-End Actual Gross Margin']).toBe('45.00%');
    expect(data['Low-End Maison Lançon Retained Margin']).toBe('24.75%');
    expect(data['Low-End Compensation Target Difference']).toBe('-362.52');
    expect(record(csv(sample, calculate(sample)))['Minimum Earnings Enforcement']).toBe('Enabled');
  });
  it('preserves CSV quoting and neutralizes formula injection in user text', () => {
    const v = { ...sample, client: '=SUM(1,2)', commission: 'Ring "A"' };
    const data = record(csv(v, calculate(v)));
    expect(data.Client).toBe("'=SUM(1,2)");
    expect(data.Commission).toBe('Ring "A"');
  });
  it('shares the full comparison data with the copied internal summary', () => {
    const r = calculate(sample), text = internalSummary(sample, r), rows = comparisonRows(r);
    expect(rows).toHaveLength(18);
    for (const row of rows) expect(text).toContain(row.join('\t'));
    expect(text).toContain('Minimum Earnings Enforcement\tEnabled\tEnabled');
    expect(text).toContain('Brody’s Compensation ($)\t$1,706.38\t$2,007.50');
  });
});
