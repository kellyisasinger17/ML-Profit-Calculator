/* Dependency-free DOM/event harness. Real desktop/mobile rendering still needs a browser. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8');
function studio() {
  const ids = new Map();
  const moneyFields = ['manufacturing', 'materials', 'other', 'desired'];
  let active;
  class Element {
    constructor(id = '') { this.id = id; this.value = ''; this.hidden = false; this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.style = {}; this.attributes = {}; this.listeners = {}; this.classList = { toggle() {} }; }
    addEventListener(name, fn) { this.listeners[name] = fn; }
    setAttribute(name, value) { this.attributes[name] = value; }
    removeAttribute(name) { delete this.attributes[name]; }
    after() {} append() {} remove() {} select() {}
    focus() { active = this; }
    click() { if (this.download) downloads.push({ name: this.download, href: this.href }); }
  }
  for (const match of html.matchAll(/\bid="([^"]+)"/g)) ids.set(match[1], new Element(match[1]));
  const get = id => { assert.ok(ids.has(id), 'Missing HTML element ' + id); return ids.get(id); };
  const form = get('commission-form');
  form.reset = () => { for (const key of moneyFields) get(key).value = '0.00'; get('client').value = ''; get('description').value = ''; };
  const buttons = ['copy-low', 'copy-high', 'export-csv', 'print'].map(get);
  const downloads = [], copied = [], blobs = [], windowListeners = {}, confirmations = [];
  let printCount = 0, acceptReset = true;
  const document = { getElementById: get, createElement: () => new Element(), body: new Element(), querySelector: () => new Element(), querySelectorAll: () => buttons, get activeElement() { return active; } };
  const window = { isSecureContext: true, addEventListener: (event, fn) => { windowListeners[event] = fn; }, print: () => { printCount++; }, confirm: text => { confirmations.push(text); return acceptReset; } };
  const sandbox = { document, window, navigator: { clipboard: { writeText: async text => { copied.push(text); } } }, Intl, Blob, URL: { createObjectURL: blob => { blobs.push(blob); return 'blob:test'; }, revokeObjectURL() {} }, setTimeout: () => 1, clearTimeout() {} };
  vm.runInNewContext(fs.readFileSync('calculator.js', 'utf8'), sandbox);
  const sample = () => { get('manufacturing').value = '1000'; get('materials').value = '2650'; get('desired').value = '1000'; get('client').value = 'Ada'; get('description').value = 'Emerald ring'; form.listeners.input(); };
  const click = async id => { get(id).listeners.click(); await new Promise(resolve => setImmediate(resolve)); };
  return { get, form, windowListeners, buttons, sample, click, copied, downloads, blobs, confirmations, setReset: yes => { acceptReset = yes; }, prints: () => printCount };
}
test('static HTML loads all local script, stylesheet and font references', () => {
  for (const match of html.matchAll(/(?:src|href)="([^"#]+)"/g)) { if (match[1] !== './' && !match[1].startsWith('https://')) assert.ok(fs.existsSync(match[1]), match[1]); }
  const css = fs.readFileSync('styles.css', 'utf8');
  for (const match of css.matchAll(/url\('([^']+)'\)/g)) assert.ok(fs.existsSync(match[1]), match[1]);
  assert.match(css, /@media screen and \(max-width: 760px\)/);
  assert.match(css, /\.pricing-grid\s*\{\s*grid-template-columns:\s*1fr/);
});
test('page initializes and recalculates both cards, comparison and allocations on input', () => {
  const app = studio();
  assert.match(app.get('pricing-cards').innerHTML, /\$0\.00/);
  app.sample();
  assert.equal(app.get('production-total').textContent, '$3,650.00');
  assert.match(app.get('pricing-cards').innerHTML, /\$7,220\.37/);
  assert.match(app.get('pricing-cards').innerHTML, /\$8,824\.90/);
  assert.match(app.get('comparison-body').innerHTML, /\$1,194\.55/);
  assert.match(app.get('comparison-body').innerHTML, /data-tier="Low-End"/);
  assert.match(app.get('comparison-body').innerHTML, /data-tier="High-End"/);
  assert.match(app.get('revenue-allocations').innerHTML, /40\.00%|18\.00%/);
  app.get('desired').value = '3000'; app.form.listeners.input();
  assert.equal(app.get('same-price-note').hidden, false);
  assert.match(app.get('pricing-cards').innerHTML, /Adjusted from/);
  app.get('manufacturing').value = '1000000000'; app.form.listeners.input();
  assert.match(app.get('pricing-cards').innerHTML, /customer-price long-price/);
});
test('invalid input clears financial outputs and disables all quote/export/print actions', () => {
  const app = studio(); app.sample();
  app.get('materials').value = '-5'; app.form.listeners.input();
  assert.equal(app.get('materials').attributes['aria-invalid'], 'true');
  assert.equal(app.get('calculation-error').hidden, false);
  assert.ok(app.buttons.every(button => button.disabled));
  assert.ok(!app.get('pricing-cards').innerHTML.includes('$7,220.37'));
  app.get('materials').value = ''; app.form.listeners.input();
  assert.equal(app.get('calculation-error').hidden, true);
  assert.ok(app.buttons.every(button => !button.disabled));
});
test('both quote buttons copy client-safe text; CSV and print buttons run their local actions', async () => {
  const app = studio(); app.sample();
  await app.click('copy-low'); await app.click('copy-high');
  assert.equal(app.copied.length, 2);
  assert.match(app.copied[0], /Customer Total: \$7,220\.37/);
  assert.match(app.copied[1], /Customer Total: \$8,824\.90/);
  assert.ok(app.copied.every(text => !/profit|Designer|Low-End|High-End/.test(text)));
  assert.equal(app.get('feedback').hidden, false);
  await app.click('export-csv');
  assert.equal(app.downloads[0].name, 'maison-lancon-financial-breakdown.csv');
  assert.match(await app.blobs[0].text(), /Low-End Sales Tax/);
  await app.click('print'); assert.equal(app.prints(), 1);
});
test('reset requires confirmation and honors cancellation before restoring blanks and zero values', async () => {
  const app = studio(); app.sample();
  app.setReset(false); await app.click('reset');
  assert.equal(app.get('client').value, 'Ada');
  app.setReset(true); await app.click('reset');
  assert.equal(app.confirmations.length, 2);
  assert.equal(app.get('client').value, '');
  assert.equal(app.get('manufacturing').value, '0.00');
  assert.equal(app.get('production-total').textContent, '$0.00');
});
test('page re-entry clears restored form data and blur formats USD to two decimals', () => {
  const app = studio(); app.sample();
  app.get('materials').value = '1234.5'; app.get('materials').listeners.blur();
  assert.equal(app.get('materials').value, '1,234.50');
  app.windowListeners.pageshow();
  assert.equal(app.get('client').value, '');
  assert.equal(app.get('materials').value, '0.00');
});
