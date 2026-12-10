export const defaults = {
  client: '', commission: '', materials: '', manufacturing: '', other: '',
  desiredEarnings: '', maisonShare: '55', low: '45', high: '55', tax: '8.8',
  enforceMinimum: true,
};
export type Inputs = typeof defaults;
export type InputField = Exclude<keyof Inputs, 'enforceMinimum'>;
export const usd = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
export const percent = (value: number | null) => value === null ? '—' : `${value.toFixed(2)}%`;
export function hundredths(value: string): number {
  if (value.trim() === '') return 0;
  if (!/^\d+(\.\d{0,2})?$/.test(value)) throw new Error('Use a nonnegative number with up to two decimal places.');
  const [whole, fraction = ''] = value.split('.');
  const n = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(n) || n > 1e12) throw new Error('This amount is too large.');
  return n;
}
const roundRatio = (a: bigint, b: number) => Number((a * 2n + BigInt(b)) / (2n * BigInt(b)));
const ceilRatio = (a: bigint, b: number) => Number((a + BigInt(b) - 1n) / BigInt(b));
export function complementaryShare(value: string): string {
  try { const share = hundredths(value); return value.trim() && share <= 10000 ? ((10000 - share) / 100).toFixed(2) : ''; }
  catch { return ''; }
}
export function calculate(v: Inputs) {
  const materials = hundredths(v.materials), manufacturing = hundredths(v.manufacturing), other = hundredths(v.other);
  const desiredEarnings = hundredths(v.desiredEarnings);
  if (![v.low, v.high, v.tax, v.maisonShare].every(value => value.trim())) throw new Error('Enter both target gross margins, the profit share and sales tax rate.');
  const low = hundredths(v.low), high = hundredths(v.high), tax = hundredths(v.tax), maisonShare = hundredths(v.maisonShare);
  if (low >= 10000 || high >= 10000) throw new Error('Target gross margins must be below 100%.');
  if (high < low) throw new Error('High-end gross margin must be at least the low-end gross margin.');
  if (maisonShare > 10000) throw new Error('Maison Lançon’s profit share must be between 0% and 100%.');
  const brodyShare = 10000 - maisonShare;
  if (v.enforceMinimum && desiredEarnings > 0 && brodyShare === 0) throw new Error('Brody’s profit share must be greater than 0% to enforce positive desired earnings.');
  const production = materials + manufacturing + other;
  // Ceiling the required gross profit ensures rounded compensation meets the target.
  const minimumPrice = desiredEarnings === 0 ? production : brodyShare > 0
    ? production + ceilRatio(BigInt(desiredEarnings) * 10000n, brodyShare) : null;
  const option = (margin: number) => {
    const standardPrice = roundRatio(BigInt(production) * 10000n, 10000 - margin);
    const price = v.enforceMinimum ? Math.max(standardPrice, minimumPrice ?? 0) : standardPrice;
    if (!Number.isSafeInteger(price) || price > 1e12) throw new Error('Calculated price is too large. Reduce costs, desired earnings or margin.');
    const grossProfit = price - production;
    const compensation = roundRatio(BigInt(grossProfit) * BigInt(brodyShare), 10000);
    const retainedProfit = grossProfit - compensation;
    const salesTax = roundRatio(BigInt(price) * BigInt(tax), 10000);
    if (!Number.isSafeInteger(salesTax) || !Number.isSafeInteger(price + salesTax)) throw new Error('Calculated tax is too large. Reduce the tax rate.');
    return {
      targetMargin: margin / 100, standardPrice, price, grossProfit, compensation, retainedProfit,
      actualGrossMargin: price ? grossProfit / price * 100 : null,
      retainedMargin: price ? retainedProfit / price * 100 : null,
      targetDifference: compensation - desiredEarnings,
      adjusted: price > standardPrice, belowTarget: compensation < desiredEarnings,
      tax: salesTax, total: price + salesTax,
    };
  };
  const lowOption = option(low), highOption = option(high);
  return {
    materials, manufacturing, other, production, desiredEarnings, minimumPrice,
    maisonShare: maisonShare / 100, brodyShare: brodyShare / 100,
    enforceMinimum: v.enforceMinimum, low: lowOption, high: highOption,
    samePriceFromMinimum: v.enforceMinimum && lowOption.price === highOption.price && (lowOption.adjusted || highOption.adjusted),
  };
}
export type Results = ReturnType<typeof calculate>;
export type Option = Results['low'];
export function quote(v: Inputs, o: Option) {
  return `Maison Lançon\nCustom Jewelry Commission\n\nCommission: ${v.commission || '—'}\n\nPre-Tax Price: ${usd(o.price)}\nSales Tax (${Number(v.tax)}%): ${usd(o.tax)}\nTotal: ${usd(o.total)}\n\nWhere artistry meets eternity.`;
}
export function comparisonRows(r: Results): string[][] {
  const rows: [string, (o: Option) => string][] = [
    ['Materials', () => usd(r.materials)], ['Manufacturing', () => usd(r.manufacturing)],
    ['Other Direct Costs', () => usd(r.other)], ['Total Production Cost', () => usd(r.production)],
    ['Target Gross Margin', o => percent(o.targetMargin)], ['Actual Gross Margin', o => percent(o.actualGrossMargin)],
    ['Pre-Tax Price', o => usd(o.price)], ['Total Gross Profit', o => usd(o.grossProfit)],
    ['Maison Lançon Profit Share (%)', () => percent(r.maisonShare)],
    ['Maison Lançon Retained Profit ($)', o => usd(o.retainedProfit)],
    ['Maison Lançon Retained Margin (%)', o => percent(o.retainedMargin)],
    ['Brody’s Profit Share (%)', () => percent(r.brodyShare)], ['Brody’s Compensation ($)', o => usd(o.compensation)],
    ['Brody’s Desired Earnings ($)', () => usd(r.desiredEarnings)],
    ['Compensation Target Difference ($)', o => usd(o.targetDifference)],
    ['Sales Tax', o => usd(o.tax)], ['Final Client Total', o => usd(o.total)],
    ['Minimum Earnings Enforcement', () => r.enforceMinimum ? 'Enabled' : 'Disabled'],
  ];
  return rows.map(([label, value]) => [label, value(r.low), value(r.high)]);
}
export function internalSummary(v: Inputs, r: Results) {
  return `Maison Lançon — Internal Calculations\nClient: ${v.client}\nCommission: ${v.commission}\n\nMetric\tLow-End Pricing\tHigh-End Pricing\n${comparisonRows(r).map(row => row.join('\t')).join('\n')}`;
}
export function csv(v: Inputs, r: Results) {
  const money = (n: number) => (n / 100).toFixed(2);
  const entries: [string, string][] = [
    ['Client', v.client], ['Commission', v.commission], ['Materials', money(r.materials)],
    ['Manufacturing', money(r.manufacturing)], ['Other Direct Costs', money(r.other)],
    ['Total Production Cost', money(r.production)], ['Brody’s Desired Earnings', money(r.desiredEarnings)],
    ['Minimum Earnings Enforcement', r.enforceMinimum ? 'Enabled' : 'Disabled'],
    ['Maison Lançon Profit Share', percent(r.maisonShare)], ['Brody’s Profit Share', percent(r.brodyShare)],
  ];
  for (const [tier, o] of [['Low-End', r.low], ['High-End', r.high]] as const) {
    entries.push(
      [`${tier} Target Gross Margin`, percent(o.targetMargin)], [`${tier} Actual Gross Margin`, percent(o.actualGrossMargin)],
      [`${tier} Gross Profit`, money(o.grossProfit)], [`${tier} Maison Lançon Retained Profit`, money(o.retainedProfit)],
      [`${tier} Maison Lançon Retained Margin`, percent(o.retainedMargin)], [`${tier} Brody’s Compensation`, money(o.compensation)],
      [`${tier} Compensation Target Difference`, money(o.targetDifference)], [`${tier} Standard Pre-Tax Price`, money(o.standardPrice)],
      [`${tier} Minimum Earnings Adjustment`, o.adjusted ? 'Yes' : 'No'],
      [`${tier} Pre-Tax Price`, money(o.price)], [`${tier} Sales Tax`, money(o.tax)], [`${tier} Client Total`, money(o.total)],
    );
  }
  // Neutralize formulas only in user-entered text; computed negatives remain numeric.
  const escape = (s: string, untrusted = false) => `"${(untrusted && /^[\s]*[=+\-@\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`;
  return entries.map(([header]) => escape(header)).join(',') + '\r\n' + entries.map(([, value], index) => escape(value, index < 2)).join(',') + '\r\n';
}
