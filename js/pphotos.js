// Progress photos (#/photos): front/side/back, side-by-side compare, separate photo backup.
import { get } from './store.js';
import { ymd, trendSeries } from './calc.js';
import { esc, n1, delegate, sheet, toast, field } from './ui.js';
import { prettyDate } from './food.js';
import { POSES, addPhoto, allPhotos, deletePhoto, photoUrl, releaseUrls, pickImage, photoBackupBlob, importPhotoBackup } from './photos.js';

let pose = 'front';
let pick = { a: null, b: null }; // compare dates

function kgOn(date) {
  let v = null;
  for (const p of trendSeries(get().weights, date)) { if (p.date > date) break; v = p.trend; }
  return v;
}

export function renderPhotos(_p, rerender) {
  const html = `<header class="top"><a class="icon" href="#/progress" aria-label="Back">‹</a><h1>Progress photos</h1><span></span></header>
  <section class="card"><h2>Take today's photos</h2>
    <div class="row gap wrap">${POSES.map(([k, l]) => `<button class="btn" data-act="shoot" data-pose="${k}">📷 ${l}</button>`).join('')}</div>
    <p class="small muted">Same spot, same light, same time of day (morning, before eating), relaxed. Every 2-4 weeks is enough. Photos stay on this phone.</p>
  </section>
  <div class="pp-body"><p class="muted pad">Loading…</p></div>
  <section class="card"><h2>Photo backup</h2>
    <p class="small">Progress photos are not in the normal weekly backup (they would make it huge). Save them separately now and then.</p>
    <div class="row gap wrap"><button class="btn" data-act="pbackup">⇪ Save photo backup</button><button class="btn ghost" data-act="prestore">Restore photo backup</button></div>
    <input type="file" accept="application/json,.json" class="hidden" id="prestore">
  </section>`;
  const mount = async (root) => {
    delegate(root, {
      shoot: async (b) => {
        const file = await pickImage({ camera: true });
        if (!file) return;
        try { await addPhoto(file, { kind: 'progress', date: ymd(), pose: b.dataset.pose }); pose = b.dataset.pose; pick = { a: null, b: null }; toast('Saved.'); rerender(); }
        catch (e) { toast('Could not save the photo: ' + e.message, 5000); }
      },
      pose: (b) => { pose = b.dataset.pose; pick = { a: null, b: null }; rerender(); },
      view: async (b) => {
        const p = (await allPhotos()).find((x) => x.id === b.dataset.id);
        if (!p) return;
        sheet(`<img class="photo-full" src="${photoUrl(p)}" alt=""><p class="small muted">${esc(prettyDate(p.date))} · ${esc(p.pose)}${kgOn(p.date) ? ` · ${n1(kgOn(p.date))} kg trend` : ''}</p><button class="btn danger" data-act="del">Delete photo</button>`,
          (el, close) => { el.querySelector('[data-act="del"]').onclick = async () => { if (!confirm('Delete this photo?')) return; await deletePhoto(p.id); close(); rerender(); }; });
      },
      pbackup: async () => {
        const { blob, count } = await photoBackupBlob();
        if (!count) return toast('No progress photos yet.');
        const file = new File([blob], `dream-photos-${ymd()}.json`, { type: 'application/json' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: 'Progress photo backup' }); return toast(`Backed up ${count} photos.`); } catch (e) { if (e.name === 'AbortError') return; }
        }
        const url = URL.createObjectURL(file); const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000); toast(`Saved ${count} photos to Downloads.`);
      },
      prestore: () => root.querySelector('#prestore').click(),
    });
    root.querySelector('#prestore').onchange = async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      try { toast(`Restored ${await importPhotoBackup(f)} photos.`); rerender(); } catch (err) { toast(err.message, 5000); }
    };
    let list;
    try { list = (await allPhotos()).filter((p) => p.kind === 'progress'); } catch { list = []; }
    const body = root.querySelector('.pp-body');
    if (!body) return;
    releaseUrls();
    body.innerHTML = photosHtml(list);
    body.querySelectorAll('select.cmp').forEach((s) => { s.onchange = () => { pick[s.dataset.k] = s.value; rerender(); }; });
  };
  return { html, mount };
}

function photosHtml(list) {
  if (!list.length) return '<p class="card muted">No progress photos yet. Take your first set above: it becomes the "before" you compare against.</p>';
  const ofPose = list.filter((p) => p.pose === pose);
  const dates = [...new Set(ofPose.map((p) => p.date))].sort();
  const a = pick.a && dates.includes(pick.a) ? pick.a : dates[0];
  const b = pick.b && dates.includes(pick.b) ? pick.b : dates[dates.length - 1];
  const img = (d) => { const p = [...ofPose].reverse().find((x) => x.date === d); return p ? `<button class="cmp-img" data-act="view" data-id="${esc(p.id)}"><img src="${photoUrl(p)}" alt=""></button>` : ''; };
  const opt = (sel) => dates.map((d) => `<option value="${d}" ${d === sel ? 'selected' : ''}>${esc(prettyDate(d))}${kgOn(d) ? ` · ${n1(kgOn(d))} kg` : ''}</option>`).join('');
  const kgA = kgOn(a), kgB = kgOn(b);
  const byDate = {};
  for (const p of list) (byDate[p.date] ||= []).push(p);
  return `<section class="card"><h2>Compare</h2>
    <div class="chips">${POSES.map(([k, l]) => `<button class="chip ${k === pose ? 'on' : ''}" data-act="pose" data-pose="${k}">${l}</button>`).join('')}</div>
    ${dates.length ? `<div class="cmp-grid">
      <div>${field('Before', `<select class="cmp" data-k="a">${opt(a)}</select>`)}${img(a)}</div>
      <div>${field('After', `<select class="cmp" data-k="b">${opt(b)}</select>`)}${img(b)}</div>
    </div>
    ${kgA && kgB && a !== b ? `<p class="small center">${n1(kgA)} → ${n1(kgB)} kg trend (${kgB - kgA > 0 ? '+' : ''}${n1(kgB - kgA)} kg)</p>` : ''}` : `<p class="muted small">No ${pose} photos yet.</p>`}
  </section>
  <section class="card"><h2>All photos</h2>
    ${Object.keys(byDate).sort().reverse().map((d) => `<div class="pp-day"><b class="small">${esc(prettyDate(d))}</b><div class="thumbs">${byDate[d].map((p) => `<button class="thumb" data-act="view" data-id="${esc(p.id)}"><img src="${photoUrl(p)}" alt="${esc(p.pose)}"><small>${esc(p.pose)}</small></button>`).join('')}</div></div>`).join('')}
  </section>`;
}
