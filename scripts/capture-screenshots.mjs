// Capture the current local UI without reseeding or changing application records.
import { chromium } from '@playwright/test';
import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { mkdir, writeFile } from 'node:fs/promises';
config({ path: '.env.local', quiet: true });
if (new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname !== '127.0.0.1') throw Error('Local database required');
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const { data: cars } = await db.from('vehicles').select('id,make,model,lifecycle_status').eq('lifecycle_status', 'published');
const { data: bookings } = await db.from('bookings').select('id,reference,state');
const out = 'docs/screenshots';
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const report = [];
const dates = 'location=SJC&pickup=2026-12-10T10:00&return=2026-12-13T10:00';
async function context() {
  const c = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'dark', reducedMotion: 'reduce' });
  await c.addCookies([{ name: 'carrus_prefs', value: JSON.stringify({ theme: 'dark', accent: 'cobalt', motion: 'reduced' }), url: 'http://localhost:3000' }]);
  return c;
}
async function capture(p, name, route) {
  try {
    const r = await p.goto('http://localhost:3000' + route, { waitUntil: 'networkidle', timeout: 60000 });
    await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.complete ? Promise.resolve() : new Promise(r => { i.onload = r; i.onerror = r; setTimeout(r, 5000); }))); });
    await p.locator('nextjs-portal').evaluateAll(es => es.forEach(e => e.style.display = 'none'));
    const text = await p.locator('body').innerText();
    if (r.status() >= 400 || text.includes('Application error:')) throw Error('Page failed: ' + r.status());
    if (new URL(p.url()).pathname !== new URL('http://localhost:3000' + route).pathname) throw Error('Redirected to ' + new URL(p.url()).pathname);
    await p.screenshot({ path: `${out}/${name}.png`, fullPage: false, animations: 'disabled' });
    report.push({ name, route, url: p.url(), status: r.status(), title: await p.title() });
    console.log(name, r.status());
  } catch (e) { report.push({ name, route, error: e.message }); console.log('FAILED', name, e.message); }
}
const guest = await context();
const p = await guest.newPage();
for (const [name, route] of [['home-desktop','/'],['search-desktop',`/search?${dates}`],['vehicle-desktop',`/vehicles/${cars[0].id}?${dates}`],['compare-desktop',`/compare?ids=${cars.slice(0,3).map(c=>c.id).join(',')}&${dates}`],['login-desktop','/login'],['signup-desktop','/signup'],['forgot-password-desktop','/forgot-password'],['join-fleet-desktop','/join-the-fleet'],['demo-desktop','/demo']]) await capture(p,name,route);
for (const role of ['customer','partner','admin']) {
  const c = await context(); const page = await c.newPage();
  await page.goto('http://localhost:3000/login');
  await page.getByLabel('Email', { exact: true }).fill(`test.${role}@carrus.test`);
  await page.getByLabel('Password', { exact: true }).fill('Test#1234');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 30000 });
  if (role === 'customer') {
    for (const [n,r] of [['account-desktop','/account'],['trips-desktop','/trips'],['inbox-desktop','/inbox']]) await capture(page,n,r);
    if (bookings[0]) for (const [n,r] of [['trip-details-desktop',`/trips/${bookings[0].id}`],['conversation-desktop',`/inbox/${bookings[0].id}`],['pickup-check-desktop',`/trips/${bookings[0].id}/pickup-check`],['confirmation-desktop',`/bookings/${bookings[0].id}/confirmation`]]) await capture(page,n,r);
  }
  if (role === 'partner') {
    for (const [n,r] of [['partner-desktop','/partner'],['listing-new-desktop','/partner/vehicles/new']]) await capture(page,n,r);
    if (bookings[0]) for (const [n,r] of [['reservation-desktop',`/partner/reservations/${bookings[0].id}`],['return-inspection-desktop',`/partner/reservations/${bookings[0].id}/return`]]) await capture(page,n,r);
    await page.goto('http://localhost:3000/partner');
    const edit = await page.locator('a[href*="/edit"]').first().getAttribute('href').catch(()=>null);
    if(edit) await capture(page,'listing-edit-desktop',edit);
  }
  if (role === 'admin') {
    for (const section of ['', 'accounts','audit','disputes','listings','partners','reports','reservations','support']) await capture(page,`admin${section ? '-'+section : ''}-desktop`,'/admin'+(section?'/'+section:''));
    if(bookings[0]) await capture(page,'admin-reservation-desktop',`/admin/reservations/${bookings[0].id}`);
  }
  await c.close();
}
await browser.close();
await writeFile(`${out}/capture-report.json`, JSON.stringify(report,null,2)+'\n');
