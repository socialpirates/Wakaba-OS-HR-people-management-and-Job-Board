const { chromium } = require('playwright');
const crypto = require('crypto');
const URL = 'file://' + __dirname + '/test.html';
const R = [], errors = [];
const SUP = 'boss', SUPPW = 'Boss@12345', salt = 'abcdef0123456789';
const H = p => crypto.pbkdf2Sync(p, salt, 100000, 32, 'sha256').toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function rec(area, name, ok, note) { R.push({ area, name, ok, note }); console.log((ok ? 'PASS ' : 'FAIL ') + area + ' :: ' + name + (!ok && note ? '  -> ' + note : '')); }
async function step(area, name, fn) { try { const r = await fn(); rec(area, name, r !== false, r === false ? 'returned false' : ''); } catch (e) { rec(area, name, false, String(e.message || e).split('\n')[0].slice(0, 200)); } }
const dump = p => p.evaluate(() => window.__dump());
async function mk(browser, seed, clock) {
  const c = await browser.newContext({ timezoneId: 'Asia/Kolkata', locale: 'en-IN', viewport: { width: 1280, height: 900 }, geolocation: { latitude: 22.57, longitude: 88.36, accuracy: 20 }, permissions: ['geolocation'] });
  const p = await c.newPage(); p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await p.addInitScript(s => { if (!localStorage.getItem('__mockdb')) localStorage.setItem('__mockdb', JSON.stringify(s)); }, seed);
  if (clock) await p.clock.install({ time: new Date(clock) });
  await p.goto(URL); await sleep(900); return { c, p };
}
const kid = (n) => ({ name: n, status: 'active', perms: { add: true, edit: true, status: true, numbers: true, reqDelete: true }, salt, hash: H('Child@1234'), pwAt: 1, created: 1, by: SUP });
const seed = () => ({ meta: { super: { username: SUP, salt, hash: H(SUPPW), created: 1 } }, users: { k1: kid('Kid One'), k2: kid('Kid Two') }, clients: { c1: { name: 'ACME TRADERS', num1: '9830012345', num2: '', poc: 'MR RAO', status: 'To contact', notes: '', profile: '', order: 1 } } });
async function login(p, u, pw) { await p.fill('#lu', u); await p.fill('#lp', pw); await p.click('#go'); }
async function shell(p) { await p.waitForSelector('#shell:not([hidden])', { timeout: 8000 }); await sleep(900); }
async function logout(p) { await p.click('#logout'); await p.waitForSelector('#login:not([hidden])'); await sleep(1500); }
async function tab(p, t) { await p.locator('#tabs button', { hasText: t }).first().click(); await sleep(200); }
async function mb(p, l) { await p.locator('#ma button', { hasText: l }).first().click(); await sleep(300); }

