// Runs in GitHub Actions every 30 minutes (.github/workflows/reminders.yml).
// PUSH_CONFIG (repo secret) is the "setup code" copied from the app: base64url JSON with
// { v: 1, tz, app, sub: PushSubscription JSON, vapid: { pub, priv }, r: [...] }. Nothing personal lives in the repo.
import webpush from 'web-push';
import { dueReminders, payloadFor } from './schedule.mjs';

const raw = process.env.PUSH_CONFIG;
if (!raw) { console.log('PUSH_CONFIG secret not set: nothing to do.'); process.exit(0); }
let cfg;
try { cfg = JSON.parse(Buffer.from(raw.trim(), 'base64url').toString('utf8')); }
catch { console.error('PUSH_CONFIG is not a valid setup code. Copy it again from the app (More > Reminders).'); process.exit(1); }

const test = process.env.TEST === 'true';
const due = test ? [{ k: 'test' }] : dueReminders(cfg);
console.log(test ? 'Test run.' : `Due now: ${due.map((r) => r.k).join(', ') || 'none'}`);
if (!due.length) process.exit(0);

webpush.setVapidDetails(/^https:/.test(cfg.app || '') ? cfg.app : 'https://github.com/', cfg.vapid.pub, cfg.vapid.priv);
let failed = false;
for (const r of due) {
  const payload = r.k === 'test' ? { k: 'test', title: 'Reminders work ✓', body: 'This came from your GitHub reminder job.', url: cfg.app } : payloadFor(r, cfg.app);
  try {
    const res = await webpush.sendNotification(cfg.sub, JSON.stringify(payload), { TTL: 3600, urgency: 'normal' });
    console.log(`Sent ${r.k}: HTTP ${res.statusCode}`);
  } catch (e) {
    failed = true;
    if (e.statusCode === 404 || e.statusCode === 410) console.error('The phone subscription has expired. Open the app > More > Reminders, tap "Turn on", copy the new setup code and update the PUSH_CONFIG secret.');
    else console.error(`Send failed for ${r.k}: ${e.statusCode || ''} ${e.body || e.message}`);
  }
}
process.exit(failed ? 1 : 0);
