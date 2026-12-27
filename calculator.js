/* Maison Lançon Pricing Studio. All financial calculations run locally. */
(function () {
  'use strict';
  const STANDARDS = Object.freeze({ standardMargin: 35, preferredMargin: 45, taxRate: 8.875 });
  const MAX_CENTS = 1000000000000n;
  const MONEY_FIELDS = ['manufacturing', 'materials', 'other', 'designer'];
  const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const usd = cents => cents === null || cents === undefined ? '—' : currency.format(cents / 100);
  const pct = value => value === null || value === undefined ? '—' : value.toFixed(2) + '%';
  const round = (numerator, denominator) => (numerator * 2n + denominator) / (denominator * 2n);
  const ceil = (numerator, denominator) => (numerator + denominator - 1n) / denominator;
  function parseCents(value) {
    let text = String(value ?? '').trim().replace(/^\$\s*/, '');
    if (!text) return 0;
    if (/^\.\d/.test(text)) text = '0' + text;
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?$/.test(text)) {
      throw new Error('Enter a nonnegative USD amount with up to two decimal places.');
    }
    const [whole, fraction = ''] = text.replaceAll(',', '').split('.');
    const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
    if (cents > MAX_CENTS) throw new Error('This amount is too large. Enter $10,000,000,000.00 or less.');
    return Number(cents);
  }
  const PERCENT_FIELDS = {
    standardMargin: { fallback: 35, min: 25, max: 75 },
    preferredMargin: { fallback: 45, min: 25, max: 75 },
    taxRate: { fallback: 8.875, min: 0, max: 100 },
  };
  // Percentages use thousandths of a percent, including the 8.875% tax default.
  function parsePercent(value, fallback, min, max) {
    const text = String(value ?? fallback).trim();
    if (!/^\d+(?:\.\d{1,3})?$/.test(text)) throw new Error(`Enter a percentage from ${min}% to ${max}% with up to three decimal places.`);
    const [whole, fraction = ''] = text.split('.');
    const units = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'));
    if (units < BigInt(min * 1000) || units > BigInt(max * 1000)) throw new Error(`Enter a percentage from ${min}% to ${max}%.`);
    return Number(units);
  }
  function calculate(input) {
    const parsed = Object.fromEntries(MONEY_FIELDS.map(key => [key, parseCents(input[key])]));
    const percentages = Object.fromEntries(Object.entries(PERCENT_FIELDS).map(([key, rule]) =>
      [key, parsePercent(input[key], rule.fallback, rule.min, rule.max)]));
    if (percentages.preferredMargin < percentages.standardMargin) throw new Error('Preferred Business Margin must be at least Standard Business Margin.');
    const production = parsed.manufacturing + parsed.materials + parsed.other;
    const basis = production + parsed.designer;
    function option(marginUnits) {
      const price = ceil(BigInt(basis) * 100000n, BigInt(100000 - marginUnits));
      const contribution = price - BigInt(basis);
      const tax = round(price * BigInt(percentages.taxRate), 100000n);
      const total = price + tax;
      if (total > MAX_CENTS) throw new Error('The calculated customer total is too large. Reduce costs, compensation or pricing percentages.');
      return {
        targetMargin: marginUnits / 1000, price: Number(price), designer: parsed.designer,
        contribution: Number(contribution), taxRate: percentages.taxRate / 1000, tax: Number(tax), total: Number(total),
        contributionMargin: price ? Number(contribution) / Number(price) * 100 : null,
        beforeDesignerMargin: price ? (Number(price) - production) / Number(price) * 100 : null,
        markup: basis ? Number(contribution) / basis * 100 : null,
      };
    }
    return { ...parsed, production, basis, taxRate: percentages.taxRate / 1000,
      standard: option(percentages.standardMargin), preferred: option(percentages.preferredMargin) };
  }
  function allocationPercentages(amounts) {
    const total = amounts.reduce((sum, value) => sum + BigInt(value), 0n);
    if (!total) return amounts.map(() => null);
    const shares = amounts.map((amount, index) => ({ index,
      units: Number(BigInt(amount) * 10000n / total), remainder: BigInt(amount) * 10000n % total }));
    const remaining = 10000 - shares.reduce((sum, share) => sum + share.units, 0);
    const ranked = [...shares].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1);
    for (let i = 0; i < remaining; i++) ranked[i].units++;
    return shares.map(share => share.units / 100);
  }
  function comparisonRows(r) {
    const definitions = [
      ['Production Costs', () => usd(r.production)], ['Designer Compensation', o => usd(o.designer)],
      ['Total Cost Basis', () => usd(r.basis)], ['Target Business Contribution Margin', o => o.targetMargin + '%'],
      ['Actual Business Contribution Margin', o => pct(o.contributionMargin)],
      ['Maison Lançon Business Contribution', o => usd(o.contribution)],
      ['Pre-Tax Selling Price', o => usd(o.price)], ['Sales Tax (' + r.taxRate + '%)', o => usd(o.tax)],
      ['Customer Total', o => usd(o.total)],
      ['Margin Before Designer Compensation', o => pct(o.beforeDesignerMargin)],
      ['Total Markup on Cost Basis', o => pct(o.markup)],
    ];
    return [...definitions.map(([label, get]) => [label, get(r.standard), get(r.preferred)]),
      ['Additional Maison Lançon Business Contribution', '—', usd(r.preferred.contribution - r.standard.contribution)]];
  }
  function clientQuote(details, option) {
    return `Maison Lançon\nCustom Jewelry Commission\n\nClient: ${details.client || '—'}\nCommission: ${details.description || '—'}\n\nPre-Tax Price: ${usd(option.price)}\nSales Tax (${option.taxRate}%): ${usd(option.tax)}\nTotal Amount Due: ${usd(option.total)}\n\nWhere artistry meets eternity.`;
  }
  function financialCSV(details, r) {
    const dollars = cents => (cents / 100).toFixed(2);
    const entries = [
      ['Client', details.client || ''], ['Commission', details.description || ''],
      ['Manufacturing Cost', dollars(r.manufacturing)], ['Materials Cost', dollars(r.materials)],
      ['Other Direct Costs', dollars(r.other)], ['Total Production Cost', dollars(r.production)],
      ['Designer Compensation', dollars(r.designer)], ['Total Cost Basis', dollars(r.basis)], ['Sales Tax Rate', r.taxRate + '%'],
    ];
    for (const [label, o] of [['Standard', r.standard], ['Preferred', r.preferred]]) {
      entries.push(
        [label + ' Target Business Contribution Margin', o.targetMargin + '%'],
        [label + ' Pre-Tax Selling Price', dollars(o.price)],
        [label + ' Designer Compensation', dollars(o.designer)],
        [label + ' Maison Lançon Business Contribution', dollars(o.contribution)],
        [label + ' Actual Business Contribution Margin', pct(o.contributionMargin)],
        [label + ' Margin Before Designer Compensation', pct(o.beforeDesignerMargin)],
        [label + ' Total Markup on Cost Basis', pct(o.markup)],
        [label + ' Sales Tax', dollars(o.tax)], [label + ' Customer Pays', dollars(o.total)],
      );
    }
    entries.push(['Additional Customer Cost', dollars(r.preferred.total - r.standard.total)],
      ['Additional Designer Compensation', dollars(r.preferred.designer - r.standard.designer)],
      ['Additional Maison Lançon Business Contribution', dollars(r.preferred.contribution - r.standard.contribution)]);
    const escape = (text, untrusted = false) => {
      const safe = untrusted && /^[\s]*[=+\-@\t\r]/.test(text) ? "'" + text : text;
      return '"' + safe.replaceAll('"', '""') + '"';
    };
    return entries.map(([label]) => escape(label)).join(',') + '\r\n'
      + entries.map(([, value], index) => escape(value, index < 2)).join(',') + '\r\n';
  }
  // CommonJS export is only for dependency-free Node tests, not a browser dependency.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { STANDARDS, parseCents, parsePercent, calculate, allocationPercentages, usd, pct, comparisonRows, clientQuote, financialCSV };
  }
  if (typeof document === 'undefined') return;

  const byId = id => document.getElementById(id);
  const form = byId('commission-form');
  const details = () => ({ client: byId('client').value.trim(), description: byId('description').value.trim() });
  const printDetails = document.createElement('p');
  printDetails.className = 'print-commission';
  document.querySelector('.intro').after(printDetails);
  let current = null;
  let feedbackTimer;
  function notify(text) {
    clearTimeout(feedbackTimer);
    byId('feedback-text').textContent = text;
    byId('feedback').hidden = false;
    feedbackTimer = setTimeout(() => { byId('feedback').hidden = true; }, 6500);
  }
  function card(label, o, r) {
    const money = key => usd(o ? o[key] : null);
    const line = (name, value, className = '') => `<div class="${className}"><dt>${name}</dt><dd>${value}</dd></div>`;
    return `<article class="pricing-card ${label === 'Preferred' ? 'high' : 'low'}">
      <h3>${label} Pricing — ${o ? o.targetMargin : '—'}%</h3>
      <p class="card-subtitle">${label === 'Preferred' ? '45% default · Higher-value, complex or exclusive commissions.' : '35% default · Standard bespoke commissions.'}</p>
      <span class="customer-label">CUSTOMER PAYS</span><strong class="customer-price${o && usd(o.total).length > 14 ? ' long-price' : ''}" data-money>${money('total')}</strong>
      <div class="pre-tax-line"><span>Pre-Tax Selling Price</span><strong data-money>${money('price')}</strong></div>
      <dl>${line('Sales Tax (' + (r ? r.taxRate : '—') + '%)', money('tax'))}${line('Total Production Cost', usd(r ? r.production : null))}
      ${line('Designer Compensation', money('designer'), 'designer-line')}
      ${line('Total Cost Basis', usd(r ? r.basis : null))}
      ${line('Target Business Contribution Margin', o ? o.targetMargin + '%' : '—')}
      ${line('Maison Lançon Business Contribution', money('contribution'), 'contribution-line')}
      ${line('Actual Business Contribution Margin', pct(o ? o.contributionMargin : null), 'margin-line')}
      ${line('Margin Before Designer Compensation', pct(o ? o.beforeDesignerMargin : null))}
      ${line('Total Markup on Cost Basis', pct(o ? o.markup : null))}</dl></article>`;
  }
  function allocation(label, option, r) {
    const items = [['Production Cost Recovery', r.production, 'production'], ['Designer Compensation', option.designer, 'designer'], ['Maison Lançon Business Contribution', option.contribution, 'contribution']];
    const percentages = allocationPercentages(items.map(([, cents]) => cents));
    return `<div class="allocation"><div class="allocation-title"><strong>${label} Pricing</strong><span>${usd(option.price)} pre-tax revenue</span></div>
      <div class="allocation-bar" role="img" aria-label="${label} revenue allocation: ${items.map(([name, cents], index) => name + ' ' + usd(cents) + ', ' + pct(percentages[index])).join('; ')}">${items.map(([, cents, type]) => `<span class="${type}" style="width:${option.price ? cents / option.price * 100 : 0}%"></span>`).join('')}</div>
      <div class="allocation-legend">${items.map(([name, cents, type], index) => `<div><span><i class="${type}"></i>${name}</span><strong>${usd(cents)}<small>${pct(percentages[index])}</small></strong></div>`).join('')}</div></div>`;
  }
  function render(r) {
    byId('production-total').textContent = usd(r ? r.production : null);
    byId('pricing-cards').innerHTML = card('Standard', r && r.standard, r) + card('Preferred', r && r.preferred, r);
    byId('pricing-cards').classList.toggle('invalid-output', !r);
    const rows = r ? comparisonRows(r) : comparisonRows(calculate({})).map(([label]) => [label, '—', '—']);
    byId('comparison-body').innerHTML = rows.map(([label, low, high]) => {
      const cls = ['Production Costs', 'Pre-Tax Selling Price', 'Customer Total'].includes(label) ? 'emphasis' : label === 'Maison Lançon Business Contribution' ? 'profit-row' : label === 'Designer Compensation' ? 'designer-row' : '';
      return `<tr role="row" class="${cls}"><th scope="row" role="rowheader">${label}</th><td role="cell" data-tier="Standard">${low}</td><td role="cell" data-tier="Preferred">${high}</td></tr>`;
    }).join('');
    const differences = [['Additional customer cost', r ? r.preferred.total - r.standard.total : null], ['Additional designer compensation', r ? r.preferred.designer - r.standard.designer : null]];
    byId('price-differences').innerHTML = differences.map(([label, cents]) => `<div><span>${label}</span><strong>${usd(cents)}</strong></div>`).join('');
    byId('revenue-allocations').innerHTML = r ? allocation('Standard', r.standard, r) + allocation('Preferred', r.preferred, r) : '<p class="help">Correct the highlighted amounts to see revenue allocations.</p>';
    document.querySelectorAll('[data-requires-valid]').forEach(button => { button.disabled = !r; });
    const d = details();
    printDetails.textContent = `INTERNAL FINANCIAL BREAKDOWN\nClient: ${d.client || '—'}\nCommission: ${d.description || '—'}\nDesigner compensation: ${r ? usd(r.designer) : '—'}`;
  }
  function update() {
    const input = {};
    let invalid = false;
    for (const key of [...MONEY_FIELDS, ...Object.keys(PERCENT_FIELDS)]) {
      const field = byId(key), error = byId(key + '-error');
      input[key] = field.value;
      try { if (MONEY_FIELDS.includes(key)) parseCents(field.value); else { const rule = PERCENT_FIELDS[key]; parsePercent(field.value, rule.fallback, rule.min, rule.max); } field.removeAttribute('aria-invalid'); error.hidden = true; error.textContent = ''; }
      catch (e) { invalid = true; field.setAttribute('aria-invalid', 'true'); error.textContent = e.message; error.hidden = false; }
    }
    const error = byId('calculation-error');
    if (invalid) { current = null; error.textContent = 'Correct the highlighted amounts. Quotes, exports and printing are unavailable until all amounts are valid.'; error.hidden = false; }
    else {
      try { current = calculate(input); error.hidden = true; error.textContent = ''; }
      catch (e) { current = null; error.textContent = e.message; error.hidden = false; }
    }
    render(current);
  }
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('input', update);
  for (const key of MONEY_FIELDS) {
    byId(key).addEventListener('blur', () => {
      try { byId(key).value = currency.format(parseCents(byId(key).value) / 100).slice(1); update(); }
      catch { /* Keep the invalid input visible for correction. */ }
    });
  }
  async function copyQuote(tier) {
    if (!current) return;
    const text = clientQuote(details(), current[tier]);
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
      else {
        const field = document.createElement('textarea');
        field.value = text; field.style.position = 'fixed'; field.style.left = '-9999px';
        document.body.append(field);
        const previous = document.activeElement;
        let copied = false;
        try { field.select(); copied = document.execCommand('copy'); }
        finally { field.remove(); if (previous && previous.focus) previous.focus(); }
        if (!copied) throw new Error('Clipboard unavailable');
      }
      notify('Client quote copied. Internal financial details are excluded.');
    } catch { notify('Copy failed. Allow clipboard access or open the site over HTTPS, then try again.'); }
  }
  byId('copy-low').addEventListener('click', () => { void copyQuote('standard'); });
  byId('copy-high').addEventListener('click', () => { void copyQuote('preferred'); });
  byId('export-csv').addEventListener('click', () => {
    if (!current) return;
    const url = URL.createObjectURL(new Blob(['\uFEFF' + financialCSV(details(), current)], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'maison-lancon-financial-breakdown.csv';
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Internal financial breakdown exported as CSV.');
  });
  byId('print').addEventListener('click', () => { if (current) window.print(); });
  byId('reset').addEventListener('click', () => {
    const populated = details().client || details().description || Object.entries(PERCENT_FIELDS).some(([key, rule]) => byId(key).value !== String(rule.fallback)) || MONEY_FIELDS.some(key => {
      try { return parseCents(byId(key).value) !== 0; } catch { return byId(key).value.trim() !== ''; }
    });
    if (populated && !window.confirm('Clear all commission details and reset the calculator?')) return;
    form.reset(); update(); notify('Calculator reset.'); byId('client').focus();
  });
  byId('dismiss-feedback').addEventListener('click', () => { byId('feedback').hidden = true; clearTimeout(feedbackTimer); });
  // Browsers can restore form values during refresh/history traversal; always start blank.
  function clearOnEntry() { form.reset(); update(); }
  window.addEventListener('pageshow', clearOnEntry);
  clearOnEntry();
})();