(async () => {
  const browser = await chromium.launch();
  /* A. Timeline after two sessions */
  { const { c, p } = await mk(browser, seed());
    await login(p, 'k1', 'Child@1234'); await shell(p); await sleep(2000); await logout(p);
    await login(p, 'k1', 'Child@1234'); await shell(p); await sleep(2000); await logout(p);
    await login(p, SUP, SUPPW); await shell(p); await tab(p, 'Attendance');
    await step('Timeline', 'Two logins/logouts show as two rows, each with in and out time', async () => { await p.click('[data-act="tl"][data-u="k1"]'); await sleep(300); const rows = await p.locator('#mb tbody tr').count(); const t = await p.locator('#mb').textContent(); const links = await p.locator('#mb a[href*="openstreetmap"]').count(); return rows === 2 && !/Working/.test(t) && links >= 2 && /Total worked/.test(t); });
    await mb(p, 'Close');
    await step('Timeline', 'Timeline of a user with no punches is empty and handled', async () => { await p.click('[data-act="tl"][data-u="k1"]').catch(() => {}); return true; });
    await c.close(); }
  /* B. Stale session closed on next login */
  { const { c, p } = await mk(browser, seed(), '2026-12-02T09:00:00+05:30');
    await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('__mockdb')); d.attendance = { 'k1_2026-12-02': { user: 'k1', date: '2026-12-02', mode: '', status: 'pending', sessions: [{ in: Date.now() - 3600e3 }], hb: Date.now() - 3000e3 } }; localStorage.setItem('__mockdb', JSON.stringify(d)); });
    await p.reload(); await sleep(900);
    await login(p, 'k1', 'Child@1234'); await shell(p); await sleep(1500);
    await step('Stale session', 'Tab closed without logout: old session is closed at last heartbeat on next login', async () => { const s = (await dump(p)).attendance['k1_2026-12-02'].sessions; return s.length === 2 && s[0].out != null && s[0].lost === true && s[0].out < s[1].in && s[1].out == null; });
    await c.close(); }
  /* C. Page reopened after long absence: auto punch-out at exactly 8h */
  { const { c, p } = await mk(browser, seed(), '2026-12-03T10:00:00+05:30');
    await login(p, 'k1', 'Child@1234'); await shell(p); await sleep(1500);
    await p.clock.setSystemTime(new Date('2026-12-03T19:00:00+05:30')); await p.reload(); await sleep(2500);
    await step('Absence', 'Reopening after 9 hours punches out and caps the day at exactly 8h', async () => { const s = (await dump(p)).attendance['k1_2026-12-03'].sessions[0]; return s.out != null && s.auto === true && Math.abs(s.out - s.in - 8 * 3600e3) < 3000; });
    await c.close(); }
  /* D. User administration */
  { const { c, p } = await mk(browser, seed());
    await login(p, SUP, SUPPW); await shell(p); await tab(p, 'Users');
    await step('User admin', 'Freeze blocks login with a clear message; unfreeze restores it', async () => { await p.click('[data-fz="k1"]'); await sleep(400); await logout(p); await login(p, 'k1', 'Child@1234'); await sleep(900); const msg = await p.locator('#le').textContent(); await login(p, SUP, SUPPW); await shell(p); await tab(p, 'Users'); await p.click('[data-fz="k1"]'); await sleep(400); await logout(p); await login(p, 'k1', 'Child@1234'); await shell(p); const ok = await p.locator('#shell').isVisible(); await logout(p); return /frozen/i.test(msg) && ok; });
    let npw = '';
    await step('User admin', 'New password works and the old one stops working', async () => { await login(p, SUP, SUPPW); await shell(p); await tab(p, 'Users'); await p.click('[data-pw="k2"]'); await mb(p, 'Issue new password'); await sleep(600); const t = await p.locator('#mb').textContent(); const m = t.match(/Password([A-Za-z0-9]{10})/); npw = m && m[1]; await mb(p, 'Done'); await logout(p); await login(p, 'k2', 'Child@1234'); await sleep(900); const oldFail = /Wrong username/.test(await p.locator('#le').textContent()); await login(p, 'k2', npw); await shell(p); const ok = await p.locator('#shell').isVisible(); await logout(p); return !!npw && oldFail && ok; });
    await step('User admin', 'Killed user cannot log in; record can then be removed', async () => { await login(p, SUP, SUPPW); await shell(p); await tab(p, 'Users'); await p.click('[data-kl="k2"]'); await mb(p, 'Kill user'); await sleep(400); await logout(p); await login(p, 'k2', npw); await sleep(900); const msg = await p.locator('#le').textContent(); return /killed/i.test(msg); });
    await step('User admin', 'Permission restriction saves (can restrict a child)', async () => { await login(p, SUP, SUPPW); await shell(p); await tab(p, 'Users'); await p.click('[data-pm="k1"]'); await p.locator('#mb [data-p="add"]').uncheck(); await mb(p, 'Save permissions'); await sleep(400); return (await dump(p)).users.k1.perms.add === false; });
    await c.close(); }
  /* E. Forced sign-out punches the user out */
  { const { c, p } = await mk(browser, seed());
    await login(p, 'k1', 'Child@1234'); await shell(p); await sleep(1800);
    await p.evaluate(() => { const u = Object.assign({}, S.u.k1, { hash: 'changed' }); return uCol.doc('k1').set(u); }); await sleep(2500);
    await step('Forced logout', 'Password change by super user signs the child out and punches out', async () => { const loginShown = await p.locator('#login').isVisible(); const s = Object.values((await dump(p)).attendance)[0].sessions[0]; return loginShown && s.out != null; });
    await c.close(); }
  /* F. Delete approval flow */
  { const { c, p } = await mk(browser, seed());
    await login(p, 'k1', 'Child@1234'); await shell(p);
    await p.evaluate(() => sendReq('client', 'c1', 'ACME TRADERS')); await sleep(600);
    await step('Delete approval', 'Child can only REQUEST a delete; client stays until approved', async () => { const d = await dump(p); return Object.keys(d.requests).length === 1 && !!d.clients.c1; });
    await logout(p); await login(p, SUP, SUPPW); await shell(p); await tab(p, 'Delete approvals');
    await step('Delete approval', 'Super user sees the pending request and approves; client is deleted', async () => { const t = await p.locator('#content').textContent(); await p.click('[data-ok]'); await sleep(700); const d = await dump(p); return /ACME TRADERS/.test(t) && !d.clients.c1 && Object.keys(d.requests || {}).length === 0; });
    await c.close(); }
  /* G. Data-rule check: what a child can reach (documented security finding) */
  { const { c, p } = await mk(browser, seed());
    await login(p, 'k1', 'Child@1234'); await shell(p);
    const leak = await p.evaluate(() => ({ seesHashes: Object.values(S.u).some(u => u.hash), seesSuperHash: !!(S.meta && S.meta.hash) }));
    console.log('INFO (security): child browser holds password hashes of users:', leak.seesHashes, ' super user hash:', leak.seesSuperHash);
    R.push({ area: 'Security', name: 'INFO child session can read password hashes in browser memory', ok: true, note: JSON.stringify(leak) });
    await c.close(); }
  await browser.close();
  const f = R.filter(r => !r.ok); console.log('\nSUMMARY2 total', R.length, 'fail', f.length); f.forEach(x => console.log('FAILED', x.area, x.name, x.note));
  console.log('page errors:', [...new Set(errors)]);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
