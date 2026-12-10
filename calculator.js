/* Maison Lançon Pricing Studio. All financial calculations run locally. */
(function () {
  'use strict';
  const STANDARDS = Object.freeze({ lowMargin: 45, highMargin: 55, designerShare: 40, maisonShare: 60, taxBasisPoints: 880 });
  const MAX_CENTS = 1000000000000n;
  const MONEY_FIELDS = ['manufacturing', 'materials', 'other', 'desired'];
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
  function calculate(input) {
    const parsed = Object.fromEntries(MONEY_FIELDS.map(key => [key, parseCents(input[key])]));
    const production = parsed.manufacturing + parsed.materials + parsed.other;
    const cost = BigInt(production);
    const minimum = cost + ceil(BigInt(parsed.desired) * 100n, 40n);
    function option(targetMargin) {
      // Always round up: even the last cent must preserve the target gross margin.
      const standard = ceil(cost * 100n, BigInt(100 - targetMargin));
      const price = standard > minimum ? standard : minimum;
      const gross = price - cost;
      const designer = round(gross * 40n, 100n);
      const retained = gross - designer;
      const tax = round(price * BigInt(STANDARDS.taxBasisPoints), 10000n);
      const total = price + tax;
      if (total > MAX_CENTS) throw new Error('The calculated customer total is too large. Reduce costs or desired designer earnings.');
      return {
        targetMargin, standardPrice: Number(standard), price: Number(price), grossProfit: Number(gross),
        designer: Number(designer), retained: Number(retained), tax: Number(tax), total: Number(total),
        actualMargin: price ? Number(gross) / Number(price) * 100 : null,
        retainedMargin: price ? Number(retained) / Number(price) * 100 : null,
        adjusted: price > standard,
      };
    }
    const low = option(STANDARDS.lowMargin), high = option(STANDARDS.highMargin);
    return { ...parsed, production, minimumPrice: Number(minimum), low, high,
      samePriceFromMinimum: low.price === high.price && (low.adjusted || high.adjusted) };
  }
  function comparisonRows(result) {
    const r = result;
    const definitions = [
      ['Manufacturing Cost', () => usd(r.manufacturing)], ['Materials Cost', () => usd(r.materials)],
      ['Other Direct Costs', () => usd(r.other)], ['Total Production Cost', () => usd(r.production)],
      ['Target Gross Margin', o => o.targetMargin + '%'], ['Actual Gross Margin', o => pct(o.actualMargin)],
      ['Pre-Tax Price', o => usd(o.price)], ['Total Gross Profit', o => usd(o.grossProfit)],
      ['Designer Commission (40%)', o => usd(o.designer)], ['Maison Lançon Profit (60%)', o => usd(o.retained)],
      ['Maison Lançon Retained Margin', o => pct(o.retainedMargin)],
      ['Sales Tax (8.8%)', o => usd(o.tax)], ['Customer Pays', o => usd(o.total)],
    ];
    return definitions.map(([label, get]) => [label, get(r.low), get(r.high)]);
  }
  function clientQuote(details, option) {
    return `Maison Lançon\nCustom Jewelry Commission\n\nClient: ${details.client || '—'}\nCommission: ${details.description || '—'}\n\nPre-Tax Price: ${usd(option.price)}\nSales Tax (8.8%): ${usd(option.tax)}\nCustomer Total: ${usd(option.total)}\n\nWhere artistry meets eternity.`;
  }
  function financialCSV(details, r) {
    const dollars = cents => (cents / 100).toFixed(2);
    const entries = [
      ['Client', details.client || ''], ['Commission', details.description || ''],
      ['Manufacturing Cost', dollars(r.manufacturing)], ['Materials Cost', dollars(r.materials)],
      ['Other Direct Costs', dollars(r.other)], ['Total Production Cost', dollars(r.production)],
      ['Designer Desired Minimum', dollars(r.desired)], ['Minimum Required Pre-Tax Price', dollars(r.minimumPrice)],
      ['Designer Profit Share', '40%'], ['Maison Lançon Profit Share', '60%'], ['Sales Tax Rate', '8.8%'],
    ];
    for (const [label, o] of [['Low-End', r.low], ['High-End', r.high]]) {
      entries.push(
        [label + ' Target Gross Margin', o.targetMargin + '%'], [label + ' Actual Gross Margin', pct(o.actualMargin)],
        [label + ' Standard Pre-Tax Price', dollars(o.standardPrice)], [label + ' Pre-Tax Price', dollars(o.price)],
        [label + ' Total Gross Profit', dollars(o.grossProfit)], [label + ' Designer Commission', dollars(o.designer)],
        [label + ' Maison Lançon Profit', dollars(o.retained)], [label + ' Maison Lançon Retained Margin', pct(o.retainedMargin)],
        [label + ' Sales Tax', dollars(o.tax)], [label + ' Customer Pays', dollars(o.total)],
        [label + ' Minimum Compensation Adjustment', o.adjusted ? 'Yes' : 'No'],
      );
    }
    entries.push(['Additional Customer Cost', dollars(r.high.total - r.low.total)],
      ['Additional Designer Earnings', dollars(r.high.designer - r.low.designer)],
      ['Additional Maison Lançon Profit', dollars(r.high.retained - r.low.retained)]);
    const escape = (text, untrusted = false) => {
      const safe = untrusted && /^[\s]*[=+\-@\t\r]/.test(text) ? "'" + text : text;
      return '"' + safe.replaceAll('"', '""') + '"';
    };
    return entries.map(([label]) => escape(label)).join(',') + '\r\n'
      + entries.map(([, value], index) => escape(value, index < 2)).join(',') + '\r\n';
  }
  // CommonJS export is only for dependency-free Node tests, not a browser dependency.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { STANDARDS, parseCents, calculate, usd, pct, comparisonRows, clientQuote, financialCSV };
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
    return `<article class="pricing-card ${label === 'High-End' ? 'high' : 'low'}">
      <h3>${label} Pricing</h3>
      <p class="card-subtitle">${label === 'Low-End' ? 45 : 55}% Target Gross Margin</p>
      <span class="customer-label">CUSTOMER PAYS</span><strong class="customer-price${o && usd(o.total).length > 14 ? ' long-price' : ''}" data-money>${money('total')}</strong>
      <div class="pre-tax-line"><span>Pre-Tax Price</span><strong data-money>${money('price')}</strong></div>
      <dl>${line('Sales Tax (8.8%)', money('tax'))}${line('Total Production Cost', usd(r ? r.production : null))}
      ${line('Total Gross Profit', money('grossProfit'), 'gross-profit')}${line('Designer Commission (40%)', money('designer'), 'designer-line')}
      ${line('Maison Lançon Profit (60%)', money('retained'), 'retained-line')}
      ${line('Actual Gross Profit Margin', pct(o ? o.actualMargin : null), 'margin-line')}
      ${line('Maison Lançon Retained Margin', pct(o ? o.retainedMargin : null))}</dl>
      ${o && o.adjusted ? `<p class="adjustment-note">Adjusted from ${usd(o.standardPrice)} to meet the designer’s minimum earnings of ${usd(r.desired)}, while preserving the 60/40 profit split.</p>` : ''}</article>`;
  }
  function allocation(label, option, r) {
    const items = [['Production costs', r.production, 'production'], ['Designer commission', option.designer, 'designer'], ['Maison Lançon profit', option.retained, 'retained']];
    const percentage = cents => option.price ? pct(cents / option.price * 100) : '—';
    return `<div class="allocation"><div class="allocation-title"><strong>${label} Pricing</strong><span>${usd(option.price)} pre-tax revenue</span></div>
      <div class="allocation-bar" role="img" aria-label="${label} revenue allocation: ${items.map(([name, cents]) => name + ' ' + usd(cents) + ', ' + percentage(cents)).join('; ')}">${items.map(([, cents, type]) => `<span class="${type}" style="width:${option.price ? cents / option.price * 100 : 0}%"></span>`).join('')}</div>
      <div class="allocation-legend">${items.map(([name, cents, type]) => `<div><span><i class="${type}"></i>${name}</span><strong>${usd(cents)}<small>${percentage(cents)}</small></strong></div>`).join('')}</div></div>`;
  }
  function render(r) {
    byId('production-total').textContent = usd(r ? r.production : null);
    byId('pricing-cards').innerHTML = card('Low-End', r && r.low, r) + card('High-End', r && r.high, r);
    byId('pricing-cards').classList.toggle('invalid-output', !r);
    byId('same-price-note').hidden = !r || !r.samePriceFromMinimum;
    const rows = r ? comparisonRows(r) : comparisonRows(calculate({})).map(([label]) => [label, '—', '—']);
    byId('comparison-body').innerHTML = rows.map(([label, low, high]) => {
      const cls = ['Total Production Cost', 'Pre-Tax Price', 'Customer Pays'].includes(label) ? 'emphasis' : label === 'Maison Lançon Profit (60%)' ? 'profit-row' : label === 'Designer Commission (40%)' ? 'designer-row' : '';
      return `<tr role="row" class="${cls}"><th scope="row" role="rowheader">${label}</th><td role="cell" data-tier="Low-End">${low}</td><td role="cell" data-tier="High-End">${high}</td></tr>`;
    }).join('');
    const differences = [['Additional customer cost', r ? r.high.total - r.low.total : null], ['Additional designer earnings', r ? r.high.designer - r.low.designer : null], ['Additional Maison Lançon profit', r ? r.high.retained - r.low.retained : null]];
    byId('price-differences').innerHTML = differences.map(([label, cents]) => `<div><span>${label}</span><strong>${usd(cents)}</strong></div>`).join('');
    byId('revenue-allocations').innerHTML = r ? allocation('Low-End', r.low, r) + allocation('High-End', r.high, r) : '<p class="help">Correct the highlighted amounts to see revenue allocations.</p>';
    document.querySelectorAll('[data-requires-valid]').forEach(button => { button.disabled = !r; });
    const d = details();
    printDetails.textContent = `INTERNAL FINANCIAL BREAKDOWN\nClient: ${d.client || '—'}\nCommission: ${d.description || '—'}\nDesigner desired minimum: ${r ? usd(r.desired) : '—'}`;
  }
  function update() {
    const input = {};
    let invalid = false;
    for (const key of MONEY_FIELDS) {
      const field = byId(key), error = byId(key + '-error');
      input[key] = field.value;
      try { parseCents(field.value); field.removeAttribute('aria-invalid'); error.hidden = true; error.textContent = ''; }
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
  byId('copy-low').addEventListener('click', () => { void copyQuote('low'); });
  byId('copy-high').addEventListener('click', () => { void copyQuote('high'); });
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
    const populated = details().client || details().description || MONEY_FIELDS.some(key => {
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
