// What the workout plans are based on. Each paper was opened and checked on PubMed (or the page named) on 2027-01-02.
// verdict: ok = supported, mixed = studies disagree or show no clear gain, rule = this app's rule of thumb.
import { esc } from './ui.js';

const P = {
  acsm: ['ACSM position stand 2026 (137 reviews)', '10.1249/MSS.0000000000003897'],
  pelland: ['Pelland 2026, sets and frequency', '10.1007/s40279-025-02344-w'],
  iversen: ['Iversen 2021, time-efficient training', '10.1007/s40279-021-01490-1'],
  freq: ['Schoenfeld 2019, training frequency', '10.1080/02640414.2018.1555906'],
  load: ['Lopez 2021, light vs heavy loads', '10.1249/MSS.0000000000002585'],
  rir: ['Robinson 2024, closeness to failure', '10.1007/s40279-024-02069-2'],
  fail: ['Refalo 2023, training to failure', '10.1007/s40279-022-01784-y'],
  rest: ['Singer 2024, rest between sets', '10.3389/fspor.2024.1429789'],
  machine: ['Haugen 2023, machines vs free weights', '10.1186/s13102-023-00713-4'],
  prog: ['Plotkin 2022, adding reps vs weight', '10.7717/peerj.14142'],
  deload1: ['Coleman 2024, a week off', '10.7717/peerj.16777'],
  deload2: ['Pancar 2026, lighter weeks', '10.1038/s41598-026-40612-5'],
  order: ['Eddens 2018, weights before cardio', '10.1007/s40279-017-0784-1'],
  exorder: ['Nunes 2021, exercise order', '10.1080/17461391.2020.1733672'],
  cardio: ['Jayedi 2024, cardio and weight loss', '10.1001/jamanetworkopen.2024.52185'],
  knee: ['Powers 2014, kneecap load', '10.2519/jospt.2014.4936'],
  brk: ['Halonen 2024, training breaks', '10.1111/sms.14739'],
  obese: ['Lopez 2022, lifting with overweight', '10.1249/MSS.0000000000002984'],
};

export const EVIDENCE = [
  ['ok', 'Sets per muscle', 'Plans start at 4 or more weekly sets for each main muscle and the weekly tuning builds toward 10. Four is about the smallest useful dose; 10 or more grew more muscle, with smaller gains from each extra set.', ['acsm', 'pelland', 'iversen']],
  ['ok', 'Days per week', 'How you split the sets over the week matters little for muscle size. For strength, training a lift twice a week or more helps.', ['freq', 'pelland', 'acsm']],
  ['ok', '8 to 15 reps', 'Light, moderate and heavy weights built similar muscle when sets were hard. Heavy weights are better for maximum strength, which is not the aim of this plan.', ['load']],
  ['ok', 'Stop with 2-3 reps left', 'Enough effort for results. Going closer to failure may add a little muscle, but going all the way is not needed.', ['acsm', 'rir', 'fail']],
  ['ok', 'Add reps, then weight', 'Adding reps and adding weight worked about equally well over 8 weeks.', ['prog']],
  ['ok', 'Machines first', 'No clear difference in muscle or strength between machines and free weights. Use what you prefer.', ['machine', 'acsm']],
  ['ok', '90 seconds rest', 'More than 60 seconds may help slightly; beyond 90 seconds made no clear difference for muscle size.', ['rest']],
  ['ok', 'Weights first, cardio after', 'This order gave better leg strength. Fitness and body fat were the same either way.', ['order']],
  ['ok', 'Big exercises early', 'You gain most strength on what you do first. For muscle size the order did not matter.', ['exorder']],
  ['ok', '150 minutes of cardio', 'In adults with overweight, 150 minutes a week gave meaningful drops in waist and body fat, and more kept helping up to 300.', ['cardio']],
  ['ok', 'Lifting while losing weight', 'Lifting lowered body fat in adults with overweight. In a calorie deficit, expect to keep muscle more than to gain it.', ['obese']],
  ['mixed', 'Lighter weeks', 'Optional. A full week off slightly hurt strength; a lighter week made no difference to muscle. Take one when you feel worn down, not because of the calendar.', ['deload1', 'deload2']],
  ['mixed', 'Knee-friendly ranges', 'Kneecap load was lowest in the top half of a squat and in the bent half of a leg extension. Small lab study of 10 healthy people; leg press was not tested.', ['knee']],
  ['ok', 'Time off', 'Strength and size lost in a 10-week break came back quickly. The exact "10% or 20% lighter" in the app is a rule of thumb.', ['brk']],
  ['rule', 'The weekly tuning steps', 'Two good weeks before adding, one set at a time, two muscles at most, and the limits per exercise and day are cautious choices by this app. No study tested these exact steps.', []],
];
const LABEL = { ok: ['ok', 'Supported'], mixed: ['warn', 'Mixed or limited'], rule: ['muted', 'Rule of thumb'] };

export function renderEvidence() {
  return { html: `<header class="top"><a class="icon" href="#/train" aria-label="Back">‹</a><h1>Why this plan</h1><span></span></header>
  ${EVIDENCE.map(([v, t, text, refs]) => `<section class="card"><div class="row between"><h2>${esc(t)}</h2><small class="${LABEL[v][0]}">${LABEL[v][1]}</small></div><p class="small">${esc(text)}</p>
    ${refs.length ? `<p class="small">${refs.map((r) => `<a target="_blank" rel="noopener" href="https://doi.org/${P[r][1]}">${esc(P[r][0])} ↗</a>`).join('<br>')}</p>` : ''}</section>`).join('')}
  <p class="small muted pad">Most studies were in healthy adults and some were small. Not medical advice: your doctor or physio comes first. The form cues in the guides are common coaching cues and were not checked one by one.</p>` };
}
