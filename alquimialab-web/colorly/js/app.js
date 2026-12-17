/* ===== Colorly · Alquimia Lab · app ===== */
(function () {
  'use strict';

  /* ---------- utilidades ---------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TAU = Math.PI * 2;
  const SAMPLE_SRC = window.ColorlySample || { count: 0, draw: function () {}, width: 1200, height: 1600 };
  const SAMPLE_COUNT = SAMPLE_SRC.count || 0;
  if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/pdf.worker.min.js';

  /* ---------- i18n ---------- */
  const I18N = window.COLORLY_I18N || { es: {}, en: {} };
  let lang = 'es';
  (function initLang() {
    try {
      const saved = localStorage.getItem('alquimia-lang');
      if (saved === 'en' || saved === 'es') { lang = saved; return; }
      const nav = (navigator.language || 'es').toLowerCase();
      lang = nav.indexOf('en') === 0 ? 'en' : 'es';
    } catch (e) { /* ignore */ }
  })();
  function t(key, vars) {
    let s = (I18N[lang] && I18N[lang][key]);
    if (s == null) s = (I18N.es && I18N.es[key]);
    if (s == null) s = key;
    if (vars) Object.keys(vars).forEach(k => { s = s.replace('{' + k + '}', vars[k]); });
    return s;
  }

  /* ---------- referencias DOM ---------- */
  const el = {
    toast: $('#toast'),
    viewLibrary: $('#viewLibrary'), viewPages: $('#viewPages'), viewEditor: $('#viewEditor'),
    pdfInput: $('#pdfInput'), dropzone: $('#dropzone'), importProgress: $('#importProgress'),
    importText: $('#importText'), importBar: $('#importBar'),
    booksGrid: $('#booksGrid'), bookCount: $('#bookCount'),
    pagesBack: $('#pagesBack'), pagesTitle: $('#pagesTitle'), pagesSub: $('#pagesSub'), pagesGrid: $('#pagesGrid'),
    editorBack: $('#editorBack'), editorBook: $('#editorBook'), editorPage: $('#editorPage'),
    undoBtn: $('#undoBtn'), redoBtn: $('#redoBtn'), saveState: $('#saveState'),
    stageScroll: $('#stageScroll'), stageInner: $('#stageInner'), paper: $('#paper'),
    colorCanvas: $('#colorCanvas'), liveCanvas: $('#liveCanvas'), lineCanvas: $('#lineCanvas'),
    pageLoading: $('#pageLoading'), zoomOut: $('#zoomOut'), zoomIn: $('#zoomIn'), zoomFit: $('#zoomFit'), zoomLabel: $('#zoomLabel'),
    styleField: $('#styleField'), shapeField: $('#shapeField'), sizeField: $('#sizeField'),
    opacityField: $('#opacityField'), toleranceField: $('#toleranceField'),
    sizeRange: $('#sizeRange'), sizeVal: $('#sizeVal'), sizePreview: $('#sizePreview'),
    opacityRange: $('#opacityRange'), opacityVal: $('#opacityVal'),
    toleranceRange: $('#toleranceRange'), toleranceVal: $('#toleranceVal'),
    colorChip: $('#colorChip'), colorHex: $('#colorHex'), customColorBtn: $('#customColorBtn'),
    paletteGrid: $('#paletteGrid'), recentGrid: $('#recentGrid'), recentWrap: $('#recentWrap'),
    exportBtn: $('#exportBtn'), printBtn: $('#printBtn'), clearBtn: $('#clearBtn'),
    pickerModal: $('#pickerModal'), svCanvas: $('#svCanvas'), hueCanvas: $('#hueCanvas'),
    hexInput: $('#hexInput'), pickerPreview: $('#pickerPreview'), pickerDone: $('#pickerDone'),
    confirmModal: $('#confirmModal'), confirmText: $('#confirmText'), confirmCancel: $('#confirmCancel'), confirmOk: $('#confirmOk'),
    printSheet: $('#printSheet')
  };
  const colorCanvas = el.colorCanvas, liveCanvas = el.liveCanvas, lineCanvas = el.lineCanvas;
  const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
  const liveCtx = liveCanvas.getContext('2d');
  const lineCtx = lineCanvas.getContext('2d', { willReadFrequently: true });

  /* ---------- estado ---------- */
  const state = {
    storedBooks: [],
    artByKey: new Map(),
    view: 'library',
    currentBook: null,
    pageIndex: 0,
    doc: null,
    docBookId: null,
    openToken: 0,
    W: 0, H: 0,
    tool: 'brush',
    style: 'brush',
    shape: 'circle',
    fillShape: false,
    color: '#6463aa',
    recent: [],
    size: 20,
    opacity: 1,
    tolerance: 25,
    zoom: 1,
    fitScale: 1,
    undoStack: [],
    redoStack: [],
    drawing: null,
    lineMask: null,
    hasPaint: false,
    dirty: false,
    saveTimer: null,
    editSeq: 0,
    restoreBusy: false,
    loading: false,
    pickerH: 250, pickerS: 0.6, pickerV: 0.8
  };

  /* ---------- color ---------- */
  const PALETTE = [
    '#6463aa', '#8a87d6', '#b8b4e0', '#e8e6f4', '#ffffff', '#2a2a3e', '#6a6788', '#c9c6d8',
    '#e5484d', '#f2744b', '#f59e0b', '#f2c94c', '#f7e98e', '#b8d96a', '#6fcf97', '#3ecf8e',
    '#56c5d0', '#5bb8f5', '#4f8ef7', '#6c5ce7', '#a55eea', '#e86fb5', '#f7a1c4', '#f9c9b6',
    '#c68b59', '#8a5a3c', '#5c4033', '#9be3c8', '#ffd6a5', '#ffb3c6', '#bde0fe', '#cdb4db'
  ];
  function normalizeHex(v) {
    let s = String(v || '').trim();
    if (s[0] !== '#') s = '#' + s;
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(s)) return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
    return null;
  }
  function hexToRgb(hex) {
    const n = parseInt((normalizeHex(hex) || '#6463aa').slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgbToHex(r, g, b) {
    const h = n => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
    return '#' + h(r) + h(g) + h(b);
  }
  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) {
      if (mx === r) h = ((g - b) / d) % 6;
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h: h, s: mx ? d / mx : 0, v: mx };
  }
  function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360;
    const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
  }
  function hsvToHex(h, s, v) {
    const c = hsvToRgb(h, s, v);
    return rgbToHex(c.r, c.g, c.b);
  }
  function hexToHsv(hex) {
    const c = hexToRgb(hex);
    return rgbToHsv(c.r, c.g, c.b);
  }

  /* ---------- interfaz: idioma ---------- */
  let saveMsgKey = '';
  let closePickerRef = null;

  function applyI18n() {
    $$('[data-i18n]').forEach(n => { n.textContent = t(n.getAttribute('data-i18n')); });
    $$('[data-i18n-title]').forEach(n => { n.title = t(n.getAttribute('data-i18n-title')); });
    $$('[data-i18n-aria]').forEach(n => { n.setAttribute('aria-label', t(n.getAttribute('data-i18n-aria'))); });
    $$('.js-lang').forEach(btn => {
      btn.innerHTML = '<span class="' + (lang === 'es' ? 'on' : '') + '">ES</span><span class="sep">|</span><span class="' + (lang === 'en' ? 'on' : '') + '">EN</span>';
      btn.setAttribute('aria-label', t('langSwitch'));
    });
    document.documentElement.lang = lang;
    refreshDynamicTexts();
  }
  function setLang(next) {
    lang = next === 'en' ? 'en' : 'es';
    try { localStorage.setItem('alquimia-lang', lang); } catch (e) { /* ignore */ }
    applyI18n();
  }
  function refreshDynamicTexts() {
    if (state.view === 'library') renderBooks();
    if (state.view === 'pages' && state.currentBook) {
      el.pagesTitle.textContent = bookName(state.currentBook);
      updatePagesSub();
      renderPagesGrid();
    }
    if (state.view === 'editor' && state.currentBook) {
      el.editorBook.textContent = bookName(state.currentBook);
      el.editorPage.textContent = t('pageOf', { n: state.pageIndex + 1, total: state.currentBook.pageCount });
    }
    if (saveMsgKey) el.saveState.textContent = t(saveMsgKey);
  }

  /* ---------- interfaz: toast y modales ---------- */
  let toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2400);
  }

  let confirmResolve = null;
  function confirmDialog(message) {
    return new Promise(resolve => {
      confirmResolve = resolve;
      el.confirmText.textContent = message;
      el.confirmModal.hidden = false;
      try { el.confirmOk.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    });
  }
  function closeConfirm(result) {
    if (el.confirmModal.hidden) return;
    el.confirmModal.hidden = true;
    if (confirmResolve) { const r = confirmResolve; confirmResolve = null; r(!!result); }
  }

  function setSaveState(key, cls) {
    saveMsgKey = key || '';
    el.saveState.textContent = saveMsgKey ? t(saveMsgKey) : '';
    el.saveState.className = 'save-state' + (cls ? ' ' + cls : '');
  }

  /* ---------- paleta y colores recientes ---------- */
  function buildPalette() {
    el.paletteGrid.innerHTML = '';
    PALETTE.forEach(hex => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch'; b.dataset.color = hex;
      b.style.background = hex; b.title = hex; b.setAttribute('aria-label', hex);
      el.paletteGrid.appendChild(b);
    });
  }
  function renderRecent() {
    el.recentGrid.innerHTML = '';
    if (!state.recent.length) { el.recentWrap.hidden = true; return; }
    el.recentWrap.hidden = false;
    state.recent.forEach(hex => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch'; b.dataset.color = hex;
      b.style.background = hex; b.title = hex; b.setAttribute('aria-label', hex);
      el.recentGrid.appendChild(b);
    });
    updateSwatchSelection();
  }
  function loadRecent() {
    try {
      const raw = JSON.parse(localStorage.getItem('colorly-recent') || '[]');
      if (Array.isArray(raw)) state.recent = raw.map(normalizeHex).filter(Boolean).slice(0, 10);
    } catch (e) { state.recent = []; }
    renderRecent();
  }
  function addRecent(hex) {
    state.recent = [hex].concat(state.recent.filter(c => c !== hex)).slice(0, 10);
    try { localStorage.setItem('colorly-recent', JSON.stringify(state.recent)); } catch (e) { /* ignore */ }
    renderRecent();
  }
  function updateSwatchSelection() {
    $$('.swatch').forEach(s => s.classList.toggle('on', normalizeHex(s.dataset.color) === state.color));
  }
  function updateSizePreview() {
    const dot = clamp(4 + state.size * 0.42, 4, 36);
    el.sizePreview.style.width = dot + 'px';
    el.sizePreview.style.height = dot + 'px';
    el.sizePreview.style.background = state.color;
  }
  function setColor(hex, remember, fromPicker) {
    const n = normalizeHex(hex);
    if (!n) return;
    state.color = n;
    el.colorChip.style.background = n;
    el.colorHex.textContent = n.toUpperCase();
    el.pickerPreview.style.background = n;
    if (remember) addRecent(n);
    updateSwatchSelection();
    updateSizePreview();
    if (pickerOpen && !fromPicker) syncPickerToColor();
  }

  /* ---------- almacenamiento local (IndexedDB) ---------- */
  const DB_NAME = 'colorly-db', DB_VER = 1;
  let dbPromise = null;
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('No IndexedDB')); return; }
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('books')) db.createObjectStore('books', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('pdfs')) db.createObjectStore('pdfs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('art')) db.createObjectStore('art', { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB error'));
    });
    return dbPromise;
  }
  function idb(store, mode, action) {
    return openDB().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = action(tx.objectStore(store));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    }));
  }
  const idbGet = (store, key) => idb(store, 'readonly', s => s.get(key));
  const idbAll = store => idb(store, 'readonly', s => s.getAll());
  const idbPut = (store, val) => idb(store, 'readwrite', s => s.put(val));
  const idbDel = (store, key) => idb(store, 'readwrite', s => s.delete(key));
  async function idbDeleteArtOfBook(bookId) {
    const db = await openDB();
    const arts = await idbAll('art');
    const kill = arts.filter(a => a.bookId === bookId);
    if (!kill.length) return;
    await new Promise((resolve, reject) => {
      const tx = db.transaction('art', 'readwrite');
      const s = tx.objectStore('art');
      kill.forEach(a => s.delete(a.key));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  /* ---------- libros y páginas: utilidades ---------- */
  const artKey = (bookId, page) => bookId + ':' + page;
  function bookName(book) {
    if (!book) return '';
    return book.sample ? t('sampleTitle') : book.name;
  }
  function sampleBook() {
    return {
      id: 'sample', sample: true, name: '', pageCount: SAMPLE_COUNT,
      thumbs: getSampleThumbs(), createdAt: 0
    };
  }
  let sampleThumbsCache = null;
  function getSampleThumbs() {
    if (sampleThumbsCache) return sampleThumbsCache;
    sampleThumbsCache = [];
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const c = document.createElement('canvas');
      c.width = 190; c.height = 253;
      const x = c.getContext('2d');
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, 190, 253);
      x.save();
      x.scale(190 / SAMPLE_SRC.width, 253 / SAMPLE_SRC.height);
      SAMPLE_SRC.draw(x, i);
      x.restore();
      sampleThumbsCache.push(c.toDataURL('image/jpeg', 0.85));
    }
    return sampleThumbsCache;
  }
  function makeSamplePageCanvas(index) {
    const c = document.createElement('canvas');
    c.width = SAMPLE_SRC.width || 1200;
    c.height = SAMPLE_SRC.height || 1600;
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    SAMPLE_SRC.draw(x, index);
    return c;
  }
  function pageThumb(book, i) {
    if (!book) return '';
    if (book.sample) return getSampleThumbs()[i] || '';
    return (book.thumbs && book.thumbs[i]) || '';
  }
  function bookProgress(book) {
    let done = 0;
    state.artByKey.forEach(a => { if (a.bookId === book.id && a.painted) done++; });
    return done;
  }
  function updatePagesSub() {
    const book = state.currentBook;
    if (!book) { el.pagesSub.textContent = ''; return; }
    const done = bookProgress(book);
    el.pagesSub.textContent = t('pageCount', { n: book.pageCount }) + ' · ' + t('paintedCount', { done: done, total: book.pageCount });
  }
  function showView(name) {
    state.view = name;
    el.viewLibrary.classList.toggle('is-active', name === 'library');
    el.viewPages.classList.toggle('is-active', name === 'pages');
    el.viewEditor.classList.toggle('is-active', name === 'editor');
    document.body.classList.toggle('editor-open', name === 'editor');
    if (name !== 'editor') window.scrollTo(0, 0);
  }

  /* ---------- biblioteca ---------- */
  async function loadLibrary() {
    try {
      const stored = await idbAll('books');
      const arts = await idbAll('art');
      state.storedBooks = (stored || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      state.artByKey = new Map((arts || []).map(a => [a.key, a]));
    } catch (e) {
      console.warn('No se pudo cargar la biblioteca', e);
      state.storedBooks = [];
      state.artByKey = new Map();
    }
  }
  function renderBooks() {
    el.booksGrid.innerHTML = '';
    const list = [sampleBook()].concat(state.storedBooks);
    const n = state.storedBooks.length;
    el.bookCount.textContent = n === 1 ? t('bookCountOne') : t('bookCount', { n: n });
    list.forEach(book => el.booksGrid.appendChild(buildBookCard(book)));
  }
  function buildBookCard(book) {
    const card = document.createElement('article');
    card.className = 'book-card';
    const key0 = artKey(book.id, 0);
    const art0 = state.artByKey.get(key0);
    const coverSrc = (art0 && art0.painted && art0.preview) ? art0.preview : pageThumb(book, 0);

    const cover = document.createElement('button');
    cover.type = 'button'; cover.className = 'book-cover'; cover.dataset.openBook = book.id;
    cover.setAttribute('aria-label', bookName(book));
    const img = document.createElement('img');
    img.alt = ''; img.src = coverSrc; img.draggable = false;
    cover.appendChild(img);
    if (book.sample) {
      const badge = document.createElement('span');
      badge.className = 'book-badge'; badge.textContent = t('sampleBadge');
      cover.appendChild(badge);
    }

    const info = document.createElement('div');
    info.className = 'book-info';
    const name = document.createElement('h3');
    name.className = 'book-name'; name.textContent = bookName(book);
    const meta = document.createElement('p');
    meta.className = 'book-meta';
    const done = bookProgress(book);
    meta.textContent = book.sample
      ? t('paintedCount', { done: done, total: book.pageCount })
      : t('pageCount', { n: book.pageCount }) + ' · ' + t('paintedCount', { done: done, total: book.pageCount });
    const progress = document.createElement('div');
    progress.className = 'book-progress';
    const bar = document.createElement('i');
    bar.style.width = (book.pageCount ? Math.round(done / book.pageCount * 100) : 0) + '%';
    progress.appendChild(bar);

    const actions = document.createElement('div');
    actions.className = 'book-actions';
    const openBtn = document.createElement('button');
    openBtn.type = 'button'; openBtn.className = 'btn btn-primary btn-small'; openBtn.dataset.openBook = book.id;
    openBtn.textContent = t('viewPages');
    const delBtn = document.createElement('button');
    delBtn.type = 'button'; delBtn.className = 'btn btn-ghost btn-small btn-icon'; delBtn.dataset.delBook = book.id;
    delBtn.title = t('deleteTitle'); delBtn.setAttribute('aria-label', t('deleteTitle'));
    delBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 12.5h9l1-12.5"/><path d="M10 11v5M14 11v5"/></svg>';
    actions.appendChild(openBtn);
    actions.appendChild(delBtn);

    info.appendChild(name); info.appendChild(meta); info.appendChild(progress); info.appendChild(actions);
    card.appendChild(cover); card.appendChild(info);
    return card;
  }
  function bookById(id) {
    if (id === 'sample') return sampleBook();
    return state.storedBooks.find(b => b.id === id) || null;
  }
  async function deleteBook(book) {
    if (!book) return;
    if (book.sample) {
      const ok = await confirmDialog(t('confirmResetSample'));
      if (!ok) return;
      try { await idbDeleteArtOfBook('sample'); } catch (e) { console.warn(e); }
      state.artByKey.forEach((v, k) => { if (v.bookId === 'sample') state.artByKey.delete(k); });
      renderBooks();
      return;
    }
    const ok = await confirmDialog(t('confirmDeleteBook', { name: book.name }));
    if (!ok) return;
    try {
      await idbDel('books', book.id);
      await idbDel('pdfs', book.id);
      await idbDeleteArtOfBook(book.id);
    } catch (e) { console.warn(e); }
    state.storedBooks = state.storedBooks.filter(b => b.id !== book.id);
    state.artByKey.forEach((v, k) => { if (v.bookId === book.id) state.artByKey.delete(k); });
    if (state.currentBook && state.currentBook.id === book.id) {
      state.currentBook = null;
      await closeDoc();
    }
    renderBooks();
  }

  /* ---------- importar PDF ---------- */
  function showImport(done, total) {
    el.dropzone.hidden = true;
    el.importProgress.hidden = false;
    el.importText.textContent = total ? t('importing') + ' ' + done + '/' + total : t('importing');
    el.importBar.style.width = (total ? Math.round(done / total * 100) : 0) + '%';
  }
  function updateImport(done, total) {
    el.importText.textContent = t('importing') + ' ' + done + '/' + total;
    el.importBar.style.width = (total ? Math.round(done / total * 100) : 0) + '%';
  }
  function hideImport() {
    el.importProgress.hidden = true;
    el.dropzone.hidden = false;
    el.importBar.style.width = '0%';
    el.pdfInput.value = '';
  }
  async function handlePdfFile(file) {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name || '') && file.type !== 'application/pdf') { toast(t('errorPdf')); return; }
    if (!window.pdfjsLib) { toast(t('errorPdf')); return; }
    showImport(0, 0);
    let doc = null;
    try {
      const buf = await file.arrayBuffer();
      doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
      const pageCount = doc.numPages;
      if (!pageCount) throw new Error('PDF vacío');
      const thumbs = [];
      for (let i = 0; i < pageCount; i++) {
        updateImport(i, pageCount);
        const page = await doc.getPage(i + 1);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: 190 / Math.max(1, base.width) });
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
        const x = c.getContext('2d');
        x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: x, viewport: vp }).promise;
        thumbs.push(c.toDataURL('image/jpeg', 0.82));
        await new Promise(r => setTimeout(r, 0));
      }
      updateImport(pageCount, pageCount);
      const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const rawName = (file.name || '').replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim();
      const name = (rawName || t('myBooks')).slice(0, 120);
      const book = { id: id, name: name, pageCount: pageCount, createdAt: Date.now(), thumbs: thumbs };
      try {
        await idbPut('books', book);
        await idbPut('pdfs', { id: id, data: file });
      } catch (e) {
        console.warn('No se pudo guardar el PDF', e);
        toast(t('errorPdf'));
        hideImport();
        try { await doc.destroy(); } catch (err) { /* ignore */ }
        return;
      }
      try { await doc.destroy(); } catch (err) { /* ignore */ }
      state.storedBooks.unshift(book);
      hideImport();
      toast(t('bookAdded', { n: pageCount }));
      renderBooks();
      openPages(book);
    } catch (e) {
      console.warn('PDF error', e);
      if (doc) { try { await doc.destroy(); } catch (err) { /* ignore */ } }
      hideImport();
      toast(t('errorPdf'));
    }
  }

  /* ---------- páginas de un libro ---------- */
  async function closeDoc() {
    if (state.doc) { try { await state.doc.destroy(); } catch (e) { /* ignore */ } }
    state.doc = null; state.docBookId = null;
  }
  async function getBookDoc(book) {
    if (state.doc && state.docBookId === book.id) return state.doc;
    await closeDoc();
    if (book.sample) { state.docBookId = book.id; return null; }
    const rec = await idbGet('pdfs', book.id);
    if (!rec || !rec.data) throw new Error('PDF no encontrado');
    const buf = await rec.data.arrayBuffer();
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
    state.doc = doc; state.docBookId = book.id;
    return doc;
  }
  async function openPages(book) {
    state.currentBook = book;
    el.pagesTitle.textContent = bookName(book);
    updatePagesSub();
    renderPagesGrid();
    showView('pages');
    try { await getBookDoc(book); } catch (e) { console.warn('No se pudo abrir el PDF', e); }
  }
  function renderPagesGrid() {
    const book = state.currentBook;
    if (!book) return;
    el.pagesGrid.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (let i = 0; i < book.pageCount; i++) {
      const key = artKey(book.id, i);
      const art = state.artByKey.get(key);
      const painted = !!(art && art.painted);
      const src = painted && art.preview ? art.preview : pageThumb(book, i);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'page-item'; btn.dataset.page = i;
      btn.setAttribute('aria-label', t('pageN', { n: i + 1 }) + (painted ? ' · ' + t('paintedTag') : ''));
      const img = document.createElement('img');
      img.alt = ''; img.loading = 'lazy'; img.draggable = false; img.src = src || '';
      const num = document.createElement('span');
      num.className = 'page-num'; num.textContent = t('pageN', { n: i + 1 });
      btn.appendChild(img); btn.appendChild(num);
      if (painted) {
        const tag = document.createElement('span');
        tag.className = 'page-painted'; tag.textContent = '✓ ' + t('paintedTag');
        btn.appendChild(tag);
      }
      frag.appendChild(btn);
    }
    el.pagesGrid.appendChild(frag);
  }

  /* ---------- editor: abrir página y montar capas ---------- */
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('imagen'));
      img.src = src;
    });
  }
  function fitPaper() {
    if (state.view !== 'editor' || !state.W) return;
    const r = el.stageScroll.getBoundingClientRect();
    const pad = getComputedStyle(el.stageInner);
    const padX = (parseFloat(pad.paddingLeft) || 0) + (parseFloat(pad.paddingRight) || 0);
    const padY = (parseFloat(pad.paddingTop) || 0) + (parseFloat(pad.paddingBottom) || 0);
    const availW = r.width - padX, availH = r.height - padY;
    if (availW <= 0 || availH <= 0) return;
    state.fitScale = Math.min(availW / state.W, availH / state.H);
    applyZoom();
  }
  function applyZoom() {
    if (!state.W) return;
    const s = state.fitScale * state.zoom;
    el.paper.style.width = Math.max(1, Math.round(state.W * s)) + 'px';
    el.paper.style.height = Math.max(1, Math.round(state.H * s)) + 'px';
    el.zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
  }
  function setZoom(z) {
    state.zoom = clamp(z, 0.5, 4);
    applyZoom();
  }

  async function openEditor(book, index) {
    const token = ++state.openToken;
    state.currentBook = book;
    state.pageIndex = index;
    state.loading = true;
    state.drawing = null;
    resetPinch();
    state.undoStack.length = 0;
    state.redoStack.length = 0;
    state.dirty = false;
    clearTimeout(state.saveTimer); state.saveTimer = null;
    state.zoom = 1;
    el.editorBook.textContent = bookName(book);
    el.editorPage.textContent = t('pageOf', { n: index + 1, total: book.pageCount });
    setSaveState('');
    updateHistoryButtons();
    el.pageLoading.hidden = false;
    showView('editor');
    try {
      const doc = await getBookDoc(book);
      let baseCanvas;
      if (book.sample) {
        baseCanvas = makeSamplePageCanvas(index);
      } else {
        const page = await doc.getPage(index + 1);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(1400 / base.width, 2000 / base.height);
        const vp = page.getViewport({ scale: scale });
        baseCanvas = document.createElement('canvas');
        baseCanvas.width = Math.max(1, Math.round(vp.width));
        baseCanvas.height = Math.max(1, Math.round(vp.height));
        const x = baseCanvas.getContext('2d');
        x.fillStyle = '#ffffff'; x.fillRect(0, 0, baseCanvas.width, baseCanvas.height);
        await page.render({ canvasContext: x, viewport: vp }).promise;
      }
      if (token !== state.openToken || state.view !== 'editor') return;
      await setupEditorCanvas(baseCanvas);
      if (token !== state.openToken) return;
      fitPaper();
    } catch (e) {
      console.warn('No se pudo abrir la página', e);
      if (token !== state.openToken) return;
      toast(t('errorPdf'));
      showView('pages');
    } finally {
      if (token === state.openToken) { state.loading = false; el.pageLoading.hidden = true; }
    }
  }

  async function setupEditorCanvas(baseCanvas) {
    const W = baseCanvas.width, H = baseCanvas.height;
    state.W = W; state.H = H;
    [colorCanvas, liveCanvas, lineCanvas].forEach(c => { c.width = W; c.height = H; });
    const src = baseCanvas.getContext('2d').getImageData(0, 0, W, H).data;
    const out = lineCtx.createImageData(W, H);
    const od = out.data;
    const mask = new Uint8Array(W * H);
    const total = W * H;
    for (let i = 0, p = 0; i < total; i++, p += 4) {
      const luma = (src[p] * 299 + src[p + 1] * 587 + src[p + 2] * 114) / 1000;
      let a = 255 - luma;
      if (a < 8) a = 0;
      od[p] = 27; od[p + 1] = 27; od[p + 2] = 48; od[p + 3] = a;
      mask[i] = a;
    }
    lineCtx.putImageData(out, 0, 0);
    state.lineMask = mask;
    colorCtx.clearRect(0, 0, W, H);
    liveCtx.clearRect(0, 0, W, H);
    state.hasPaint = false;
    state.zoom = 1;
    const key = artKey(state.currentBook.id, state.pageIndex);
    let art = state.artByKey.get(key);
    if (!art) {
      try { art = await idbGet('art', key); if (art) state.artByKey.set(key, art); } catch (e) { /* ignore */ }
    }
    if (art && art.painted && art.png) {
      try {
        const img = await loadImage(art.png);
        colorCtx.clearRect(0, 0, W, H);
        colorCtx.drawImage(img, 0, 0, W, H);
        state.hasPaint = true;
      } catch (e) { console.warn('No se pudo cargar lo pintado', e); }
    }
    applyZoom();
  }

  /* ---------- pinceles ---------- */
  const STYLE_CFG = {
    pencil:      { spacing: 0.28, pressure: 0.50, mult: 1.00 },
    marker:      { spacing: 0.22, pressure: 0.15, mult: 1.25 },
    brush:       { spacing: 0.20, pressure: 0.65, mult: 1.00 },
    soft:        { spacing: 0.18, pressure: 0.40, mult: 1.15 },
    watercolor:  { spacing: 0.34, pressure: 0.35, mult: 1.35 },
    crayon:      { spacing: 0.42, pressure: 0.25, mult: 1.05 },
    calligraphy: { spacing: 0.16, pressure: 0.00, mult: 1.25 }
  };
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let tt = Math.imul(a ^ (a >>> 15), 1 | a);
      tt = (tt + Math.imul(tt ^ (tt >>> 7), 61 | tt)) ^ tt;
      return ((tt ^ (tt >>> 14)) >>> 0) / 4294967296;
    };
  }
  function getBrushPx() {
    return Math.max(1.5, state.size * (state.W / 1000) * 1.6);
  }
  function pressureScale(cfg, p) {
    return 1 + cfg.pressure * ((p == null ? 0.5 : p) - 0.5) * 0.9;
  }
  function dab(ctx, style, x, y, r, rng, color, op) {
    if (r <= 0.1) return;
    const A = (a) => { ctx.globalAlpha = a * (op == null ? 1 : op); };
    ctx.save();
    ctx.fillStyle = color;
    switch (style) {
      case 'pencil':
        A(0.94);
        ctx.beginPath(); ctx.arc(x, y, Math.max(0.6, r * 0.9), 0, TAU); ctx.fill();
        break;
      case 'marker':
        A(0.66);
        ctx.beginPath(); ctx.arc(x, y, Math.max(0.7, r * 1.05), 0, TAU); ctx.fill();
        break;
      case 'soft':
        A(0.045);
        ctx.beginPath(); ctx.arc(x, y, r * 1.7, 0, TAU); ctx.fill();
        A(0.06);
        ctx.beginPath(); ctx.arc(x, y, r * 1.1, 0, TAU); ctx.fill();
        A(0.085);
        ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0, TAU); ctx.fill();
        break;
      case 'watercolor':
        A(0.085);
        ctx.beginPath(); ctx.arc(x + (rng() - 0.5) * r * 0.9, y + (rng() - 0.5) * r * 0.9, r * (0.55 + rng() * 0.4), 0, TAU); ctx.fill();
        A(0.06);
        ctx.beginPath(); ctx.arc(x + (rng() - 0.5) * r * 1.2, y + (rng() - 0.5) * r * 1.2, r * (0.35 + rng() * 0.45), 0, TAU); ctx.fill();
        A(0.05);
        ctx.beginPath(); ctx.arc(x + (rng() - 0.5) * r * 0.6, y + (rng() - 0.5) * r * 0.6, r * (0.7 + rng() * 0.3), 0, TAU); ctx.fill();
        break;
      case 'crayon': {
        const dots = Math.max(6, Math.round(r * 1.3));
        for (let i = 0; i < dots; i++) {
          const a = rng() * TAU, d = Math.sqrt(rng()) * r * 1.02;
          A(0.22 + rng() * 0.38);
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(0.55, r * (0.09 + rng() * 0.14)), 0, TAU);
          ctx.fill();
        }
        break;
      }
      case 'calligraphy':
        ctx.translate(x, y); ctx.rotate(-0.62);
        A(1);
        ctx.beginPath(); ctx.ellipse(0, 0, Math.max(0.6, r * 1.1), Math.max(0.35, r * 0.3), 0, 0, TAU); ctx.fill();
        break;
      default:
        A(0.22); ctx.beginPath(); ctx.arc(x, y, r * 1.08, 0, TAU); ctx.fill();
        A(0.38); ctx.beginPath(); ctx.arc(x, y, r * 0.82, 0, TAU); ctx.fill();
        A(1); ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, r * 0.58), 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function strokeSegment(ctx, style, from, to, rng, color, op) {
    const cfg = STYLE_CFG[style] || STYLE_CFG.brush;
    const px = getBrushPx();
    const dx = to.x - from.x, dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    const pFrom = from.pressure == null ? 0.5 : from.pressure;
    const pTo = to.pressure == null ? 0.5 : to.pressure;
    const pAvg = (pFrom + pTo) / 2;
    const rAvg = Math.max(0.4, px / 2 * cfg.mult * pressureScale(cfg, pAvg));
    if (dist < 0.01) {
      dab(ctx, style, to.x, to.y, rAvg, rng, color, op);
      return;
    }
    const spacing = Math.max(0.8, rAvg * cfg.spacing);
    const steps = Math.max(1, Math.ceil(dist / spacing));
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const p = pFrom + (pTo - pFrom) * k;
      const r = Math.max(0.4, px / 2 * cfg.mult * pressureScale(cfg, p));
      dab(ctx, style, from.x + dx * k, from.y + dy * k, r, rng, color, op);
    }
  }

  /* ---------- formas ---------- */
  function traceShape(ctx, shape, x0, y0, x1, y1) {
    const left = Math.min(x0, x1), top = Math.min(y0, y1);
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    ctx.beginPath();
    switch (shape) {
      case 'rect':
        if (ctx.roundRect) ctx.roundRect(left, top, w, h, Math.min(w, h) * 0.06);
        else ctx.rect(left, top, w, h);
        break;
      case 'circle':
        ctx.arc(cx, cy, Math.max(0.01, Math.min(w, h) / 2), 0, TAU);
        break;
      case 'ellipse':
        ctx.ellipse(cx, cy, Math.max(0.01, w / 2), Math.max(0.01, h / 2), 0, 0, TAU);
        break;
      case 'triangle':
        ctx.moveTo(cx, top); ctx.lineTo(left + w, top + h); ctx.lineTo(left, top + h); ctx.closePath();
        break;
      case 'star':
        for (let i = 0; i < 10; i++) {
          const ang = -Math.PI / 2 + i * Math.PI / 5;
          const rr = i % 2 ? 0.42 : 1;
          const px = cx + Math.cos(ang) * (w / 2) * rr, py = cy + Math.sin(ang) * (h / 2) * rr;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      case 'heart': {
        const pts = 64;
        for (let i = 0; i <= pts; i++) {
          const a = (i / pts) * TAU;
          const hx = 16 * Math.pow(Math.sin(a), 3);
          const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
          const px = cx + (hx / 32) * w;
          const py = cy + ((hy - 2.5) / 30) * h;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }
      case 'diamond':
        ctx.moveTo(cx, top); ctx.lineTo(left + w, cy); ctx.lineTo(cx, top + h); ctx.lineTo(left, cy); ctx.closePath();
        break;
      case 'arrow': {
        const st = top + h * 0.32, sb = top + h * 0.68, hx = left + w * 0.62;
        ctx.moveTo(left, st); ctx.lineTo(hx, st); ctx.lineTo(hx, top);
        ctx.lineTo(left + w, cy); ctx.lineTo(hx, top + h); ctx.lineTo(hx, sb); ctx.lineTo(left, sb); ctx.closePath();
        break;
      }
      default:
        ctx.arc(cx, cy, Math.max(0.01, Math.min(w, h) / 2), 0, TAU);
    }
  }
  function drawShapePreview() {
    const d = state.drawing;
    if (!d || d.kind !== 'shape') return;
    liveCtx.clearRect(0, 0, state.W, state.H);
    const dist = Math.hypot(d.last.x - d.start.x, d.last.y - d.start.y);
    if (dist < 1.5 && state.tool === 'shapes') return;
    liveCtx.save();
    liveCtx.globalAlpha = state.opacity;
    if (state.tool === 'line') {
      if (dist < 0.5) { liveCtx.restore(); return; }
      const rng = mulberry32(d.seed);
      strokeSegment(liveCtx, state.style, d.start, d.start, rng, state.color, state.opacity);
      strokeSegment(liveCtx, state.style, d.start, d.last, rng, state.color, state.opacity);
    } else {
      traceShape(liveCtx, state.shape, d.start.x, d.start.y, d.last.x, d.last.y);
      if (state.fillShape) {
        liveCtx.fillStyle = state.color;
        liveCtx.fill();
      } else {
        liveCtx.strokeStyle = state.color;
        liveCtx.lineJoin = 'round'; liveCtx.lineCap = 'round';
        liveCtx.lineWidth = Math.max(1, getBrushPx() * 0.85);
        liveCtx.stroke();
      }
    }
    liveCtx.restore();
  }

  /* ---------- puntero y trazos ---------- */
  function getPos(e) {
    const r = el.paper.getBoundingClientRect();
    const pointerType = e.pointerType || 'mouse';
    const pressure = (pointerType === 'pen' && e.pressure > 0) ? e.pressure : 0.5;
    return {
      x: (e.clientX - r.left) / Math.max(1, r.width) * state.W,
      y: (e.clientY - r.top) / Math.max(1, r.height) * state.H,
      pressure: pressure
    };
  }
  function commitLive() {
    colorCtx.save();
    colorCtx.globalAlpha = 1;
    colorCtx.globalCompositeOperation = 'source-over';
    colorCtx.drawImage(liveCanvas, 0, 0);
    colorCtx.restore();
    liveCtx.clearRect(0, 0, state.W, state.H);
    state.hasPaint = true;
  }
  function eraseSegment(from, to) {
    const px = getBrushPx();
    colorCtx.save();
    colorCtx.globalCompositeOperation = 'destination-out';
    colorCtx.strokeStyle = 'rgba(0,0,0,1)';
    colorCtx.fillStyle = 'rgba(0,0,0,1)';
    colorCtx.lineWidth = Math.max(2, px * 0.85);
    colorCtx.lineCap = 'round'; colorCtx.lineJoin = 'round';
    colorCtx.beginPath();
    colorCtx.moveTo(from.x, from.y);
    colorCtx.lineTo(to.x, to.y);
    colorCtx.stroke();
    if (Math.hypot(to.x - from.x, to.y - from.y) < 0.01) {
      colorCtx.beginPath();
      colorCtx.arc(to.x, to.y, Math.max(1, px * 0.42), 0, TAU);
      colorCtx.fill();
    }
    colorCtx.restore();
  }
  function pickColorAt(x, y) {
    const px = Math.floor(x), py = Math.floor(y);
    if (px < 0 || py < 0 || px >= state.W || py >= state.H) return;
    const d = colorCtx.getImageData(px, py, 1, 1).data;
    if (d[3] < 12) return;
    setColor(rgbToHex(d[0], d[1], d[2]), true);
  }

  /* ---------- zoom con dos dedos (pinch) ---------- */
  const pinchPts = {};
  let pinch = null;
  let pinchLock = false;

  function resetPinch() {
    Object.keys(pinchPts).forEach(k => { delete pinchPts[k]; });
    pinch = null;
    pinchLock = false;
  }
  function cancelActiveStroke() {
    const d = state.drawing;
    if (!d) return;
    state.drawing = null;
    liveCtx.clearRect(0, 0, state.W, state.H);
    if (d.kind === 'eraser') {
      if (state.undoStack.length) undo();
    } else {
      state.undoStack.pop();
      updateHistoryButtons();
    }
  }
  function pinchIds() { return Object.keys(pinchPts); }
  function pinchDist() {
    const ids = pinchIds();
    if (ids.length < 2) return 0;
    const a = pinchPts[ids[0]], b = pinchPts[ids[1]];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  function pinchMid() {
    const ids = pinchIds();
    const a = pinchPts[ids[0]], b = pinchPts[ids[1]];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  function startPinch() {
    if (state.view !== 'editor' || !state.W || state.loading || state.restoreBusy) return;
    cancelActiveStroke();
    pinchLock = true;
    const dist = pinchDist();
    if (dist < 8) { pinch = null; return; }
    const mid = pinchMid();
    const r = el.paper.getBoundingClientRect();
    pinch = {
      dist: dist,
      zoom: state.zoom,
      rx: (mid.x - r.left) / Math.max(1, r.width),
      ry: (mid.y - r.top) / Math.max(1, r.height)
    };
  }
  function updatePinchPreview() {
    if (!pinch || !state.W) return;
    const dist = pinchDist();
    if (dist < 8) return;
    const mid = pinchMid();
    const z = clamp(pinch.zoom * (dist / pinch.dist), 0.5, 4);
    if (Math.abs(z - state.zoom) < 0.001) return;
    state.zoom = z;
    applyZoom();
    const r = el.paper.getBoundingClientRect();
    const px = r.left + pinch.rx * r.width;
    const py = r.top + pinch.ry * r.height;
    el.stageScroll.scrollLeft += (px - mid.x);
    el.stageScroll.scrollTop += (py - mid.y);
  }
  function endPinchPointer(e) {
    if (e.pointerType !== 'touch' || !pinchPts[e.pointerId]) return false;
    delete pinchPts[e.pointerId];
    if (pinch) {
      pinch = null;
      try { el.paper.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (!pinchIds().length) pinchLock = false;
      return true;
    }
    if (!pinchIds().length) pinchLock = false;
    return false;
  }

  function onPointerDown(e) {
    if (state.view !== 'editor' || state.loading || state.restoreBusy || !state.W) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'touch') {
      pinchPts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (pinchIds().length >= 2) {
        e.preventDefault();
        try { el.paper.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        startPinch();
        return;
      }
      if (pinchLock) { e.preventDefault(); return; }
    }
    if (state.drawing) return;
    e.preventDefault();
    const pos = getPos(e);
    if (state.tool === 'picker') { pickColorAt(pos.x, pos.y); return; }
    if (state.tool === 'bucket') { bucketFill(Math.floor(pos.x), Math.floor(pos.y)); return; }
    try { el.paper.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (state.tool === 'eraser') {
      pushUndo();
      state.drawing = { kind: 'eraser', last: pos, pointerId: e.pointerId };
      eraseSegment(pos, pos);
      return;
    }
    if (state.tool === 'brush') {
      pushUndo();
      liveCtx.clearRect(0, 0, state.W, state.H);
      const rng = mulberry32(((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 1e9)) >>> 0);
      state.drawing = { kind: 'stroke', last: pos, rng: rng, pointerId: e.pointerId };
      liveCtx.save();
      strokeSegment(liveCtx, state.style, pos, pos, rng, state.color, state.opacity);
      liveCtx.restore();
      return;
    }
    if (state.tool === 'line' || state.tool === 'shapes') {
      pushUndo();
      liveCtx.clearRect(0, 0, state.W, state.H);
      state.drawing = {
        kind: 'shape', start: pos, last: pos, pointerId: e.pointerId,
        seed: (((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 1e9)) >>> 0)
      };
    }
  }
  function onPointerMove(e) {
    if (e.pointerType === 'touch' && pinchPts[e.pointerId]) {
      pinchPts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (pinch) { e.preventDefault(); updatePinchPreview(); return; }
      if (pinchLock) { e.preventDefault(); return; }
    }
    const d = state.drawing;
    if (!d) return;
    e.preventDefault();
    let evs = null;
    try { if (typeof e.getCoalescedEvents === 'function') evs = e.getCoalescedEvents(); } catch (err) { evs = null; }
    if (!evs || !evs.length) evs = [e];
    for (let i = 0; i < evs.length; i++) {
      const ev = evs[i];
      const pos = getPos(ev);
      if (!ev.pointerType && e.pointerType) pos.pressure = e.pressure > 0 && e.pointerType === 'pen' ? e.pressure : 0.5;
      if (d.kind === 'stroke') {
        liveCtx.save();
        strokeSegment(liveCtx, state.style, d.last, pos, d.rng, state.color, state.opacity);
        liveCtx.restore();
        d.last = pos;
      } else if (d.kind === 'shape') {
        d.last = pos;
        drawShapePreview();
      } else if (d.kind === 'eraser') {
        eraseSegment(d.last, pos);
        d.last = pos;
      }
    }
  }
  function onPointerUp(e) {
    if (endPinchPointer(e)) return;
    const d = state.drawing;
    if (!d) return;
    state.drawing = null;
    try { el.paper.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (d.kind === 'stroke') {
      commitLive();
      state.hasPaint = true;
      updateHistoryButtons();
      scheduleSave();
    } else if (d.kind === 'shape') {
      const moved = Math.hypot(d.last.x - d.start.x, d.last.y - d.start.y) >= 1.5 || state.tool === 'line';
      const distLine = Math.hypot(d.last.x - d.start.x, d.last.y - d.start.y);
      if (moved && (state.tool === 'shapes' || distLine >= 0.5)) {
        drawShapePreview();
        commitLive();
        state.hasPaint = true;
        updateHistoryButtons();
        scheduleSave();
      } else {
        liveCtx.clearRect(0, 0, state.W, state.H);
        state.undoStack.pop();
        updateHistoryButtons();
      }
    } else if (d.kind === 'eraser') {
      colorCtx.globalCompositeOperation = 'source-over';
      updateHistoryButtons();
      scheduleSave();
    }
  }

  /* ---------- balde de pintura ---------- */
  function bucketFill(sx, sy) {
    const W = state.W, H = state.H;
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
    const mask = state.lineMask;
    if (!mask) return;
    const startIdx = sy * W + sx;
    if (mask[startIdx] > 20) return;
    const img = colorCtx.getImageData(0, 0, W, H);
    const d = img.data;
    const sp = startIdx * 4;
    const sr = d[sp], sg = d[sp + 1], sb = d[sp + 2], sa = d[sp + 3];
    const fill = hexToRgb(state.color);
    const fr = fill.r, fg = fill.g, fb = fill.b;
    if (sr === fr && sg === fg && sb === fb && sa === 255) return;
    pushUndo();
    const tol = (state.tolerance / 100) * 360;
    const tol2 = tol * tol;
    const visited = new Uint8Array(W * H);
    const stack = new Int32Array(W * H);
    let top = 0;
    function matches(i) {
      const p = i * 4;
      const dr = d[p] - sr, dg = d[p + 1] - sg, db = d[p + 2] - sb, da = (d[p + 3] - sa) * 0.6;
      return (dr * dr + dg * dg + db * db + da * da) <= tol2;
    }
    visited[startIdx] = 1;
    stack[top++] = startIdx;
    const total = W * H;
    while (top > 0) {
      const i = stack[--top];
      const p = i * 4;
      d[p] = fr; d[p + 1] = fg; d[p + 2] = fb; d[p + 3] = 255;
      const x = i % W;
      if (x < W - 1) {
        const n = i + 1;
        if (!visited[n] && mask[n] <= 20 && matches(n)) { visited[n] = 1; stack[top++] = n; }
      }
      if (x > 0) {
        const n = i - 1;
        if (!visited[n] && mask[n] <= 20 && matches(n)) { visited[n] = 1; stack[top++] = n; }
      }
      if (i + W < total) {
        const n = i + W;
        if (!visited[n] && mask[n] <= 20 && matches(n)) { visited[n] = 1; stack[top++] = n; }
      }
      if (i - W >= 0) {
        const n = i - W;
        if (!visited[n] && mask[n] <= 20 && matches(n)) { visited[n] = 1; stack[top++] = n; }
      }
    }
    colorCtx.putImageData(img, 0, 0);
    state.hasPaint = true;
    updateHistoryButtons();
    scheduleSave();
  }

  /* ---------- historial ---------- */
  function updateHistoryButtons() {
    el.undoBtn.disabled = !state.undoStack.length || state.restoreBusy;
    el.redoBtn.disabled = !state.redoStack.length || state.restoreBusy;
  }
  function pushUndo() {
    if (!state.W) return;
    try {
      state.undoStack.push(colorCanvas.toDataURL('image/png'));
      if (state.undoStack.length > 24) state.undoStack.shift();
    } catch (e) { /* ignore */ }
    state.redoStack.length = 0;
    updateHistoryButtons();
  }
  function detectPaint() {
    if (!state.W) return false;
    try {
      const img = colorCtx.getImageData(0, 0, state.W, state.H);
      const d = img.data;
      for (let p = 3; p < d.length; p += 4) { if (d[p] > 8) return true; }
    } catch (e) { /* ignore */ }
    return false;
  }
  async function restoreFrom(dataUrl) {
    const img = await loadImage(dataUrl);
    colorCtx.clearRect(0, 0, state.W, state.H);
    colorCtx.drawImage(img, 0, 0, state.W, state.H);
    state.hasPaint = detectPaint();
    updateHistoryButtons();
    scheduleSave();
  }
  async function undo() {
    if (state.restoreBusy || !state.undoStack.length) return;
    state.restoreBusy = true; updateHistoryButtons();
    try {
      const cur = colorCanvas.toDataURL('image/png');
      const prev = state.undoStack.pop();
      state.redoStack.push(cur);
      await restoreFrom(prev);
    } catch (e) { console.warn(e); }
    state.restoreBusy = false; updateHistoryButtons();
  }
  async function redo() {
    if (state.restoreBusy || !state.redoStack.length) return;
    state.restoreBusy = true; updateHistoryButtons();
    try {
      const cur = colorCanvas.toDataURL('image/png');
      const next = state.redoStack.pop();
      state.undoStack.push(cur);
      await restoreFrom(next);
    } catch (e) { console.warn(e); }
    state.restoreBusy = false; updateHistoryButtons();
  }
  async function clearColor() {
    if (!state.W || !state.hasPaint) return;
    const ok = await confirmDialog(t('confirmClear'));
    if (!ok) return;
    pushUndo();
    colorCtx.clearRect(0, 0, state.W, state.H);
    liveCtx.clearRect(0, 0, state.W, state.H);
    state.hasPaint = false;
    updateHistoryButtons();
    scheduleSave();
  }

  /* ---------- guardado, exportar e imprimir ---------- */
  function scheduleSave() {
    state.dirty = true;
    state.editSeq++;
    setSaveState('saving', 'busy');
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => { saveNow(); }, 450);
  }
  function makePreview(targetW) {
    const W = state.W, H = state.H;
    const ratio = targetW / Math.max(1, W);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * ratio));
    c.height = Math.max(1, Math.round(H * ratio));
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(colorCanvas, 0, 0, c.width, c.height);
    x.drawImage(lineCanvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.84);
  }
  function composeFull() {
    const c = document.createElement('canvas');
    c.width = state.W; c.height = state.H;
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(colorCanvas, 0, 0);
    x.drawImage(lineCanvas, 0, 0);
    return c;
  }
  async function saveNow() {
    clearTimeout(state.saveTimer); state.saveTimer = null;
    if (state.view !== 'editor' || !state.currentBook || !state.W) return;
    const book = state.currentBook, page = state.pageIndex, seq = state.editSeq;
    const key = artKey(book.id, page);
    state.hasPaint = detectPaint();
    try {
      if (!state.hasPaint) {
        await idbDel('art', key);
        state.artByKey.delete(key);
      } else {
        const preview = makePreview(360);
        const png = colorCanvas.toDataURL('image/png');
        const rec = { key: key, bookId: book.id, page: page, png: png, preview: preview, painted: true, updatedAt: Date.now() };
        await idbPut('art', rec);
        state.artByKey.set(key, rec);
      }
      if (state.currentBook === book && state.pageIndex === page && seq === state.editSeq) {
        state.dirty = false;
        setSaveState('saved');
      }
    } catch (e) {
      console.warn('No se pudo guardar', e);
      if (state.currentBook === book && state.pageIndex === page) setSaveState('saveError', 'warn');
    }
  }
  function exportPng() {
    if (!state.W || !state.currentBook) return;
    try {
      const c = composeFull();
      const name = (bookName(state.currentBook) || 'Colorly').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 50) || 'Colorly';
      const filename = name + ' - ' + t('pageN', { n: state.pageIndex + 1 }) + '.png';
      const href = c.toDataURL('image/png');
      if (window.ColorlyAndroid && typeof window.ColorlyAndroid.savePng === 'function') {
        window.ColorlyAndroid.savePng(filename, href);
        toast(t('exported'));
        return;
      }
      const a = document.createElement('a');
      a.download = filename;
      a.href = href;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(t('exported'));
    } catch (e) { console.warn(e); }
  }
  function printPage() {
    if (!state.W) return;
    try {
      const url = composeFull().toDataURL('image/jpeg', 0.92);
      el.printSheet.innerHTML = '';
      const img = document.createElement('img');
      img.src = url; img.alt = '';
      el.printSheet.appendChild(img);
      const after = () => {
        el.printSheet.innerHTML = '';
        window.removeEventListener('afterprint', after);
      };
      window.addEventListener('afterprint', after);
      setTimeout(() => {
        try { window.print(); } catch (e) { /* ignore */ }
      }, 80);
    } catch (e) { console.warn(e); }
  }
  async function editorBack() {
    try {
      if (state.dirty) {
        clearTimeout(state.saveTimer); state.saveTimer = null;
        await saveNow();
      }
    } catch (e) { /* ignore */ }
    state.openToken++;
    state.drawing = null;
    resetPinch();
    state.loading = false;
    el.pageLoading.hidden = true;
    if (state.W) liveCtx.clearRect(0, 0, state.W, state.H);
    const book = state.currentBook;
    if (book) {
      el.pagesTitle.textContent = bookName(book);
      updatePagesSub();
      renderPagesGrid();
    }
    showView('pages');
  }

  /* ---------- selector de color (HSV) ---------- */
  let pickerOpen = false;
  let svDrag = false, hueDrag = false;
  function canvasPos(canvas, e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / Math.max(1, r.width) * canvas.width,
      y: (e.clientY - r.top) / Math.max(1, r.height) * canvas.height
    };
  }
  function drawHueStrip() {
    const c = el.hueCanvas, x = c.getContext('2d'), w = c.width, h = c.height;
    const g = x.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, 'hsl(' + (i * 60) + ',100%,50%)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    const mx = clamp(state.pickerH / 360, 0, 1) * w;
    x.beginPath(); x.arc(mx, h / 2, h / 2 - 2, 0, TAU);
    x.fillStyle = hsvToHex(state.pickerH, 1, 1); x.fill();
    x.lineWidth = 2.5; x.strokeStyle = '#ffffff'; x.stroke();
    x.lineWidth = 1; x.strokeStyle = 'rgba(30,28,60,.5)'; x.stroke();
  }
  function drawSv() {
    const c = el.svCanvas, x = c.getContext('2d'), w = c.width, h = c.height;
    x.fillStyle = hsvToHex(state.pickerH, 1, 1);
    x.fillRect(0, 0, w, h);
    let g = x.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    const mx = state.pickerS * w, my = (1 - state.pickerV) * h;
    x.beginPath(); x.arc(mx, my, 7, 0, TAU);
    x.lineWidth = 2.5; x.strokeStyle = '#ffffff'; x.stroke();
    x.lineWidth = 1.2; x.strokeStyle = 'rgba(30,28,60,.7)'; x.stroke();
  }
  function syncPickerToColor() {
    if (!pickerOpen) return;
    const hsv = hexToHsv(state.color);
    if (hsv.s > 0.001 && hsv.v > 0.001) state.pickerH = hsv.h;
    state.pickerS = hsv.s; state.pickerV = hsv.v;
    drawSv();
    if (document.activeElement !== el.hexInput) el.hexInput.value = state.color.toUpperCase();
    el.pickerPreview.style.background = state.color;
  }
  function openPicker() {
    pickerOpen = true;
    const hsv = hexToHsv(state.color);
    state.pickerH = hsv.h; state.pickerS = hsv.s; state.pickerV = hsv.v;
    drawHueStrip(); drawSv();
    el.hexInput.value = state.color.toUpperCase();
    el.pickerPreview.style.background = state.color;
    el.pickerModal.hidden = false;
    setTimeout(() => {
      try { el.hexInput.focus({ preventScroll: true }); el.hexInput.select(); } catch (e) { /* ignore */ }
    }, 40);
  }
  function closePicker() {
    if (!pickerOpen) return;
    pickerOpen = false;
    el.pickerModal.hidden = true;
    addRecent(state.color);
  }
  function applySvFromEvent(e) {
    const p = canvasPos(el.svCanvas, e);
    state.pickerS = clamp(p.x / el.svCanvas.width, 0, 1);
    state.pickerV = clamp(1 - p.y / el.svCanvas.height, 0, 1);
    const hex = hsvToHex(state.pickerH, state.pickerS, state.pickerV);
    setColor(hex, false, true);
    el.hexInput.value = hex.toUpperCase();
    drawSv();
  }
  function applyHueFromEvent(e) {
    const p = canvasPos(el.hueCanvas, e);
    state.pickerH = clamp(p.x / el.hueCanvas.width, 0, 1) * 360;
    if (state.pickerS < 0.05) state.pickerS = 0.8;
    if (state.pickerV < 0.05) state.pickerV = 0.8;
    const hex = hsvToHex(state.pickerH, state.pickerS, state.pickerV);
    setColor(hex, false, true);
    el.hexInput.value = hex.toUpperCase();
    drawHueStrip(); drawSv();
  }

  /* ---------- controles de herramientas ---------- */
  function setTool(tool) {
    state.tool = tool;
    $$('.tool-btn').forEach(b => b.classList.toggle('on', b.dataset.tool === tool));
    const brushLike = tool === 'brush' || tool === 'line';
    el.styleField.hidden = !brushLike;
    el.shapeField.hidden = tool !== 'shapes';
    el.sizeField.hidden = !(tool === 'brush' || tool === 'line' || tool === 'shapes' || tool === 'eraser');
    el.opacityField.hidden = !(tool === 'brush' || tool === 'line' || tool === 'shapes');
    el.toleranceField.hidden = tool !== 'bucket';
    el.paper.style.cursor = tool === 'picker' ? 'copy' : (tool === 'eraser' ? 'cell' : 'crosshair');
  }
  function updateSizeUI() {
    el.sizeRange.value = String(state.size);
    el.sizeVal.textContent = String(state.size);
    updateSizePreview();
  }
  function initPicker() {
    const sv = el.svCanvas, hue = el.hueCanvas;
    sv.addEventListener('pointerdown', e => {
      e.preventDefault();
      svDrag = true;
      try { sv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      applySvFromEvent(e);
    });
    sv.addEventListener('pointermove', e => { if (svDrag) { e.preventDefault(); applySvFromEvent(e); } });
    const endSv = e => { svDrag = false; try { sv.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ } };
    sv.addEventListener('pointerup', endSv);
    sv.addEventListener('pointercancel', endSv);
    hue.addEventListener('pointerdown', e => {
      e.preventDefault();
      hueDrag = true;
      try { hue.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      applyHueFromEvent(e);
    });
    hue.addEventListener('pointermove', e => { if (hueDrag) { e.preventDefault(); applyHueFromEvent(e); } });
    const endHue = e => { hueDrag = false; try { hue.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ } };
    hue.addEventListener('pointerup', endHue);
    hue.addEventListener('pointercancel', endHue);
    el.hexInput.addEventListener('input', () => {
      const n = normalizeHex(el.hexInput.value);
      if (n) { setColor(n, false, false); }
    });
    el.hexInput.addEventListener('change', () => {
      const n = normalizeHex(el.hexInput.value);
      if (n) setColor(n, false, false); else el.hexInput.value = state.color.toUpperCase();
      el.hexInput.value = state.color.toUpperCase();
    });
    el.hexInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); const n = normalizeHex(el.hexInput.value); if (n) setColor(n, false, false); el.hexInput.blur(); }
    });
    el.pickerDone.addEventListener('click', closePicker);
    el.pickerModal.addEventListener('pointerdown', e => { if (e.target === el.pickerModal) closePicker(); });
  }

  /* ---------- eventos ---------- */
  function bindEvents() {
    $$('.js-lang').forEach(btn => btn.addEventListener('click', () => setLang(lang === 'es' ? 'en' : 'es')));

    el.booksGrid.addEventListener('click', e => {
      const openEl = e.target.closest('[data-open-book]');
      if (openEl) { const b = bookById(openEl.dataset.openBook); if (b) openPages(b); return; }
      const delEl = e.target.closest('[data-del-book]');
      if (delEl) { const b = bookById(delEl.dataset.delBook); if (b) deleteBook(b); }
    });
    el.pagesGrid.addEventListener('click', e => {
      const item = e.target.closest('.page-item');
      if (item && state.currentBook) openEditor(state.currentBook, parseInt(item.dataset.page, 10) || 0);
    });
    el.pagesBack.addEventListener('click', () => { showView('library'); renderBooks(); });
    el.editorBack.addEventListener('click', editorBack);

    el.dropzone.addEventListener('click', () => el.pdfInput.click());
    el.pdfInput.addEventListener('change', () => { const f = el.pdfInput.files && el.pdfInput.files[0]; if (f) handlePdfFile(f); });
    ['dragenter', 'dragover'].forEach(ev => el.dropzone.addEventListener(ev, e => {
      e.preventDefault(); e.stopPropagation(); el.dropzone.classList.add('drag');
    }));
    ['dragleave', 'dragend'].forEach(ev => el.dropzone.addEventListener(ev, e => {
      e.preventDefault(); el.dropzone.classList.remove('drag');
    }));
    document.addEventListener('dragover', e => { if (state.view === 'library') e.preventDefault(); });
    document.addEventListener('drop', e => {
      if (state.view !== 'library') return;
      e.preventDefault();
      el.dropzone.classList.remove('drag');
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) handlePdfFile(files[0]);
    });

    el.undoBtn.addEventListener('click', undo);
    el.redoBtn.addEventListener('click', redo);
    el.zoomIn.addEventListener('click', () => setZoom(state.zoom * 1.25));
    el.zoomOut.addEventListener('click', () => setZoom(state.zoom / 1.25));
    el.zoomFit.addEventListener('click', () => { state.zoom = 1; fitPaper(); });
    el.exportBtn.addEventListener('click', exportPng);
    el.printBtn.addEventListener('click', printPage);
    el.clearBtn.addEventListener('click', clearColor);

    el.paper.addEventListener('pointerdown', onPointerDown);
    el.paper.addEventListener('pointermove', onPointerMove);
    el.paper.addEventListener('pointerup', onPointerUp);
    el.paper.addEventListener('pointercancel', onPointerUp);
    el.paper.addEventListener('lostpointercapture', e => { if (state.drawing) onPointerUp(e); });

    /* zoom con Ctrl + rueda del ratón (escritorio) */
    el.stageScroll.addEventListener('wheel', e => {
      if (!(e.ctrlKey || e.metaKey) || state.view !== 'editor' || !state.W) return;
      e.preventDefault();
      const r = el.paper.getBoundingClientRect();
      const rx = (e.clientX - r.left) / Math.max(1, r.width);
      const ry = (e.clientY - r.top) / Math.max(1, r.height);
      state.zoom = clamp(state.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), 0.5, 4);
      applyZoom();
      const r2 = el.paper.getBoundingClientRect();
      el.stageScroll.scrollLeft += (r2.left + rx * r2.width) - e.clientX;
      el.stageScroll.scrollTop += (r2.top + ry * r2.height) - e.clientY;
    }, { passive: false });

    $$('.tool-btn').forEach(btn => btn.addEventListener('click', () => setTool(btn.dataset.tool)));
    $$('.chip[data-style]').forEach(btn => btn.addEventListener('click', () => {
      state.style = btn.dataset.style;
      $$('.chip[data-style]').forEach(b => b.classList.toggle('on', b === btn));
    }));
    $$('.shape-btn').forEach(btn => btn.addEventListener('click', () => {
      state.shape = btn.dataset.shape;
      $$('.shape-btn').forEach(b => b.classList.toggle('on', b === btn));
    }));
    $$('.seg-btn').forEach(btn => btn.addEventListener('click', () => {
      state.fillShape = btn.dataset.fill === '1';
      $$('.seg-btn').forEach(b => b.classList.toggle('on', b === btn));
    }));

    el.sizeRange.addEventListener('input', () => {
      state.size = clamp(parseInt(el.sizeRange.value, 10) || 1, 1, 100);
      updateSizeUI();
    });
    el.opacityRange.addEventListener('input', () => {
      const v = clamp(parseInt(el.opacityRange.value, 10) || 100, 10, 100);
      state.opacity = v / 100;
      el.opacityVal.textContent = v + '%';
    });
    el.toleranceRange.addEventListener('input', () => {
      state.tolerance = clamp(parseInt(el.toleranceRange.value, 10) || 0, 0, 100);
      el.toleranceVal.textContent = String(state.tolerance);
    });

    const onSwatch = e => {
      const sw = e.target.closest('.swatch');
      if (sw && sw.dataset.color) setColor(sw.dataset.color, true);
    };
    el.paletteGrid.addEventListener('click', onSwatch);
    el.recentGrid.addEventListener('click', onSwatch);
    el.colorChip.addEventListener('click', openPicker);
    el.customColorBtn.addEventListener('click', openPicker);

    el.confirmOk.addEventListener('click', () => closeConfirm(true));
    el.confirmCancel.addEventListener('click', () => closeConfirm(false));
    el.confirmModal.addEventListener('pointerdown', e => { if (e.target === el.confirmModal) closeConfirm(false); });

    document.addEventListener('keydown', e => {
      if (!el.pickerModal.hidden) {
        if (e.key === 'Escape') { e.preventDefault(); closePicker(); }
        return;
      }
      if (!el.confirmModal.hidden) {
        if (e.key === 'Escape') { e.preventDefault(); closeConfirm(false); }
        else if (e.key === 'Enter') { e.preventDefault(); closeConfirm(true); }
        return;
      }
      if (state.view !== 'editor') return;
      const tg = e.target;
      const typing = tg && (tg.tagName === 'TEXTAREA' || (tg.tagName === 'INPUT' && tg.type !== 'range' && tg.type !== 'checkbox'));
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
        if (k === 'y') { e.preventDefault(); redo(); return; }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'b') setTool('brush');
      else if (k === 'l') setTool('line');
      else if (k === 's') setTool('shapes');
      else if (k === 'g' || k === 'f') setTool('bucket');
      else if (k === 'e') setTool('eraser');
      else if (k === 'i') setTool('picker');
      else if (e.key === '[') { state.size = clamp(state.size - (state.size > 20 ? 5 : 1), 1, 100); updateSizeUI(); }
      else if (e.key === ']') { state.size = clamp(state.size + (state.size >= 20 ? 5 : 1), 1, 100); updateSizeUI(); }
    });

    if ('ResizeObserver' in window) {
      try { new ResizeObserver(() => { if (state.view === 'editor') fitPaper(); }).observe(el.stageScroll); } catch (e) { /* ignore */ }
    }
    window.addEventListener('resize', () => { if (state.view === 'editor') fitPaper(); });
    const flush = () => {
      if (state.view === 'editor' && state.currentBook && state.W) {
        clearTimeout(state.saveTimer); state.saveTimer = null;
        try { saveNow(); } catch (e) { /* ignore */ }
      }
    };
    window.ColorlyFlush = flush;
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  }

  /* ---------- botón atrás de Android ---------- */
  window.ColorlyBack = function () {
    if (!el.pickerModal.hidden) { closePicker(); return true; }
    if (!el.confirmModal.hidden) { closeConfirm(false); return true; }
    if (state.view === 'editor') { editorBack(); return true; }
    if (state.view === 'pages') { showView('library'); renderBooks(); return true; }
    return false;
  };

  /* ---------- inicio ---------- */
  function registerSW() {
    if (window.COLORLY_NO_SW) return;
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    try {
      navigator.serviceWorker.register('sw.js').catch(() => { /* ignore */ });
    } catch (e) { /* ignore */ }
  }
  async function init() {
    buildPalette();
    loadRecent();
    initPicker();
    setColor(state.color, false);
    updateSizeUI();
    await loadLibrary();
    getSampleThumbs();
    bindEvents();
    applyI18n();
    showView('library');
    setTool('brush');
    registerSW();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
