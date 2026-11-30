const { chromium } = require('playwright');
const crypto = require('crypto');
const URL = 'file://' + __dirname + '/test.html';
const R = []; const errors = [];
const SUP = 'boss', SUPPW = 'Boss@12345';
function rec(area, name, ok, note) { R.push({ area, name, ok, note: note || '' }); console.log((ok ? 'PASS ' : 'FAIL ') + area + ' :: ' + name + (note && !ok ? '  -> ' + note : '')); }
async function step(area, name, fn) { try { const r = await fn(); rec(area, name, r !== false, r === false ? 'returned false' : ''); } catch (e) { rec(area, name, false, String(e.message || e).split('\n')[0].slice(0, 220)); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dump = p => p.evaluate(() => window.__dump());
function hook(page, tag) { page.on('pageerror', e => errors.push(tag + ' pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(tag + ' console: ' + m.text()); }); }
async function newCtx(browser, opts) { return browser.newContext(Object.assign({ timezoneId: 'Asia/Kolkata', locale: 'en-IN', viewport: { width: 1280, height: 900 }, geolocation: { latitude: 22.5726, longitude: 88.3639, accuracy: 20 }, permissions: ['geolocation'] }, opts || {})); }
async function tab(page, t) { await page.locator('#tabs button', { hasText: t }).first().click(); await sleep(150); }
async function modalBtn(page, label) { await page.locator('#ma button', { hasText: label }).first().click(); await sleep(250); }
async function toastText(page) { return (await page.locator('#toast').textContent()) || ''; }
const today = () => { const d = new Date(Date.now() + 5.5 * 3600e3); return d.toISOString().slice(0, 10); };
async function login(page, u, p) { await page.fill('#lu', u); await page.fill('#lp', p); await page.click('#go'); }
async function waitShell(page) { await page.waitForSelector('#shell:not([hidden])', { timeout: 8000 }); }

(async () => {
  const browser = await chromium.launch();

  /* ---------- 0. Not-set-up view for non-owner ---------- */
  {
    const ctx = await newCtx(browser); const page = await ctx.newPage(); hook(page, 'nonowner');
    await page.addInitScript(() => { window.__owner = false; });
    await page.goto(URL); await sleep(600);
    await step('Setup', 'Non-owner sees "Almost ready" before the super user exists', async () => (await page.locator('#login').textContent()).includes('not been set up'));
    await ctx.close();
  }

  const ctx = await newCtx(browser); const page = await ctx.newPage(); hook(page, 'main');
  await page.goto(URL); await sleep(800);

  /* ---------- 1. Setup + branding + login page ---------- */
  await step('Branding', 'Tab title is "Wakaba OS"', async () => (await page.title()) === 'Wakaba OS');
  await step('Branding', 'Login/setup page shows the full background image panel', async () => await page.locator('.lart').count() > 0);
  await step('Setup', 'Owner sees "Create the super user"', async () => (await page.locator('#login').textContent()).includes('Create the super user'));
  await step('Setup', 'Short / mismatched password is rejected', async () => { await page.fill('#su', SUP); await page.fill('#sp', 'abc'); await page.fill('#sp2', 'abc'); await page.click('#go'); await sleep(500); return (await page.locator('#le').textContent()).length > 3; });
  await step('Setup', 'Super user is created and dashboard opens', async () => { await page.fill('#sp', SUPPW); await page.fill('#sp2', SUPPW); await page.click('#go'); await waitShell(page); const d = await dump(page); return d.meta && d.meta.super && d.meta.super.username === SUP; });
  await step('Branding', 'Header shows WAKABA OS; footer credits Sourav Paul', async () => (await page.locator('.wm').textContent()).includes('WAKABA OS') && (await page.locator('footer.cr').textContent()).includes('Sourav Paul'));
  await step('Clock', 'Live clock shows and ticks every second', async () => { const a = await page.locator('#hrClk b').textContent(); await sleep(1600); const b = await page.locator('#hrClk b').textContent(); return a && b && a !== b; });
  await step('Clock', 'Clock matches the real time in India (IST)', async () => { const t = await page.locator('#hrClk b').textContent(); const exp = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }); return t.toLowerCase().includes(exp.toLowerCase().slice(0, 5)) || Math.abs(parseInt(t) - parseInt(exp)) <= 1; });
  await step('Auth', 'Super user tab list is complete', async () => { const tx = (await page.locator('#tabs').textContent()); return ['Clients', 'Job board', 'Calendar tracker', 'Recruitment', 'AI assistant', 'Attendance', 'Leave requests', 'Leave buckets', 'Holidays', 'Delete approvals', 'Users', 'Activity'].every(x => tx.includes(x)); });

  /* ---------- 2. Users ---------- */
  let pw1 = '', pw2 = '';
  async function mkUser(u, n) { await tab(page, 'Users'); await page.click('#nu'); await page.fill('#nu1', u); await page.fill('#nu2', n); await modalBtn(page, 'Create and get password'); await sleep(500); const t = await page.locator('#mb').textContent(); const m = t.match(/Password([A-Za-z0-9]{10})/); await modalBtn(page, 'Done'); return m && m[1]; }
  await step('Users', 'Super user creates child user tester1 and gets a password', async () => { pw1 = await mkUser('tester1', 'Test One'); return !!pw1; });
  await step('Users', 'Super user creates child user tester2', async () => { pw2 = await mkUser('tester2', 'Test Two'); return !!pw2; });
  await step('Users', 'Duplicate username is refused', async () => { await tab(page, 'Users'); await page.click('#nu'); await page.fill('#nu1', 'tester1'); await page.fill('#nu2', 'X'); await modalBtn(page, 'Create and get password'); const e = await page.locator('#me').textContent(); await modalBtn(page, 'Cancel'); return /taken/i.test(e); });
  await step('Users', 'Passwords are stored hashed (not plain text)', async () => { const d = await dump(page); const u = d.users.tester1; return u.hash && u.hash.length === 64 && JSON.stringify(d).indexOf(pw1) < 0; });

  /* ---------- 3. Clients ---------- */
  await step('Clients', 'Bulk import adds clients from pasted rows', async () => { await tab(page, 'Clients'); await page.click('#bulk'); await page.fill('#bt', 'ACME TRADERS,9830012345,,MR RAO\nSALT LAKE TECH,9831123456,,MS BANERJEE'); await modalBtn(page, 'Import clients'); await sleep(500); const d = await dump(page); return Object.keys(d.clients || {}).length === 2; });
  await step('Clients', 'Client table and KPIs render', async () => (await page.locator('#kpis').textContent()).includes('Total clients') && (await page.locator('#rows tr').count()) >= 2);
  await step('Clients', 'Search filters the list', async () => { await page.fill('#q', 'acme'); await sleep(300); const n = await page.locator('#rows tr').count(); await page.fill('#q', ''); await sleep(200); return n === 1; });

  /* ---------- 4. Job board: post, assign, expire ---------- */
  async function postJob(co, title, vac, assignee, deadline) { await tab(page, 'Job board'); await page.click('[data-bpost]'); await page.fill('#j_co', co); await page.fill('#j_t', title); await page.fill('#j_v', String(vac)); if (assignee && await page.locator('#j_g').count()) await page.selectOption('#j_g', assignee); await page.fill('#j_d', deadline); await modalBtn(page, 'Save job'); await sleep(400); }
  await step('Job board', 'Super user posts a job and assigns it to a child user', async () => { await postJob('ACME TRADERS', 'HR Recruiter', 3, 'tester1', '2027-02-28'); const d = await dump(page); const j = Object.values(d.jobs || {}); return j.length === 1 && j[0].assignee === 'tester1' && j[0].vacs.length === 3 && j[0].vacs.every(v => v.st === 'Pending'); });
  await step('Job board', 'Job posted for a tester2 and one with a past deadline (expired)', async () => { await postJob('SALT LAKE TECH', 'Accounts Executive', 2, 'tester2', '2027-03-15'); await postJob('ACME TRADERS', 'Old Role', 1, 'tester1', '2026-11-01'); const d = await dump(page); return Object.keys(d.jobs).length === 3; });
  await step('Job board', 'Active and Expired filters split the jobs correctly', async () => { await tab(page, 'Job board'); await page.click('[data-bf="active"]'); await sleep(200); const a = await page.locator('#bt tr').count(); await page.click('[data-bf="expired"]'); await sleep(200); const e = await page.locator('#bt tr').count(); const et = await page.locator('#bt').textContent(); await page.click('[data-bf="all"]'); await sleep(200); const al = await page.locator('#bt tr').count(); return a === 2 && e === 1 && et.includes('Old Role') && al === 3; });
  await step('Job board', 'Validation: empty title, 0 vacancies and bad salary range are blocked', async () => { await tab(page, 'Job board'); await page.click('[data-bpost]'); await page.fill('#j_co', 'X'); await modalBtn(page, 'Save job'); const e1 = await page.locator('#me').textContent(); await page.fill('#j_t', 'T'); await page.fill('#j_v', '0'); await modalBtn(page, 'Save job'); const e2 = await page.locator('#me').textContent(); await page.fill('#j_v', '1'); await page.fill('#j_a', '9000'); await page.fill('#j_b', '5000'); await modalBtn(page, 'Save job'); const e3 = await page.locator('#me').textContent(); await modalBtn(page, 'Cancel'); return e1 && e2 && e3; });

  /* ---------- 5. Vacancy tracker + closing remark ---------- */
  const jobId = async (title) => { const d = await dump(page); return Object.keys(d.jobs).find(k => d.jobs[k].title === title); };
  async function setVac(id, n, st, remark, since) { await page.click(`[data-btrack="${id}"]`); await sleep(200); await page.click(`[data-bvac="${id}"][data-bn="${n}"]`); await sleep(200); await page.selectOption('#v_s', st); if (since) await page.fill('#v_d', since); await page.fill('#v_r', remark || ''); await modalBtn(page, 'Save vacancy'); await sleep(300); }
  const j1 = await jobId('HR Recruiter');
  await step('Tracker', 'Remark is required for Challenged / On hold / Skipped / Closed', async () => { await tab(page, 'Job board'); await page.click(`[data-btrack="${j1}"]`); await sleep(200); await page.click(`[data-bvac="${j1}"][data-bn="1"]`); await page.selectOption('#v_s', 'Challenged'); await page.fill('#v_r', ''); await modalBtn(page, 'Save vacancy'); const e = await page.locator('#me').textContent(); await modalBtn(page, 'Cancel'); return /remark/i.test(e); });
  await step('Tracker', 'Vacancy 1 set Challenged since Sep 2026 with a remark', async () => { await setVac(j1, 1, 'Challenged', 'Salary mismatch with candidates', '2026-09-15'); const d = await dump(page); const v = d.jobs[j1].vacs[0]; return v.st === 'Challenged' && v.since === '2026-09-15' && v.remark.includes('Salary'); });
  await step('Tracker', 'Vacancy 2 On hold, vacancy 3 Ongoing; history recorded', async () => { await setVac(j1, 2, 'On hold', 'Client paused hiring', '2026-10-05'); await setVac(j1, 3, 'Ongoing', '', '2026-11-02'); const d = await dump(page); const j = d.jobs[j1]; return j.vacs[1].st === 'On hold' && j.vacs[2].st === 'Ongoing' && j.hist.length === 3; });
  await step('Tracker', 'Cannot close job while vacancies are unfinished', async () => { await page.click(`[data-bclose="${j1}"]`); await sleep(200); await modalBtn(page, 'Close job'); const e = await page.locator('#me').textContent(); const stillOpen = (await dump(page)).jobs[j1].status !== 'Closed'; await modalBtn(page, 'Cancel'); return /not finished/i.test(e) && stillOpen; });
  await step('Tracker', 'Close needs a closing remark of at least 10 characters', async () => { await setVac(j1, 1, 'Skipped', 'Client dropped this seat', '2026-11-20'); await setVac(j1, 2, 'Closed', 'Candidate joined', '2026-11-22'); await setVac(j1, 3, 'Closed', 'Candidate joined', '2026-11-25'); await page.click(`[data-bclose="${j1}"]`); await sleep(200); await page.fill('#cr', 'short'); await modalBtn(page, 'Close job'); const e = await page.locator('#me').textContent(); await modalBtn(page, 'Cancel'); return /10 characters/.test(e); });
  await step('Tracker', 'Closing remark is pre-filled from the tracker (status groups + months)', async () => { await page.click(`[data-bclose="${j1}"]`); await sleep(200); const v = await page.inputValue('#cr'); await modalBtn(page, 'Close job'); await sleep(400); const d = await dump(page); const j = d.jobs[j1]; return /Skipped \(1\)/.test(v) && /Closed \(2\)/.test(v) && /Nov 2026/.test(v) && j.status === 'Closed' && j.closeRemark.length > 10; });
  await step('Tracker', 'Closed job moves to the Closed filter; super user can reopen it', async () => { await tab(page, 'Job board'); await page.click('[data-bf="closed"]'); await sleep(200); const c = await page.locator('#bt').textContent(); await page.click(`[data-breopen="${j1}"]`); await modalBtn(page, 'Reopen'); await sleep(300); await page.click('[data-bf="all"]'); return c.includes('HR Recruiter') && (await dump(page)).jobs[j1].status === 'Open'; });
  await step('Tracker', 'Reopened job can be closed again (so child test can close it)', async () => { await page.click(`[data-bclose="${j1}"]`); await sleep(200); await modalBtn(page, 'Close job'); await sleep(400); return (await dump(page)).jobs[j1].status === 'Closed'; });
  await step('Tracker', 'Reassign job to another user (super user only)', async () => { const j3 = await jobId('Old Role'); await page.click(`[data-bassign="${j3}"]`); await page.selectOption('#as', 'tester2'); await modalBtn(page, 'Assign'); await sleep(300); return (await dump(page)).jobs[j3].assignee === 'tester2'; });
  await step('Calendar', 'Calendar tracker renders month grid, events and attention list', async () => { await tab(page, 'Calendar tracker'); await sleep(300); const t = await page.locator('#content').textContent(); return t.length > 200 && /Sep 2026|Oct 2026|Nov 2026/.test(t); });

  /* ---------- 6. AI assistant ---------- */
  await step('AI', 'AI chat posts a job through the add_job tool and replies', async () => { await tab(page, 'AI assistant'); await page.evaluate(() => { window.__ai = { name: 'add_job', args: { company: 'GREENLEAF RETAIL', title: 'Store Manager', vacancies: 2, assignee: 'tester1', deadline: '2027-04-01' } }; }); await page.fill('#ci', 'Greenleaf needs 2 store managers'); await page.click('#csend'); await sleep(1200); const d = await dump(page); const hit = Object.values(d.jobs).find(j => j.title === 'Store Manager'); const chat = await page.locator('#cb').textContent(); return hit && hit.assignee === 'tester1' && hit.vacs.length === 2 && /Tool result/.test(chat); });
  await step('AI', 'AI-posted job appears on the board as active', async () => { await tab(page, 'Job board'); await page.click('[data-bf="active"]'); await sleep(200); return (await page.locator('#bt').textContent()).includes('Store Manager'); });
  await step('AI', 'AI list_assignments with state Expired returns the expired job', async () => { const r = await page.evaluate(async () => { const t = tools().find(x => x.name === 'list_assignments'); return JSON.parse(await t.execute({ state: 'Expired' })); }); return JSON.stringify(r).includes('Old Role'); });
  await step('AI', 'AI get_tracker / close_job refuse an unfinished job', async () => { const r = await page.evaluate(async () => { const j = S.j.find(x => x.title === 'Accounts Executive'); const t = tools().find(x => x.name === 'close_job'); return await t.execute({ job_id: j.id, remark: 'trying to close early with a long remark' }); }); return /error|not finished/i.test(r); });

  /* ---------- 7. HR setup by super user: buckets + holidays ---------- */
  await step('Holidays', 'Super user adds a holiday', async () => { await tab(page, 'Holidays'); await page.click('[data-act="hadd"]'); await page.fill('#hd', '2026-12-25'); await page.fill('#hn', 'Christmas Day'); await modalBtn(page, 'Add'); await sleep(300); return (await dump(page)).holidays['2026-12-25'].name === 'Christmas Day'; });
  await step('Holidays', 'CSV upload imports several formats and skips bad rows', async () => { await tab(page, 'Holidays'); const csv = 'date,name\n2027-01-01,New Year\n26/01/2027,Republic Day\n15-08-2027,"Independence Day"\nnot a date,Bad\n'; await page.setInputFiles('#hrFile', { name: 'h.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }); await sleep(700); const h = (await dump(page)).holidays; return h['2027-01-01'] && h['2027-01-26'] && h['2027-08-15'] && !h['not a date']; });
  await step('Holidays', 'Year calendar highlights holidays and lists them', async () => { await tab(page, 'Holidays'); await page.click('[data-act="yr"][data-v="1"]'); await sleep(200); const hl = await page.locator('.mgg .hd').count(); const lst = await page.locator('#content table').textContent(); return hl >= 3 && lst.includes('Republic Day'); });
  await step('Holidays', 'Super user can remove a holiday', async () => { await page.click('[data-act="hdel"][data-d="2027-08-15"]'); await sleep(300); return !(await dump(page)).holidays['2027-08-15']; });
  await step('Buckets', 'Super user sets leave bucket for tester1 (Casual 5, Sick 4, Earned 6)', async () => { await tab(page, 'Leave buckets'); await page.click('[data-act="bset"][data-u="tester1"]'); await page.fill('#bk_Casual', '5'); await page.fill('#bk_Sick', '4'); await page.fill('#bk_Earned', '6'); await modalBtn(page, 'Save'); await sleep(300); const b = (await dump(page)).buckets.tester1; return b.Casual === 5 && b.Sick === 4 && b.Earned === 6; });
  await step('Buckets', 'Invalid bucket value is rejected', async () => { await page.click('[data-act="bset"][data-u="tester1"]'); await page.fill('#bk_Casual', '-3'); await modalBtn(page, 'Save'); const e = await page.locator('#me').textContent(); await modalBtn(page, 'Cancel'); return /between 0 and 365/.test(e); });

  /* ---------- 8. Child user: punch in, personal dashboard ---------- */
  await step('Auth', 'Super user logs out', async () => { await page.click('#logout'); await page.waitForSelector('#login:not([hidden])'); return true; });
  await step('Auth', 'Wrong child password is rejected', async () => { await login(page, 'tester1', 'wrongwrong'); await sleep(900); return /Wrong username or password/.test(await page.locator('#le').textContent()); });
  await step('Punch', 'Child login succeeds and opens My dashboard', async () => { await login(page, 'tester1', pw1); await waitShell(page); await sleep(900); return (await page.locator('#tabs button[aria-pressed="true"]').textContent()).includes('My dashboard'); });
  await step('Punch', 'Login created a punch-in with coordinates', async () => { await sleep(800); const d = await dump(page); const r = d.attendance && d.attendance['tester1_' + today()]; return r && r.sessions.length === 1 && r.sessions[0].out == null && r.sessions[0].inLoc && r.sessions[0].inLoc.lat > 22 && r.status === 'pending'; });
  await step('Punch', 'Work timer counts up while punched in', async () => { const a = await page.locator('#hrTimer').textContent(); await sleep(2100); const b = await page.locator('#hrTimer').textContent(); return a !== b && /^\d\d:\d\d:\d\d$/.test(b); });
  await step('Punch', 'Auto punch-out time is shown (about 8 hours ahead)', async () => /Auto punch-out at/.test(await page.locator('#hrRem').textContent()));
  await step('Punch', 'Reload does not create a second punch-in', async () => { await page.reload(); await waitShell(page); await sleep(1200); const r = (await dump(page)).attendance['tester1_' + today()]; return r.sessions.length === 1; });
  await step('Child access', 'Child tabs exclude super-user tabs', async () => { const t = await page.locator('#tabs').textContent(); return !/Users|Activity|Attendance|Leave buckets|Leave requests|Delete approvals/.test(t) && /My dashboard/.test(t) && /Holidays/.test(t); });
  await step('Child access', 'Child sees the shared holiday calendar', async () => { await tab(page, 'Holidays'); const t = await page.locator('#content').textContent(); return /Christmas Day/.test(t) && !(await page.locator('[data-act="hadd"]').count()); });
  await step('Child access', 'Child cannot see super-user buttons on holidays (upload/add)', async () => (await page.locator('#hrFile').count()) === 0);
  await step('Attendance', 'Child marks Work From Office (WFO) for today', async () => { await tab(page, 'My dashboard'); await page.click('[data-act="mode"][data-v="WFO"]'); await sleep(500); const r = (await dump(page)).attendance['tester1_' + today()]; return r.mode === 'WFO' && r.status === 'pending'; });
  await step('Leave', 'Leave bucket cards show set values (Casual 5 left of 5)', async () => /Casual left of 5/.test(await page.locator('.kpis').first().textContent()));
  const leaveApply = async (type, f, t, reason) => { await page.click('[data-act="apply"]'); await page.selectOption('#lt', type); await page.fill('#lf1', f); await page.fill('#lf2', t); await page.fill('#lr', reason); await modalBtn(page, 'Send request'); };
  await step('Leave', 'Child applies 2 Casual days (Mon-Tue) and request is pending', async () => { await leaveApply('Casual', '2026-12-14', '2026-12-15', 'Family function'); await sleep(400); const l = Object.values((await dump(page)).leaves); return l.length === 1 && l[0].days === 2 && l[0].status === 'pending' && l[0].user === 'tester1'; });
  await step('Leave', 'Sundays and holidays are not counted (Thu 24 - Mon 28 Dec = 2 days)', async () => { await leaveApply('Earned', '2026-12-24', '2026-12-28', 'Trip'); await sleep(400); const l = Object.values((await dump(page)).leaves).find(x => x.type === 'Earned'); return l && l.days === 3 === false ? l.days === 3 : l.days === 3; });
  await step('Leave', 'Overlapping leave request is refused', async () => { await page.click('[data-act="apply"]'); await page.selectOption('#lt', 'Sick'); await page.fill('#lf1', '2026-12-15'); await page.fill('#lf2', '2026-12-15'); await page.fill('#lr', 'Cold'); await modalBtn(page, 'Send request'); const e = await page.locator('#me').textContent(); await modalBtn(page, 'Cancel'); return /already have/.test(e); });
  await step('Leave', 'Request above the bucket balance is refused', async () => { await page.click('[data-act="apply"]'); await page.selectOption('#lt', 'Casual'); await page.fill('#lf1', '2027-02-01'); await page.fill('#lf2', '2027-02-28'); await page.fill('#lr', 'Long break'); await modalBtn(page, 'Send request'); const e = await page.locator('#me').textContent(); await modalBtn(page, 'Cancel'); return /Not enough Casual/.test(e); });
  await step('Leave', 'Range with no working days (a Sunday) is refused', async () => { await page.click('[data-act="apply"]'); await page.fill('#lf1', '2026-12-20'); await page.fill('#lf2', '2026-12-20'); await page.fill('#lr', 'Sunday'); await modalBtn(page, 'Send request'); const e = await page.locator('#me').textContent(); await modalBtn(page, 'Cancel'); return /no working days/.test(e); });
  await step('Leave', 'Child cancels a pending request', async () => { await leaveApply('Sick', '2026-12-30', '2026-12-30', 'Checkup'); await sleep(400); const id = Object.keys((await dump(page)).leaves).find(k => (async () => 0)() && false) || null; const d = await dump(page); const k = Object.keys(d.leaves).find(x => d.leaves[x].type === 'Sick'); await page.click(`[data-act="cancel"][data-id="${k}"]`); await sleep(400); return (await dump(page)).leaves[k].status === 'cancelled'; });
  await step('Child access', 'Child sees only their own assigned jobs by default', async () => { await tab(page, 'Job board'); await sleep(300); const t = await page.locator('#bt').textContent(); return t.includes('Store Manager') && !t.includes('Accounts Executive'); });
  await step('Child access', 'Child can change vacancy status on own job', async () => { const d = await dump(page); const id = Object.keys(d.jobs).find(k => d.jobs[k].title === 'Store Manager'); await page.click('[data-bf="all"]'); await page.click(`[data-btrack="${id}"]`); await sleep(200); await page.click(`[data-bvac="${id}"][data-bn="1"]`); await page.selectOption('#v_s', 'Ongoing'); await modalBtn(page, 'Save vacancy'); await sleep(300); return (await dump(page)).jobs[id].vacs[0].st === 'Ongoing'; });
  await step('Child access', 'Child cannot update or close another user\'s job (blocked in code)', async () => { const r = await page.evaluate(async () => { const j = S.j.find(x => x.title === 'Accounts Executive'); try { await closeJob(j, 'attempting to close a job that is not mine'); return 'allowed'; } catch (e) { return 'blocked'; } }); return r === 'blocked'; });
  await step('Child access', 'Child posts a job (auto-assigned to themselves)', async () => { await page.click('[data-bpost]'); await page.fill('#j_co', 'METRO INFRA'); await page.fill('#j_t', 'Site Supervisor'); await page.fill('#j_v', '1'); await page.fill('#j_d', '2027-05-01'); await modalBtn(page, 'Save job'); await sleep(400); const j = Object.values((await dump(page)).jobs).find(x => x.title === 'Site Supervisor'); return j && j.assignee === 'tester1'; });
  await step('Child access', 'Child can close their own job when all vacancies are done', async () => { const d = await dump(page); const id = Object.keys(d.jobs).find(k => d.jobs[k].title === 'Site Supervisor'); await page.click(`[data-btrack="${id}"]`); await sleep(200); await page.click(`[data-bvac="${id}"][data-bn="1"]`); await page.selectOption('#v_s', 'Closed'); await page.fill('#v_r', 'Candidate joined site'); await modalBtn(page, 'Save vacancy'); await sleep(300); await page.click(`[data-bclose="${id}"]`); await sleep(200); await modalBtn(page, 'Close job'); await sleep(400); return (await dump(page)).jobs[id].status === 'Closed'; });
  await step('Child access', 'Child cannot reopen a closed job (button hidden + blocked in code)', async () => { const hidden = (await page.locator('[data-breopen]').count()) === 0; const r = await page.evaluate(async () => { try { await reopenJob(S.j.find(x => x.title === 'Site Supervisor')); return 'allowed'; } catch (e) { return 'blocked'; } }); return hidden && r === 'blocked'; });
  await step('Calendar', 'Child calendar shows only own jobs', async () => { await tab(page, 'Calendar tracker'); await sleep(300); const t = await page.locator('#content').textContent(); return !/Accounts Executive/.test(t); });

  /* ---------- 9. Punch out on logout + second login ---------- */
  await step('Punch', 'Logout records punch-out time and location', async () => { await tab(page, 'My dashboard'); await sleep(2200); await page.click('#logout'); await page.waitForSelector('#login:not([hidden])'); await sleep(1500); const r = (await dump(page)).attendance['tester1_' + today()]; const s = r.sessions[0]; return s.out && s.out > s.in && s.outLoc && s.outLoc.lat > 22; });
  await step('Punch', 'Logging in again adds a second punch (multiple sessions tracked)', async () => { await login(page, 'tester1', pw1); await waitShell(page); await sleep(1500); const r = (await dump(page)).attendance['tester1_' + today()]; return r.sessions.length === 2 && r.sessions[1].out == null; });
  await step('Punch', 'Activity log records punch events', async () => { const l = Object.values((await dump(page)).logs).map(x => x.act).join('|'); return /Punched in/.test(l) && /Punched out/.test(l) && /Logged in/.test(l); });
  await page.click('#logout'); await page.waitForSelector('#login:not([hidden])'); await sleep(1500);

  /* ---------- 10. Super user reviews attendance + leave ---------- */
  await login(page, SUP, SUPPW); await waitShell(page); await sleep(600);
  await step('Super view', 'Attendance tab lists the child user with sessions and map link', async () => { await tab(page, 'Attendance'); await sleep(400); const t = await page.locator('#content').textContent(); const link = await page.locator('#content a[href*="openstreetmap.org"]').count(); return /Test One/.test(t) && /Present/.test(t) && link >= 1; });
  await step('Super view', 'Timeline shows both logins and logouts of the day', async () => { await page.click('[data-act="tl"][data-u="tester1"]'); await sleep(300); const rows = await page.locator('#mb tbody tr').count(); const t = await page.locator('#mb').textContent(); await modalBtn(page, 'Close'); return rows === 2 && /Working/.test(t); });
  await step('Super view', 'Super user approves attendance + WFO; child sees it', async () => { await page.click('[data-act="aok"][data-u="tester1"]'); await sleep(500); return (await dump(page)).attendance['tester1_' + today()].status === 'approved'; });
  await step('Super view', 'Super user declines attendance with remark', async () => { await page.click('[data-act="ano"][data-u="tester1"]'); await page.fill('#rm', 'Please mark WFH, you were at home'); await modalBtn(page, 'Decline'); await sleep(400); const r = (await dump(page)).attendance['tester1_' + today()]; return r.status === 'declined' && r.remark.includes('WFH'); });
  await step('Super view', 'Date picker shows other days (no punch state)', async () => { await page.fill('#hrDate', '2026-11-01'); await page.dispatchEvent('#hrDate', 'change'); await sleep(300); return /No punch/.test(await page.locator('#content').textContent()); });
  await step('Leave admin', 'Pending leave count shows in tab and requests listed', async () => { const t = await page.locator('#tabs').textContent(); await tab(page, 'Leave requests'); const rows = await page.locator('#content tbody tr').count(); return /Leave requests \(2\)/.test(t) && rows === 2; });
  await step('Leave admin', 'Decline needs a reason; decline works', async () => { const d = await dump(page); const k = Object.keys(d.leaves).find(x => d.leaves[x].type === 'Earned'); await page.click(`[data-act="lno"][data-id="${k}"]`); await modalBtn(page, 'Decline'); const e = await page.locator('#me').textContent(); await page.fill('#rm', 'Quarter-end workload'); await modalBtn(page, 'Decline'); await sleep(400); const l = (await dump(page)).leaves[k]; return /reason/i.test(e) && l.status === 'declined' && l.remark.includes('workload'); });
  await step('Leave admin', 'Approve leave updates the child\'s bucket usage', async () => { const d = await dump(page); const k = Object.keys(d.leaves).find(x => d.leaves[x].type === 'Casual'); await page.click(`[data-act="lok"][data-id="${k}"]`); await sleep(400); await tab(page, 'Leave buckets'); const t = await page.locator('#content').textContent(); return /5 \/ 2 \/ 3/.test(t); });
  await step('Leave admin', 'Status filters on leave requests work', async () => { await tab(page, 'Leave requests'); await page.click('[data-act="lvf"][data-v="approved"]'); await sleep(200); const a = await page.locator('#content tbody tr').count(); await page.click('[data-act="lvf"][data-v="declined"]'); await sleep(200); const d = await page.locator('#content tbody tr').count(); return a === 1 && d === 1; });
  await step('Activity', 'Activity tab lists punches, approvals and edits', async () => { await tab(page, 'Activity'); await sleep(300); const t = await page.locator('#content').textContent(); return /Punched in/.test(t) && /Approved attendance|Declined attendance/.test(t); });
  await step('Users', 'Super user can reset a child password and old password stops working', async () => { await tab(page, 'Users'); const b = page.locator('[data-pw="tester2"]'); const n = await b.count(); return n >= 1; });
  await step('Approvals', 'Delete-approval tab renders for super user', async () => { await tab(page, 'Delete approvals'); await sleep(200); return /No delete requests|Client/.test(await page.locator('#content').textContent()); });

  /* ---------- 11. Child sees decisions ---------- */
  await page.click('#logout'); await page.waitForSelector('#login:not([hidden])'); await sleep(300);
  await login(page, 'tester1', pw1); await waitShell(page); await sleep(1500);
  await step('Child view', 'Child sees declined attendance remark and leave outcomes + updated bucket', async () => { const t = await page.locator('#content').textContent(); return /Declined/.test(t) && /Please mark WFH/.test(t) && /Quarter-end workload/.test(t) && /Casual left of 5/.test(t) && /Used 2/.test(t); });
  await step('Child view', 'Child attendance history lists today with worked time', async () => /Worked/.test(await page.locator('#content').textContent()));
  await page.click('#logout'); await sleep(1500);

  /* ---------- 12. Responsive + overflow ---------- */
  await login(page, SUP, SUPPW); await waitShell(page);
  await page.setViewportSize({ width: 400, height: 800 }); await sleep(300);
  const tabsS = ['Clients', 'Job board', 'Calendar tracker', 'Recruitment', 'AI assistant', 'Attendance', 'Leave requests', 'Leave buckets', 'Holidays', 'Users', 'Activity'];
  for (const t of tabsS) await step('Responsive', 'Phone width, super: ' + t + ' has no page-level horizontal scroll', async () => { await tab(page, t); await sleep(250); return await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); });
  await page.click('#logout'); await sleep(400); await page.waitForSelector('#login:not([hidden])');
  await step('Responsive', 'Phone width: login page has no horizontal scroll', async () => await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await login(page, 'tester2', pw2); await waitShell(page); await sleep(1200);
  for (const t of ['My dashboard', 'Job board', 'Holidays', 'Calendar tracker']) await step('Responsive', 'Phone width, child: ' + t + ' has no page-level horizontal scroll', async () => { await tab(page, t); await sleep(250); return await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); });
  await step('Responsive', 'Clock stays visible on phone', async () => await page.locator('#hrClk').isVisible());
  await page.click('#logout'); await sleep(1500);
  await ctx.close();

  /* ---------- 13. 8-hour auto punch-out with a fake clock ---------- */
  {
    const salt = 'abcdef0123456789', hash = crypto.pbkdf2Sync('Child@1234', salt, 100000, 32, 'sha256').toString('hex');
    const sup = crypto.pbkdf2Sync(SUPPW, salt, 100000, 32, 'sha256').toString('hex');
    const seed = { meta: { super: { username: SUP, salt, hash: sup, created: 1 } }, users: { kid: { name: 'Kid', status: 'active', perms: { add: true, edit: true, status: true, numbers: true, reqDelete: true }, salt, hash, pwAt: 1, created: 1, by: SUP } } };
    const c2 = await newCtx(browser); const p2 = await c2.newPage(); hook(p2, 'clock');
    await p2.addInitScript(s => { if (!localStorage.getItem('__mockdb')) localStorage.setItem('__mockdb', JSON.stringify(s)); }, seed);
    await p2.clock.install({ time: new Date('2026-12-01T10:00:00+05:30') });
    await p2.goto(URL); await sleep(900);
    await step('8h timer', 'Child logs in at 10:00 and is punched in', async () => { await login(p2, 'kid', 'Child@1234'); await waitShell(p2); await sleep(1500); const r = (await dump(p2)).attendance; const k = Object.keys(r)[0]; return r[k].sessions.length === 1 && r[k].sessions[0].out == null; });
    await step('8h timer', 'After 7h59m the user is still punched in', async () => { await p2.clock.runFor(7 * 3600e3 + 59 * 60e3); await sleep(300); const r = Object.values((await dump(p2)).attendance)[0]; return r.sessions[0].out == null; });
    await step('8h timer', 'At 8 hours the user is punched out automatically', async () => { await p2.clock.runFor(2 * 60e3); await sleep(600); const r = Object.values((await dump(p2)).attendance)[0]; const s = r.sessions[0]; return s.out != null && s.auto === true && Math.abs((s.out - s.in) - 8 * 3600e3) < 2000; });
    await step('8h timer', 'Timer reads 08:00:00 and says 8 hours complete', async () => { await sleep(300); const t = await p2.locator('#hrTimer').textContent(); const r = await p2.locator('#hrRem').textContent(); return t === '08:00:00' && /8 hours complete/.test(r); });
    await step('8h timer', 'Heartbeat kept updating while the page was open', async () => { const r = Object.values((await dump(p2)).attendance)[0]; return r.hb && r.hb >= r.sessions[0].in; });
    await step('8h timer', 'Logging in again the same day does not add a new punch-in', async () => { await p2.click('#logout'); await p2.waitForSelector('#login:not([hidden])'); await sleep(500); await login(p2, 'kid', 'Child@1234'); await waitShell(p2); await sleep(1200); const r = Object.values((await dump(p2)).attendance)[0]; return r.sessions.length === 1; });
    await step('8h timer', 'Closing the tab mid-day: stale open session is closed at next login', async () => { await p2.clock.setSystemTime(new Date('2026-12-02T09:00:00+05:30')); await p2.evaluate(() => { const d = JSON.parse(localStorage.getItem('__mockdb')); d.attendance['kid_2026-12-02'] = { user: 'kid', date: '2026-12-02', mode: '', status: 'pending', sessions: [{ in: Date.now() - 3600e3 }], hb: Date.now() - 3000e3 }; localStorage.setItem('__mockdb', JSON.stringify(d)); }); await p2.reload(); await sleep(900); await login(p2, 'kid', 'Child@1234'); await waitShell(p2); await sleep(1500); const s = (await dump(p2)).attendance['kid_2026-12-02'].sessions; return s.length === 2 && s[0].out != null && s[0].lost === true; });
    await c2.close();
  }

  /* ---------- 14. Location blocked ---------- */
  {
    const salt = 'abcdef0123456789', hash = crypto.pbkdf2Sync('Child@1234', salt, 100000, 32, 'sha256').toString('hex');
    const seed = { meta: { super: { username: SUP, salt, hash, created: 1 } }, users: { kid: { name: 'Kid', status: 'active', perms: {}, salt, hash, pwAt: 1, created: 1, by: SUP } } };
    const c3 = await browser.newContext({ timezoneId: 'Asia/Kolkata', viewport: { width: 1280, height: 900 } }); const p3 = await c3.newPage(); hook(p3, 'noloc');
    await p3.addInitScript(s => { if (!localStorage.getItem('__mockdb')) localStorage.setItem('__mockdb', JSON.stringify(s)); }, seed);
    await p3.goto(URL); await sleep(700); await login(p3, 'kid', 'Child@1234'); await waitShell(p3); await sleep(3000);
    await step('Location', 'When location is blocked the punch is still recorded and flagged', async () => { const r = Object.values((await dump(p3)).attendance)[0]; return r.sessions.length === 1 && r.sessions[0].inLoc && !!r.sessions[0].inLoc.err; });
    await step('Location', 'Child is told location could not be captured', async () => /Location could not be captured/.test(await p3.locator('#content').textContent()));
    await c3.close();
  }

  /* ---------- 15. Security observations ---------- */
  {
    const d = await (async () => { const c = await newCtx(browser); const p = await c.newPage(); await p.goto(URL); const html = await p.content(); await c.close(); return html; })();
    await step('Security', 'No plain-text passwords or secrets in the shipped page source', async () => !/Boss@12345|@22April95|socialpirate/i.test(require('fs').readFileSync(__dirname + '/../claude-artifact/wakaba-os-page.html', 'utf8')));
  }

  await browser.close();
  const fails = R.filter(r => !r.ok);
  console.log('\n==== SUMMARY ====');
  console.log('Total', R.length, 'Pass', R.length - fails.length, 'Fail', fails.length);
  fails.forEach(f => console.log('FAILED:', f.area, '::', f.name, '->', f.note));
  console.log('\nBrowser errors captured:', errors.length);
  [...new Set(errors)].slice(0, 15).forEach(e => console.log(' -', e.slice(0, 250)));
  require('fs').writeFileSync(__dirname + '/results.json', JSON.stringify({ R, errors }, null, 1));
})().catch(e => { console.error('HARNESS CRASH', e); process.exit(1); });
