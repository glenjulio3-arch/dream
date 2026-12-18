// Which reminders are due now. Shared by the GitHub job (push/send.mjs) and the tests. Pure.
// config: { tz, r: [{ k, t: 'HH:MM' (on :00 or :30), d: [0-6] (0 = Monday), on }] }

export const SLOT_MIN = 30; // the job runs every 30 minutes

// Local wall-clock parts for `date` in time zone `tz`.
export function localParts(date, tz) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour12: false, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  const dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday);
  return { dow, minutes: (+p.hour % 24) * 60 + +p.minute, date: `${p.year}-${p.month}-${p.day}` };
}

// A run belongs to the half-hour slot it started in; GitHub often starts scheduled jobs late,
// so a run up to 29 minutes late still sends that slot's reminders.
export function dueReminders(config, date = new Date()) {
  const { dow, minutes, date: day } = localParts(date, config.tz || 'UTC');
  const slot = Math.floor(minutes / SLOT_MIN) * SLOT_MIN;
  return (config.r || []).filter((r) => {
    if (r.on === false || (r.from && day < r.from)) return false;
    const [h, m] = String(r.t).split(':').map(Number);
    return h * 60 + m === slot && (!r.d || r.d.includes(dow));
  });
}

export const TEXT = {
  breakfast: ['Breakfast', 'Log breakfast (or snap a photo) while you remember.'],
  lunch: ['Lunch', 'Log lunch (or snap a photo) while you remember.'],
  dinner: ['Dinner', 'Log dinner (or snap a photo) while you remember.'],
  weigh: ['Weigh-in', 'Morning weigh-in: after the toilet, before eating.'],
  train: ['Training day', "Gym today. Open the app to start your workout."],
  review: ['Weekly review ready', "Last week's report is in: averages, weight trend, workouts and tips. Export your meal photos for an AI check."],
};

export function payloadFor(r, appUrl) {
  const [title, body] = TEXT[r.k] || ['Reminder', 'Open the app.'];
  const path = { breakfast: '?s=log', lunch: '?s=log', dinner: '?s=log', weigh: '?s=weight', train: '#/train', review: '#/review' }[r.k] || '';
  return { k: r.k, title, body, url: appUrl + path };
}
