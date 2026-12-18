// Meal photo diary on the Food screen: 📷 per meal, thumbnails under it, tap to view or delete.
import { esc, sheet, toast } from './ui.js';
import { addPhoto, deletePhoto, photosFor, photoUrl, releaseUrls, pickImage, MEAL_PHOTO_DAYS } from './photos.js';

export async function takeMealPhoto(date, meal, rerender) {
  const file = await pickImage({ camera: true });
  if (!file) return;
  try {
    await addPhoto(file, { kind: 'meal', date, meal });
    toast(`Photo saved. Kept on this phone for ${MEAL_PHOTO_DAYS} days.`);
    rerender();
  } catch (e) { console.error(e); toast('Could not save the photo: ' + e.message, 5000); }
}

// Fill each .meal-photos[data-meal] container with that meal's thumbnails.
export async function fillMealThumbs(root, date, rerender) {
  let list;
  try { list = await photosFor({ kind: 'meal', from: date, to: date }); } catch { return; }
  releaseUrls();
  root.querySelectorAll('.meal-photos').forEach((box) => {
    const ph = list.filter((p) => p.meal === box.dataset.meal);
    box.innerHTML = ph.map((p) => `<button class="thumb" data-pid="${esc(p.id)}" aria-label="View photo"><img src="${photoUrl(p)}" alt=""></button>`).join('');
    box.onclick = (e) => {
      const b = e.target.closest('.thumb');
      if (!b) return;
      e.stopPropagation();
      const p = ph.find((x) => x.id === b.dataset.pid);
      viewPhoto(p, rerender);
    };
  });
}

function viewPhoto(p, rerender) {
  const t = new Date(p.created).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  sheet(`<img class="photo-full" src="${photoUrl(p)}" alt="Meal photo"><p class="small muted">${esc(t)}</p>
    <button class="btn danger" data-act="del">Delete photo</button>`, (el, close) => {
    el.querySelector('[data-act="del"]').onclick = async () => {
      if (!confirm('Delete this photo?')) return;
      await deletePhoto(p.id); close(); rerender();
    };
  });
}
