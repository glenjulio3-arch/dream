import { sheet, toast } from './ui.js';

// Camera scanning uses the browser's built-in BarcodeDetector (Chrome on Android).
// If it is missing, the user can type the digits printed under the barcode.
export function openScanner(onCode) {
  const supported = 'BarcodeDetector' in window && navigator.mediaDevices?.getUserMedia;
  let stream = null, timer = null, done = false;
  const stop = () => { done = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  const { el, close } = sheet(`<h2>Scan barcode</h2>
    ${supported ? '<div class="scanbox"><video playsinline muted></video><i class="scanline"></i></div><p class="small muted">Point the camera at the barcode. Hold steady.</p>' : '<p class="small muted">Camera scanning isn\'t available in this browser. Type the numbers under the barcode.</p>'}
    <div class="row gap"><input class="code grow" inputmode="numeric" placeholder="e.g. 8992753000000"><button class="btn primary go">Look up</button></div>`,
  (sh, closeSheet) => {
    const finish = (code) => { if (done) return; stop(); closeSheet(); onCode(code); };
    sh.querySelector('.go').onclick = () => {
      const c = sh.querySelector('.code').value.replace(/\D/g, '');
      if (c.length < 8) return toast('Barcodes have 8-14 digits.');
      finish(c);
    };
    if (!supported) return;
    (async () => {
      try {
        const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        const v = sh.querySelector('video');
        v.srcObject = stream;
        await v.play();
        const tick = async () => {
          if (done) return;
          try {
            const codes = await det.detect(v);
            if (codes.length) { navigator.vibrate?.(60); return finish(codes[0].rawValue); }
          } catch {}
          timer = setTimeout(tick, 250);
        };
        tick();
      } catch (e) {
        sh.querySelector('.scanbox')?.remove();
        toast('Camera not available. Type the number instead.');
      }
    })();
  });
  // stop the camera if the sheet is dismissed
  const obs = new MutationObserver(() => { if (!document.body.contains(el)) { stop(); obs.disconnect(); } });
  obs.observe(document.body, { childList: true });
  return close;
}

// Open Food Facts product lookup. Data © Open Food Facts contributors, ODbL.
// Returns a food in the app's format (numbers the entry lacks are NaN: check with checkPer100), or null if not found.
export async function lookupBarcode(code) {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=code,product_name,product_name_id,product_name_en,brands,nutriments,serving_quantity,serving_size,product_quantity`;
  const r = await fetch(url);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  if (j.status !== 1 || !j.product) return null;
  const num = (x) => (x == null || x === '' ? NaN : +x);
  const p = j.product, n = p.nutriments || {};
  const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] != null ? n['energy_100g'] / 4.184 : null);
  const name = p.product_name_id || p.product_name || p.product_name_en || `Product ${code}`;
  const units = [];
  if (+p.serving_quantity > 0) units.push({ u: `serving${p.serving_size ? ` (${p.serving_size})` : ''}`, g: +p.serving_quantity });
  if (+p.product_quantity > 0) units.push({ u: 'whole pack', g: +p.product_quantity });
  return {
    id: 'off_' + code, barcode: code, name, brand: p.brands || '', cui: 'MINE', aka: '',
    per100: { kcal: num(kcal), p: num(n.proteins_100g), c: num(n.carbohydrates_100g), f: num(n.fat_100g) },
    units, src: { type: 'off', label: `Open Food Facts ${code} (check against the label)` },
  };
}
