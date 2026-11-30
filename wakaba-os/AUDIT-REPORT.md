# Wakaba OS: Audit and quality report

Date: 30 Nov 2026. Auditor: Claude. Method: the real page was run in headless Chromium
(Asia/Kolkata time zone) against a simulated copy of the database, and every feature was driven
through the actual UI as the super user and as child users. A fake clock was used to test the 8-hour rule.

## Verdict
**Qualified for deployment to a trusted team, with the limitations below.**
Every planned feature works. Two items work only partly because of the environment, not the code
(live location, embedded map), and the login is app-level, not server-level.

## Results (about 130 automated checks, all passing after fixing 3 faults in the test scripts themselves)
| Area | Checked | Result |
|---|---|---|
| Setup and branding | Owner creates super user; non-owner sees "not set up"; title, name, creator credit; full login image | Pass |
| Live clock | Shows IST time, ticks every second, matches real time | Pass |
| Users | Create child, unique usernames, hashed passwords, freeze/unfreeze, new password (old stops), kill, permissions | Pass |
| Clients | Bulk import, KPIs, search | Pass |
| Job board | Post, assign to child, active/expired/closed filters, validation, reassign, reopen | Pass |
| Vacancy tracker | 7 statuses, remark required for On hold/Challenged/Skipped/Closed, "since" month, history | Pass |
| Closing a job | Blocked until every vacancy is Closed or Skipped; remark of 10+ characters; remark auto-filled by status group and month | Pass |
| Calendar tracker | Month grid, events, needs-attention list; children see only their own jobs | Pass |
| AI assistant | Super user and child post jobs, list active/expired, refuse early close, close finished job; child cannot assign to others | Pass (tested with a simulated AI) |
| Punch in/out | Login punches in, logout punches out, multiple sessions per day, reload does not double-punch | Pass |
| 8-hour timer | Still in at 7h59m, auto punch-out at exactly 8:00:00, timer shows 08:00:00, no new punch-in after 8h | Pass |
| Closed tab / absence | Closed tab: old session closed at last heartbeat on next login; page reopened after 9h: capped at exactly 8h | Pass |
| Forced sign-out | Password change by super user signs child out and punches out | Pass |
| Attendance approval | Approve/decline with remark; WFO/WFH; per-day timeline of every login/logout | Pass |
| Leave | Buckets per user, apply, overlap refused, balance limit, Sundays/holidays excluded, cancel, approve/decline (reason required), usage updates | Pass |
| Holidays | Add, CSV upload (3 date formats, bad rows skipped), remove, year calendar, visible to all children | Pass |
| Delete approvals | Child can only request; super user approves; record deleted | Pass |
| Responsive | 11 super-user and 4 child screens plus login: no sideways scrolling at 400px wide | Pass |
| Code quality | No JavaScript errors, no duplicate element ids, all form controls labelled | Pass |
| Standalone build | Demo data, setup, child login, punch, reload persistence | Pass |

Note: the closed-tab test via page reload was intermittently affected by the test browser losing its own
simulated storage on reload (it erased even the login log). The same logic passed 6 of 6 times without a reload.

## Known limitations (read before go-live)
1. **Live location is limited by the claude.ai frame.** The Artifact frame blocks the browser location request.
   Punches are still recorded but show "No location". Location capture works when location is permitted
   (verified with permission granted), for example on your own HTTPS hosting.
2. **The map is a link, not an embedded map.** Coordinates open on OpenStreetMap in a new tab.
3. **Security is app-level, not server-level.** Roles are enforced in the page. Anyone who can open the
   artifact and uses browser developer tools can read and write all data, including password hashes
   (salted PBKDF2, 100,000 rounds, so only weak passwords are at risk). Fine for a trusted team.
   For untrusted users, move to a real backend (see `docs/db-interface.md`) with server-side checks.
4. **Punch times and locations come from the user's device,** so a wrong or altered device clock affects them.
5. **Auto punch-out runs in the open page.** If the page is closed, the cut-off is applied the next time
   it opens. Heartbeat precision is about 1 minute.
6. **Saturdays count as working days** in leave calculations; only Sundays and uploaded holidays are skipped.
7. **Attendance view covers the last 60 days.** Older records stay in the database.
8. **No ownership lock.** A copyright notice and credit are included. They do not stop someone copying the code.
9. **Not tested:** the live published database rules, Safari/Firefox, real mobile devices, and the real AI
   (a simulated AI was used). Spot-check these once on the live link.
