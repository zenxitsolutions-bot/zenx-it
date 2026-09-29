import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { trackMetaEvent, createMetaPageTracker } from './metaPixel.js';

test('Lead contains no form values and unavailable tracking is harmless', () => {
  const calls = [];
  trackMetaEvent('Lead', { fbq: (...args) => calls.push(args) });
  assert.deepEqual(calls, [['track', 'Lead']]);
  assert.doesNotThrow(() => trackMetaEvent('Lead', {}));
  assert.doesNotThrow(() => trackMetaEvent('Lead', { fbq() { throw new Error('blocked'); } }));
  trackMetaEvent('unexpected', { fbq: (...args) => calls.push(args) });
  assert.equal(calls.length, 1);
});

test('SPA page tracking skips initial render and repeated effects', () => {
  const calls = [];
  const target = { fbq: (...args) => calls.push(args) };
  const track = createMetaPageTracker('/');
  for (const path of ['/', '/', '/enquiry', '/enquiry', '/thank-you', '/']) track(path, target);
  assert.deepEqual(calls, Array(3).fill(['track', 'PageView']));
});

test('Lead is wired only after successful enquiry and before SPA navigation', () => {
  const source = readFileSync(new URL('../components/ContactForm.jsx', import.meta.url), 'utf8');
  assert.match(source, /await submitEnquiry\(enquiryPayload\(form\)\);\s*trackMetaEvent\('Lead'\);/);
  assert.equal((source.match(/trackMetaEvent\('Lead'\)/g) || []).length, 1);
  assert.ok(source.indexOf("trackMetaEvent('Lead')") < source.indexOf('navigate("/thank-you")'));
  const thanks = readFileSync(new URL('../components/ThankYouPage.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(thanks, /fbq|trackMetaEvent/);
});

test('base pixel appears only in marketing entry, with one initial PageView', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.match(html, /fbq\('init', '2665701137215929'\)/);
  assert.equal((html.match(/fbq\('track', 'PageView'\)/g) || []).length, 1);
  for (const entry of ['../../admin/index.html', '../../zenx-wellness/client/index.html']) {
    assert.doesNotMatch(readFileSync(new URL(entry, import.meta.url), 'utf8'), /2665701137215929|fbevents/);
  }
});
