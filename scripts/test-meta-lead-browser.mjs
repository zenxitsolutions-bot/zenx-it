// Isolated rendered-form regression: no enquiries or advertising events leave this browser.
// Run after building with VITE_ADMIN_API_URL=https://mock-api.invalid.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from '../.local/pdf-tools/node_modules/playwright-core/index.mjs';

const root = resolve('dist');
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = path.startsWith('/assets/') ? resolve(root, `.${path}`) : resolve(root, 'index.html');
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.setHeader('Content-Type', { '.js': 'application/javascript', '.css': 'text/css' }[extname(file)] || 'text/html');
    res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  const logs = [];
  let requests = 0;
  let fail = false;
  page.on('console', msg => { if (msg.text().startsWith('[Meta Pixel]')) logs.push(msg.text()); });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname === 'mock-api.invalid' && url.pathname === '/api/enquiries') {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST' } });
      requests++;
      return route.fulfill({ status: fail ? 500 : 201, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(fail ? { error: 'Synthetic failure' } : { id: 'synthetic' }) });
    }
    // The real inline base code queues fbq events; block Meta/Google and all other hosts.
    return route.abort();
  });
  const leads = () => page.evaluate(() => (window.fbq?.queue || []).filter(args => args[0] === 'track' && args[1] === 'Lead').length);
  const fill = async () => {
    await page.locator('#name').fill('Synthetic Test');
    await page.locator('#email').fill('synthetic@example.com');
    await page.locator('#phone').fill('+12025550123');
  };
  for (let i = 0; i < 5; i++) {
    await page.goto(`${origin}/enquiry`);
    await fill();
    await page.getByRole('button', { name: 'Send enquiry' }).click();
    await page.waitForURL('**/thank-you');
    assert.equal(await leads(), 1);
    assert.equal(logs.length, i + 1);
  }
  assert.equal(requests, 5);
  assert.ok(logs.every(log => log.includes('fbq("track", "Lead") called')));
  await page.reload();
  assert.equal(await leads(), 0, 'thank-you reload must not convert');
  await page.goto(`${origin}/enquiry`);
  await page.getByRole('button', { name: 'Send enquiry' }).click();
  assert.equal(requests, 5, 'invalid form must not submit');
  assert.equal(await leads(), 0);
  fail = true;
  await fill();
  await page.getByRole('button', { name: 'Send enquiry' }).click();
  await page.getByText('Synthetic failure', { exact: true }).waitFor();
  assert.equal(await leads(), 0, 'failed API request must not convert');
  assert.equal(logs.length, 5);
  console.log(JSON.stringify({ successfulSubmissions: 5, leadCalls: 5, diagnosticLogs: 5, invalidAndFailedSubmissions: 'no Lead', thankYouReload: 'no Lead', sampleLog: logs[0], externalTraffic: 'blocked; Meta delivery NOT tested' }, null, 2));
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
