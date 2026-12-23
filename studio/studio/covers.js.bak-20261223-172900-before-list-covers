'use strict';
// Personal reference photos stay in this browser, keyed by platform and work ID.
const covers = new Map();
const failedCovers = new Set();
let coverDB, coverBusy = false;
function coverImage(r, className = '') {
  const custom = covers.get(r.key);
  if (custom) return `<img class="${className}" src="${custom}" alt="${e(headline(r))} · 本机封面">`;
  if (r.cover && !failedCovers.has(r.key)) {
    return `<img class="${className}" loading="lazy" src="${e(r.cover)}" alt="${e(headline(r))} · 作品封面" data-work-cover="${e(r.key)}">`;
  }
  return '';
}
function useCover(id, blob) {
  if (covers.has(id)) URL.revokeObjectURL(covers.get(id));
  if (blob) covers.set(id, URL.createObjectURL(blob));
  else covers.delete(id);
}
function openCovers() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('zj.covers', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('photos');
      const cursor = tx.objectStore('photos').openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        if (byKey.has(row.key) && row.value instanceof Blob) useCover(row.key, row.value);
        row.continue();
      };
      tx.oncomplete = () => resolve(db);
      tx.onabort = () => reject(tx.error);
    };
  });
}
function startCovers() {
  coverDB = openCovers().catch(() => null);
  coverDB.then(() => {
    if (!covers.size) return;
    if (state.page === 'home' && !state.q && !modal.open && !$('.pages :focus')) {
      const matched = editor.findIndex(([id]) => covers.has(id));
      if (matched >= 0 && !covers.has(editor[state.slide][0])) state.slide = matched;
    }
    renderFeature();
    if (state.view !== 'list') renderContent();
    const active = modal.querySelector('[data-cover-edit]');
    if (modal.open && active) coverDialog(active.dataset.coverEdit);
  });
}
async function storeCover(id, blob) {
  const db = await coverDB;
  if (!db) throw new Error('storage');
  await new Promise((resolve, reject) => {
    const tx = db.transaction('photos', 'readwrite');
    const store = tx.objectStore('photos');
    if (blob) store.put(blob, id);
    else store.delete(id);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
  useCover(id, blob);
}
async function photoBlob(file) {
  if (!file || !file.size || file.size > 15 * 1024 * 1024 || !/^image\/(jpeg|webp|png)$/i.test(file.type)) return null;
  let image;
  try {
    image = await createImageBitmap(file);
    const scale = Math.min(1, 1080 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
  } catch {
    return null;
  } finally {
    image?.close();
  }
}
function coverButton(id) {
  return `<button class="cover-button" data-act="cover" data-id="${e(id)}">${icon('pen-line')}${covers.has(id) ? '换封面' : '配原图'}</button>`;
}
function coverDialog(id, message = '') {
  const work = byKey.get(id);
  if (!work) return;
  show('我的封面', `<section data-cover-edit="${e(id)}">
    <div class="by">${platform(work)} ${e(work.author)}</div><h3>${headline(work)}</h3>
    ${coverImage(work, 'reference')}
    <p>页面优先显示你保存的本机封面；未配置时自动使用站点作品原图。你上传的图片仅保存在当前浏览器，不上传。</p>
    <div class="cover-controls">
      <button class="btn primary" data-act="choose-photo">${covers.has(id) ? '替换图片' : '选择图片'}</button>
      <a class="btn" href="${e(work.url)}" target="_blank" rel="noopener noreferrer">看原作 ${icon('arrow-up-right')}</a>
      ${covers.has(id) ? '<button class="btn" data-act="remove-photo">移除封面</button>' : ''}
    </div>
    <input type="file" id="photo-file" accept="image/jpeg,image/png,image/webp" hidden>
    <small>JPG、PNG 或 WebP，单张不超过 15 MB。</small>
    <h4>已有原站图库？</h4><p>选择 previews 文件夹，按平台和作品编号批量匹配。保留已有封面，优先选用大图。</p>
    <div class="cover-controls"><button class="btn" data-act="choose-folder">导入原站文件夹</button></div>
    <input type="file" id="photo-folder" accept="image/webp" webkitdirectory multiple hidden>
    <p class="cover-status" role="status">${e(message)}</p>
  </section>`);
}
function handleCoverError(event) {
  const image = event.target.closest?.('img[data-work-cover]');
  if (!image || covers.has(image.dataset.workCover)) return;
  const r = byKey.get(image.dataset.workCover);
  if (!r) return;
  failedCovers.add(r.key);
  const fallback = `<span class="card-cover ${r.platform}">${icon(r.platform === 'xhs' ? 'pen-line' : 'music-2')}<em>${e(r.cats[0] || '妆造')}</em></span>`;
  if (image.classList.contains('photo-cover')) image.outerHTML = fallback;
  else if (image.classList.contains('list-photo')) {
    image.outerHTML = icon(r.platform === 'xhs' ? 'pen-line' : 'music-2');
  } else if (image.classList.contains('hero-photo')) {
    image.closest('.hero')?.classList.remove('has-photo');
    image.src = art[image.dataset.art] || art.classic;
    image.alt = '配色示意，非作品原图';
    delete image.dataset.workCover;
  } else image.remove();
}
function matchingPhotos(files) {
  const matches = new Map();
  for (const file of files) {
    const m = /^(douyin|xhs)-([a-zA-Z0-9_-]+)-(sm|full)\.webp$/.exec(file.name);
    if (!m) continue;
    const id = m[1] + ':' + m[2];
    if (!byKey.has(id) || covers.has(id)) continue;
    if (!matches.has(id)) matches.set(id, {});
    matches.get(id)[m[3]] = file;
  }
  return matches;
}
async function updateCovers(mode, files = []) {
  const panel = modal.querySelector('[data-cover-edit]');
  if (coverBusy || !modal.open || !panel) return;
  const id = panel.dataset.coverEdit;
  coverBusy = true;
  let saved = 0, message = '';
  const status = panel.querySelector('.cover-status');
  status.textContent = '正在本机处理…';
  try {
    if (!(await coverDB)) throw new Error('storage');
    if (mode === 'remove') {
      await storeCover(id, null);
      message = '已移除本机封面。';
    } else if (mode === 'folder') {
      const matches = matchingPhotos(files);
      let processed = 0;
      for (const [key, pair] of matches) {
        status.textContent = `正在导入 ${++processed} / ${matches.size}`;
        const blob = await photoBlob(pair.full) || await photoBlob(pair.sm);
        if (!blob) continue;
        await storeCover(key, blob);
        saved++;
      }
      message = matches.size ? `新增 ${saved} 张，${matches.size - saved} 张无法读取。` : '没有匹配到缺少封面的作品，请检查文件夹或已有封面。';
    } else {
      const blob = await photoBlob(files[0]);
      if (blob) {
        await storeCover(id, blob);
        message = '已保存到本机，关闭弹窗即可查看。';
      } else message = '图片无法读取，请选择 15 MB 以内的 JPG、PNG 或 WebP。';
    }
  } catch {
    message = `本机存储不可用或空间不足，${saved ? `已保存 ${saved} 张，` : ''}请检查浏览器设置。`;
  } finally {
    coverBusy = false;
    renderFeature();
    if (state.view !== 'list') renderContent();
    if (panel.isConnected && modal.open) coverDialog(id, message);
    else toast(message);
  }
}
function handleCoverFile(event) {
  const {id, files} = event.target;
  if (!files?.length) return;
  if (id === 'photo-file' || id === 'photo-folder') updateCovers(id === 'photo-file' ? 'single' : 'folder', Array.from(files));
}
function pasteCover(event) {
  if (!modal.open || !modal.querySelector('[data-cover-edit]')) return;
  const image = Array.from(event.clipboardData?.files || []).find(file => file.type.startsWith('image/'));
  if (!image) return;
  event.preventDefault();
  updateCovers('single', [image]);
}
