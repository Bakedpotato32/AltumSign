import './style.css';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { createPhotoEditor } from './photoEditor.js';
import { createSignEditor } from './signEditor.js';
import { initLiquidSelects, refreshLiquidSelects } from './liquidSelect.js';
import { refreshIcons } from './icons.js';
import heic2any from 'heic2any';
import { exportCanvasWithTarget, dataUrlBytes } from './exporters.js';
import { addExportHistory, saveDraft, loadDraft } from './storage.js';
import { createHistoryModal, createPrintModal } from './proTools.js';
import { createUpdater, APP_VERSION, APP_BUILD } from './updater.js';

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

const previewStage = $('previewStage');
const compressedImg = $('compressedImg');
const previewTag = $('previewTag');
const compareBtn = $('compareBtn');
const statusStrip = $('statusStrip');
const humanStatus = $('humanStatus');

const haptic = (ms = 8) => {
  if (navigator.vibrate) navigator.vibrate(ms);
};

// --- Splash Screen ---
const splash = $('splash');
const hideSplash = () => splash.classList.add('hide');
splash.addEventListener('click', hideSplash);
setTimeout(hideSplash, 1550);

// --- Light Frost Primary + Animated Theme Switch ---
function applyTheme(theme, animate = false) {
  if (animate) {
    document.documentElement.classList.add('theme-animating');
    setTimeout(() => document.documentElement.classList.remove('theme-animating'), 480);
  }
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('altumsign_theme_v2', theme);
}
applyTheme(localStorage.getItem('altumsign_theme_v2') || 'light', false);

$('themeToggle').addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'light' ? 'dark' : 'light';
  haptic(10);
  applyTheme(next, true);
  showToast(next === 'light' ? 'Light Frost Mode' : 'Dark Frost Mode');
});

// --- Simple / Pro Mode Toggle ---
const spBtn = $('simpleProToggle');
function applyProMode(isPro) {
  document.body.classList.toggle('pro-mode', isPro);
  spBtn.innerHTML = isPro ? '<i data-lucide="sparkles" class="lc-ic sm"></i> Pro' : 'Simple';
  refreshIcons(spBtn);
  localStorage.setItem('altumsign_pro_mode', isPro ? '1' : '0');
}
applyProMode(localStorage.getItem('altumsign_pro_mode') === '1');
spBtn.addEventListener('click', () => {
  const next = !document.body.classList.contains('pro-mode');
  haptic(8);
  applyProMode(next);
  showToast(next ? 'Pro Controls Unlocked' : 'Calm Simple Mode');
});

initLiquidSelects();
refreshIcons();

// --- App State ---
let rawPhotoImg = null;
let photoImg = null;
let rawSignImg = null;
let signImg = null;
let mergeMode = 'vertical';
let activePresetLabel = 'UP Scholarship';
let studentCounter = parseInt(localStorage.getItem('altumsign_counter') || '1', 10) || 1;
let holdingOriginal = false;
let lastExportUrl = '';
let lastPreviewUrl = '';
let lastEffectiveMime = 'image/jpeg';
let lastExportKB = 0;
let rafId = null;
let compressTimer = null;

// --- Smart Student Auto-Naming ---
function updateAutoFileName() {
  if (!$('autoName').checked) return;
  const name = $('studentName').value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const roll = $('studentRoll').value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const num = String(studentCounter).padStart(2, '0');
  const parts = [];
  if (name) parts.push(name);
  if (roll) parts.push(roll);
  if (!name && !roll) parts.push('student');
  parts.push(num);
  $('fileName').value = parts.join('_');
}

$('studentName').addEventListener('input', updateAutoFileName);
$('studentRoll').addEventListener('input', updateAutoFileName);
$('autoName').addEventListener('change', () => { haptic(6); updateAutoFileName(); });
updateAutoFileName();

// --- Swipeable Liquid Glass Bottom Sheet ---
const sheetBackdrop = $('sheetBackdrop');
const sheetDrawer = $('sheetDrawer');
const sheetGrab = $('sheetGrab');
const sheetTitle = $('sheetTitle');
let activeSheet = null;

function openSheet(name, title) {
  haptic(7);
  if (activeSheet === name && sheetDrawer.classList.contains('open')) {
    closeSheet();
    return;
  }
  activeSheet = name;
  sheetTitle.textContent = title;
  document.querySelectorAll('.sheet-body .panel').forEach((p) => p.classList.remove('active'));
  $('tab-' + name).classList.add('active');
  document.querySelectorAll('.dock-tool').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.sheet === name);
  });
  sheetDrawer.style.transform = '';
  sheetBackdrop.classList.add('open');
  sheetDrawer.classList.add('open');
}

function closeSheet() {
  activeSheet = null;
  sheetDrawer.style.transform = '';
  sheetBackdrop.classList.remove('open');
  sheetDrawer.classList.remove('open');
  document.querySelectorAll('.dock-tool').forEach((btn) => btn.classList.remove('active'));
}

document.querySelectorAll('.dock-tool').forEach((btn) => {
  btn.addEventListener('click', () => openSheet(btn.dataset.sheet, btn.dataset.title));
});
$('sheetClose').addEventListener('click', closeSheet);
sheetBackdrop.addEventListener('click', closeSheet);

let sheetDragY = 0;
let sheetDragging = false;
sheetGrab.addEventListener('pointerdown', (e) => {
  if (e.target.closest('#sheetClose')) return;
  sheetDragging = true;
  sheetDragY = e.clientY;
  sheetDrawer.classList.add('dragging');
  sheetGrab.setPointerCapture(e.pointerId);
});
sheetGrab.addEventListener('pointermove', (e) => {
  if (!sheetDragging) return;
  const dy = Math.max(0, e.clientY - sheetDragY);
  sheetDrawer.style.transform = `translateY(${dy}px)`;
});
function endSheetDrag(e) {
  if (!sheetDragging) return;
  sheetDragging = false;
  sheetDrawer.classList.remove('dragging');
  if (e.clientY - sheetDragY > 85) { haptic(6); closeSheet(); }
  else { sheetDrawer.style.transform = ''; }
}
sheetGrab.addEventListener('pointerup', endSheetDrag);
sheetGrab.addEventListener('pointercancel', endSheetDrag);

// --- Draggable Before / After Compression Wipe ---
const wipeToggleBtn = $('wipeToggleBtn');
const wipeLine = $('wipeLine');
const wipeKnob = $('wipeKnob');
const wipeTagRight = $('wipeTagRight');
let wipeActive = false;
let wipePct = 50;
let wipeDragging = false;

function applyWipeVisual() {
  if (wipeActive) {
    wipeLine.classList.add('active');
    wipeTagRight.classList.add('active');
    wipeLine.style.left = wipePct + '%';
    compressedImg.style.clipPath = `inset(0 0 0 ${wipePct}%)`;
    compressedImg.classList.toggle('visible', !!lastPreviewUrl);
    previewTag.textContent = 'ORIGINAL';
    previewTag.classList.add('orig');
  } else {
    wipeLine.classList.remove('active');
    wipeTagRight.classList.remove('active');
    compressedImg.style.clipPath = '';
    if (!holdingOriginal) {
      previewTag.textContent = 'COMPRESSED';
      previewTag.classList.remove('orig');
    }
  }
}

wipeToggleBtn.addEventListener('click', () => {
  wipeActive = !wipeActive;
  haptic(8);
  wipeToggleBtn.classList.toggle('holding', wipeActive);
  applyWipeVisual();
  showToast(wipeActive ? 'Drag divider to compare quality' : 'Wipe Compare OFF');
});

wipeKnob.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  wipeDragging = true;
  wipeKnob.setPointerCapture(e.pointerId);
});
wipeKnob.addEventListener('pointermove', (e) => {
  if (!wipeDragging) return;
  e.stopPropagation();
  const rect = previewStage.getBoundingClientRect();
  wipePct = Math.max(4, Math.min(96, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
  applyWipeVisual();
});
const endWipe = (e) => { if (wipeDragging) { e.stopPropagation(); wipeDragging = false; } };
wipeKnob.addEventListener('pointerup', endWipe);
wipeKnob.addEventListener('pointercancel', endWipe);

// --- Hold to Compare Original vs Compressed ---
function setCompareState(isOriginal) {
  holdingOriginal = isOriginal;
  compareBtn.classList.toggle('holding', isOriginal);
  compressedImg.classList.toggle('visible', !isOriginal && !!lastPreviewUrl);
  previewTag.textContent = isOriginal ? 'ORIGINAL' : 'COMPRESSED';
  previewTag.classList.toggle('orig', isOriginal);
}
compareBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); haptic(6); setCompareState(true); });
['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => compareBtn.addEventListener(ev, () => setCompareState(false)));

// --- Region Geometry Helper ---
function getLayoutRegions() {
  const { W, H } = getPixelDimensions();
  const split = parseInt($('splitRatio').value, 10) / 100;
  const showLabel = $('showLabel').checked;

  if (mergeMode === 'vertical') {
    const labelH = showLabel ? Math.round(H * 0.095) : 0;
    const photoH = Math.round((H - labelH) * split);
    const signY = photoH + labelH;
    return {
      W, H,
      photo: { x: 0, y: 0, w: W, h: photoH },
      label: showLabel ? { x: 0, y: photoH, w: W, h: labelH } : null,
      sign: { x: 0, y: signY, w: W, h: H - signY }
    };
  }
  if (mergeMode === 'horizontal') {
    const photoW = Math.round(W * split);
    const labelH = showLabel ? Math.round(H * 0.14) : 0;
    return {
      W, H,
      photo: { x: 0, y: 0, w: photoW, h: H - labelH },
      label: showLabel ? { x: 0, y: H - labelH, w: photoW, h: labelH } : null,
      sign: { x: photoW, y: 0, w: W - photoW, h: H }
    };
  }
  if (mergeMode === 'photo') {
    const labelH = showLabel ? Math.round(H * 0.11) : 0;
    return {
      W, H,
      photo: { x: 0, y: 0, w: W, h: H - labelH },
      label: showLabel ? { x: 0, y: H - labelH, w: W, h: labelH } : null,
      sign: null
    };
  }
  return { W, H, photo: null, label: null, sign: { x: 0, y: 0, w: W, h: H } };
}

function getSlotAspect(type) {
  const r = getLayoutRegions();
  if (type === 'photo' && r.photo) return r.photo.w / Math.max(10, r.photo.h);
  if (type === 'sign' && r.sign) return Math.max(10, r.sign.w - 8) / Math.max(10, r.sign.h - 8);
  return 1;
}

// --- Photo & Signature Editors ---
const photoEditor = createPhotoEditor((editedImg) => {
  photoImg = editedImg;
  $('pZoom').value = 1; $('pX').value = 0; $('pY').value = 0; $('pRot').value = 0; $('pBright').value = 100;
  scheduleRender(true);
  showToast('Photo applied');
}, showToast);

const photoHead = document.querySelector('#tab-photo .panel-head');
const resetPhotoBtn = $('resetPhoto');
const photoBtnGroup = document.createElement('div');
photoBtnGroup.className = 'head-btn-group';
const editPhotoBtn = document.createElement('button');
editPhotoBtn.className = 'mini-btn';
editPhotoBtn.innerHTML = '<i data-lucide="crop" class="lc-ic sm"></i> Crop & Edit';
editPhotoBtn.addEventListener('click', () => {
  if (!rawPhotoImg) { showToast('Pick a photo first'); return; }
  closeSheet();
  photoEditor.open(rawPhotoImg, true, getSlotAspect('photo'));
});
photoBtnGroup.appendChild(editPhotoBtn);
photoBtnGroup.appendChild(resetPhotoBtn);
photoHead.appendChild(photoBtnGroup);
refreshIcons(photoBtnGroup);

const signEditor = createSignEditor((editedSign) => {
  signImg = editedSign;
  $('sClean').checked = false;
  $('sZoom').value = 1; $('sX').value = 0; $('sY').value = 0; $('sRot').value = 0;
  scheduleRender(true);
  showToast('Signature applied');
}, showToast);

const signHead = document.querySelector('#tab-sign .panel-head');
const resetSignBtn = $('resetSign');
const signBtnGroup = document.createElement('div');
signBtnGroup.className = 'head-btn-group';
const drawSignBtn = document.createElement('button');
drawSignBtn.className = 'mini-btn';
drawSignBtn.innerHTML = '<i data-lucide="pencil" class="lc-ic sm"></i> Draw';
drawSignBtn.addEventListener('click', () => { closeSheet(); signEditor.openDraw(); });
const editSignBtn = document.createElement('button');
editSignBtn.className = 'mini-btn';
editSignBtn.innerHTML = '<i data-lucide="sliders" class="lc-ic sm"></i> Studio';
editSignBtn.addEventListener('click', () => {
  closeSheet();
  if (!rawSignImg) { signEditor.openDraw(); return; }
  signEditor.openImage(rawSignImg, true, getSlotAspect('sign'));
});
signBtnGroup.appendChild(drawSignBtn);
signBtnGroup.appendChild(editSignBtn);
signBtnGroup.appendChild(resetSignBtn);
signHead.appendChild(signBtnGroup);
refreshIcons(signBtnGroup);

// ================= DIRECT TOUCH & PINCH ON HERO PREVIEW =================
const heroPtrs = new Map();
let heroTarget = null;
let heroStartPt = { x: 0, y: 0 };
let heroStartVals = { x: 0, y: 0, zoom: 1 };
let heroPinchDist = 0;
let heroMoved = false;
let heroLastTap = { time: 0, target: null };

function hitTestHero(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const r = getLayoutRegions();
  const cx = ((clientX - rect.left) / rect.width) * r.W;
  const cy = ((clientY - rect.top) / rect.height) * r.H;
  if (r.photo && cx >= r.photo.x && cx <= r.photo.x + r.photo.w && cy >= r.photo.y && cy <= r.photo.y + r.photo.h) return 'photo';
  if (r.sign && cx >= r.sign.x && cx <= r.sign.x + r.sign.w && cy >= r.sign.y && cy <= r.sign.y + r.sign.h) return 'sign';
  return null;
}

previewStage.addEventListener('pointerdown', (e) => {
  if (e.target.closest('#wipeKnob')) return;
  e.preventDefault();
  previewStage.setPointerCapture(e.pointerId);
  heroPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (heroPtrs.size === 1) {
    heroTarget = hitTestHero(e.clientX, e.clientY);
    heroMoved = false;
    heroStartPt = { x: e.clientX, y: e.clientY };
    if (heroTarget === 'photo') {
      heroStartVals = { x: parseInt($('pX').value, 10), y: parseInt($('pY').value, 10), zoom: parseFloat($('pZoom').value) };
    } else if (heroTarget === 'sign') {
      heroStartVals = { x: parseInt($('sX').value, 10), y: parseInt($('sY').value, 10), zoom: parseFloat($('sZoom').value) };
    }
    if ((heroTarget === 'photo' && photoImg) || (heroTarget === 'sign' && signImg)) {
      previewStage.classList.add('touching');
    }
  } else if (heroPtrs.size === 2 && heroTarget) {
    const pts = Array.from(heroPtrs.values());
    heroPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
    heroStartVals.zoom = parseFloat($(heroTarget === 'photo' ? 'pZoom' : 'sZoom').value);
    heroMoved = true;
  }
});

previewStage.addEventListener('pointermove', (e) => {
  if (!heroPtrs.has(e.pointerId) || !heroTarget) return;
  heroPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });

  const hasImg = heroTarget === 'photo' ? !!photoImg : !!signImg;
  if (!hasImg) return;

  if (heroPtrs.size >= 2) {
    const pts = Array.from(heroPtrs.values());
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
    const nextZoom = Math.min(3, Math.max(0.4, heroStartVals.zoom * (dist / heroPinchDist)));
    $(heroTarget === 'photo' ? 'pZoom' : 'sZoom').value = nextZoom.toFixed(2);
    scheduleRender(false);
    return;
  }

  const dx = e.clientX - heroStartPt.x;
  const dy = e.clientY - heroStartPt.y;
  if (Math.hypot(dx, dy) > 5) heroMoved = true;
  if (!heroMoved) return;

  const rect = canvas.getBoundingClientRect();
  const r = getLayoutRegions();
  const scaleX = r.W / Math.max(1, rect.width);
  const scaleY = r.H / Math.max(1, rect.height);

  if (heroTarget === 'photo') {
    $('pX').value = Math.max(-150, Math.min(150, Math.round(heroStartVals.x + dx * scaleX)));
    $('pY').value = Math.max(-150, Math.min(150, Math.round(heroStartVals.y + dy * scaleY)));
  } else {
    $('sX').value = Math.max(-150, Math.min(150, Math.round(heroStartVals.x + dx * scaleX)));
    $('sY').value = Math.max(-100, Math.min(100, Math.round(heroStartVals.y + dy * scaleY)));
  }
  scheduleRender(false);
});

function endHeroPointer(e) {
  heroPtrs.delete(e.pointerId);
  if (heroPtrs.size === 0) {
    previewStage.classList.remove('touching');
    if (!heroMoved && heroTarget) {
      if (heroTarget === 'photo' && !photoImg) {
        haptic(8); $('photoInput').click();
      } else if (heroTarget === 'sign' && !signImg) {
        haptic(8); $('signInput').click();
      } else {
        const now = Date.now();
        if (heroLastTap.target === heroTarget && now - heroLastTap.time < 300) {
          heroLastTap = { time: 0, target: null };
          haptic(10);
          if (heroTarget === 'photo' && rawPhotoImg) photoEditor.open(rawPhotoImg, true, getSlotAspect('photo'));
          else if (heroTarget === 'sign') {
            if (rawSignImg) signEditor.openImage(rawSignImg, true, getSlotAspect('sign'));
            else signEditor.openDraw();
          }
        } else {
          heroLastTap = { time: now, target: heroTarget };
        }
      }
    } else if (heroMoved) {
      scheduleRender(true);
    }
    heroTarget = null;
  }
}
previewStage.addEventListener('pointerup', endHeroPointer);
previewStage.addEventListener('pointercancel', endHeroPointer);

// --- 4 Merge Modes ---
function setMergeMode(mode, autoAdjustSize = true) {
  mergeMode = mode;
  document.querySelectorAll('#mergeModeRow .mode-chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.mode === mode);
  });

  const splitCtrl = $('splitControl');
  const splitLabel = $('splitLabel');
  if (mode === 'vertical') {
    splitCtrl.style.display = 'block';
    splitLabel.textContent = 'Photo Height Split';
    if (autoAdjustSize && $('sizeUnit').value === 'px') { $('outW').value = 300; $('outH').value = 390; }
  } else if (mode === 'horizontal') {
    splitCtrl.style.display = 'block';
    splitLabel.textContent = 'Photo Width Split';
    $('splitRatio').value = 55;
    if (autoAdjustSize && $('sizeUnit').value === 'px') { $('outW').value = 500; $('outH').value = 260; }
  } else if (mode === 'photo') {
    splitCtrl.style.display = 'none';
    if (autoAdjustSize && $('sizeUnit').value === 'px') { $('outW').value = 300; $('outH').value = 380; }
  } else if (mode === 'sign') {
    splitCtrl.style.display = 'none';
    if (autoAdjustSize && $('sizeUnit').value === 'px') { $('outW').value = 360; $('outH').value = 140; }
  }
  scheduleRender(true);
}

document.querySelectorAll('#mergeModeRow .mode-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    haptic(8);
    setMergeMode(chip.dataset.mode, true);
    showToast(`Mode: ${chip.textContent.trim()}`);
  });
});

// --- Quick Next-Student Button ---
$('nextStudentBtn').addEventListener('click', () => {
  haptic(12);
  rawPhotoImg = null; photoImg = null; rawSignImg = null; signImg = null;
  $('pZoom').value = 1; $('pX').value = 0; $('pY').value = 0; $('pRot').value = 0; $('pBright').value = 100;
  $('sZoom').value = 1; $('sX').value = 0; $('sY').value = 0; $('sRot').value = 0;
  $('studentName').value = '';
  $('studentRoll').value = '';
  studentCounter++;
  localStorage.setItem('altumsign_counter', String(studentCounter));
  updateAutoFileName();
  scheduleRender(true);
  showToast(`Ready for Student #${studentCounter}`);
});

// ================= INSTANT NATIVE CAMERA + FAST HEIC LOADER =================
const loadingOverlay = $('loadingOverlay');
const loadingText = $('loadingText');

function setLoading(show, text = 'Loading photo...') {
  if (!loadingOverlay) return;
  loadingText.textContent = text;
  loadingOverlay.classList.toggle('show', show);
  if (show) void loadingOverlay.offsetHeight;
}

function yieldFrame(ms = 35) {
  return new Promise((r) => setTimeout(r, ms));
}

async function decodeBlobToImage(blob) {
  const MAX_DIM = 1800;

  function renderToImg(source, w, h) {
    return new Promise((resolve) => {
      const scale = Math.min(1, MAX_DIM / Math.max(w, h));
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));
      const off = document.createElement('canvas');
      off.width = tw; off.height = th;
      const octx = off.getContext('2d');
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, tw, th);
      octx.drawImage(source, 0, 0, tw, th);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = off.toDataURL('image/jpeg', 0.93);
    });
  }

  if (window.createImageBitmap) {
    try {
      const bmp = await createImageBitmap(blob);
      const img = await renderToImg(bmp, bmp.width, bmp.height);
      bmp.close();
      if (img) return img;
    } catch {
      // Fall through to ObjectURL
    }
  }

  return new Promise((resolve) => {
    const objUrl = URL.createObjectURL(blob);
    const raw = new Image();
    raw.onload = async () => {
      const img = await renderToImg(raw, raw.naturalWidth || raw.width, raw.naturalHeight || raw.height);
      URL.revokeObjectURL(objUrl);
      resolve(img);
    };
    raw.onerror = () => { URL.revokeObjectURL(objUrl); resolve(null); };
    raw.src = objUrl;
  });
}

async function loadImage(file, cb) {
  if (!file) return;
  setLoading(true, 'Opening photo...');
  await yieldFrame(25);

  try {
    // 1. Always try fast native hardware decode FIRST (~50ms)
    let img = await decodeBlobToImage(file);

    // 2. Only fall back to software HEIC conversion if browser could not decode natively
    if (!img) {
      setLoading(true, 'Converting HEIC camera photo...');
      await yieldFrame(40);
      try {
        const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.85 });
        const jpegBlob = Array.isArray(converted) ? converted[0] : converted;
        img = await decodeBlobToImage(jpegBlob);
      } catch (err) {
        setLoading(false);
        showToast(`Could not decode photo: ${err?.message || 'unsupported format'}`);
        return;
      }
    }

    setLoading(false);
    await yieldFrame(30); // Let WebView flush compositor before opening Studio modal

    if (img) {
      cb(img);
    } else {
      const ext = (file.name || 'file').split('.').pop();
      showToast(`Unsupported format (.${ext})`);
    }
  } catch {
    setLoading(false);
    showToast('Failed to open photo');
  }
}

// Instant Native Hardware Picker inside Compiled Android APK (<0.3s even for 50MP HEIC)
async function pickNativeImage(source, cb) {
  try {
    const photo = await Camera.getPhoto({
      quality: 92,
      width: 1800,
      height: 1800,
      correctOrientation: true,
      allowEditing: false,
      resultType: CameraResultType.DataUrl,
      source
    });
    if (!photo || !photo.dataUrl) return;
    setLoading(true, 'Opening photo...');
    const img = new Image();
    img.onload = async () => {
      setLoading(false);
      await yieldFrame(25);
      cb(img);
    };
    img.onerror = () => { setLoading(false); showToast('Could not open photo'); };
    img.src = photo.dataUrl;
  } catch (err) {
    setLoading(false);
    if (err && !String(err.message || err).toLowerCase().includes('cancel')) {
      showToast('Camera error: ' + (err.message || err));
    }
  }
}

function bindImageInput(inputEl, nativeSource, onLoaded) {
  inputEl.addEventListener('click', (e) => {
    if (Capacitor.isNativePlatform()) {
      e.preventDefault();
      pickNativeImage(nativeSource, onLoaded);
    }
  });
  inputEl.addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    loadImage(file, onLoaded);
  });
}

const handlePhotoLoaded = (img) => {
  rawPhotoImg = img;
  photoEditor.open(img, false, getSlotAspect('photo'));
};
const handleSignLoaded = (img) => {
  rawSignImg = img;
  signEditor.openImage(img, false, getSlotAspect('sign'));
};

bindImageInput($('photoInput'), CameraSource.Photos, handlePhotoLoaded);
bindImageInput($('photoCamInput'), CameraSource.Camera, handlePhotoLoaded);
bindImageInput($('signInput'), CameraSource.Photos, handleSignLoaded);
bindImageInput($('signCamInput'), CameraSource.Camera, handleSignLoaded);

$('resetPhoto').addEventListener('click', () => {
  haptic(8);
  $('pZoom').value = 1; $('pX').value = 0; $('pY').value = 0; $('pRot').value = 0; $('pBright').value = 100;
  scheduleRender(true);
});
$('resetSign').addEventListener('click', () => {
  haptic(8);
  $('sZoom').value = 1; $('sX').value = 0; $('sY').value = 0; $('sRot').value = 0; $('sThresh').value = 165;
  scheduleRender(true);
});

const presets = {
  up20: { name: 'UP Scholarship', mode: 'vertical', w: 300, h: 390, unit: 'px', kb: 20, fmt: 'image/jpeg' },
  up30: { name: 'UP Board', mode: 'vertical', w: 350, h: 450, unit: 'px', kb: 30, fmt: 'image/jpeg' },
  sign10: { name: 'Sign Only', mode: 'sign', w: 340, h: 130, unit: 'px', kb: 10, fmt: 'image/jpeg' },
  govt50: { name: 'SSC / Govt', mode: 'vertical', w: 3.5, h: 4.5, unit: 'cm', kb: 50, fmt: 'image/jpeg' },
  pan50: { name: 'PAN / NSDL', mode: 'photo', w: 2.5, h: 3.5, unit: 'cm', kb: 50, fmt: 'image/jpeg' },
  hq: { name: 'High Quality', mode: 'vertical', w: 500, h: 650, unit: 'px', kb: 150, fmt: 'image/jpeg' }
};

document.querySelectorAll('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = presets[btn.dataset.preset];
    haptic(10);
    activePresetLabel = p.name;
    $('sizeUnit').value = p.unit;
    setMergeMode(p.mode, false);
    $('outW').value = p.w;
    $('outH').value = p.h;
    $('outFormat').value = p.fmt;
    $('autoKB').checked = true;
    $('targetKB').value = Math.min(200, p.kb);
    $('targetKBNum').value = p.kb;
    refreshLiquidSelects();
    updateExportModeUI();
    scheduleRender(true);
    showToast(`${p.name} (≤${p.kb} KB)`);
  });
});

$('targetKB').addEventListener('input', () => { $('targetKBNum').value = $('targetKB').value; activePresetLabel = 'Custom'; scheduleRender(); });
$('targetKBNum').addEventListener('input', () => {
  $('targetKB').value = Math.min(200, Math.max(8, parseInt($('targetKBNum').value, 10) || 20));
  activePresetLabel = 'Custom';
  scheduleRender();
});

function updateExportModeUI() {
  const auto = $('autoKB').checked;
  $('targetKbBox').style.display = auto ? 'block' : 'none';
  $('manualQualBox').style.display = auto ? 'none' : 'block';
}
$('autoKB').addEventListener('change', () => { updateExportModeUI(); scheduleRender(true); });

function getPixelDimensions() {
  const unit = $('sizeUnit').value;
  const dpi = Math.max(72, parseInt($('outDPI').value, 10) || 200);
  let w = parseFloat($('outW').value) || 300;
  let h = parseFloat($('outH').value) || 390;
  if (unit === 'cm') { w = (w / 2.54) * dpi; h = (h / 2.54) * dpi; }
  else if (unit === 'mm') { w = (w / 25.4) * dpi; h = (h / 25.4) * dpi; }
  return {
    W: Math.min(2400, Math.max(80, Math.round(w))),
    H: Math.min(3000, Math.max(80, Math.round(h)))
  };
}

function getCleanedSignature(img, threshold, ink) {
  const off = document.createElement('canvas');
  off.width = img.width; off.height = img.height;
  const octx = off.getContext('2d');
  octx.drawImage(img, 0, 0);
  const imgData = octx.getImageData(0, 0, off.width, off.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (gray > threshold) { d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; }
    else if (ink === 'blue') {
      const strength = Math.max(0, 1 - gray / threshold);
      d[i] = Math.round(25 * (1 - strength));
      d[i + 1] = Math.round(65 * (1 - strength * 0.5));
      d[i + 2] = Math.round(165 + 45 * strength);
    } else {
      const dark = Math.max(0, gray * 0.4);
      d[i] = dark; d[i + 1] = dark; d[i + 2] = dark;
    }
  }
  octx.putImageData(imgData, 0, 0);
  return off;
}

function drawInBox(img, x, y, w, h, zoom, offX, offY, rotDeg, mode = 'cover', brightness = 100) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x + w / 2 + offX, y + h / 2 + offY);
  ctx.rotate((rotDeg * Math.PI) / 180);
  if (brightness !== 100) ctx.filter = `brightness(${brightness}%)`;
  const scale = mode === 'cover'
    ? Math.max(w / img.width, h / img.height) * zoom
    : Math.min(w / img.width, h / img.height) * zoom;
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

function drawPhotoRegion(r) {
  if (photoImg) {
    drawInBox(photoImg, r.x, r.y, r.w, r.h, parseFloat($('pZoom').value), parseInt($('pX').value, 10), parseInt($('pY').value, 10), parseInt($('pRot').value, 10), 'cover', parseInt($('pBright').value, 10));
  } else {
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#475569'; ctx.font = `700 ${Math.max(11, Math.round(Math.min(r.w, r.h) * 0.075))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('TAP TO ADD PHOTO', r.x + r.w / 2, r.y + r.h / 2 + 4);
  }
}

function drawSignRegion(r) {
  if (signImg) {
    const src = $('sClean').checked ? getCleanedSignature(signImg, parseInt($('sThresh').value, 10), $('sInk').value) : signImg;
    drawInBox(src, r.x + 4, r.y + 4, Math.max(10, r.w - 8), Math.max(10, r.h - 8), parseFloat($('sZoom').value), parseInt($('sX').value, 10), parseInt($('sY').value, 10), parseInt($('sRot').value, 10), 'contain', 100);
  } else {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#64748b'; ctx.font = `700 ${Math.max(10, Math.round(Math.min(r.w, r.h) * 0.15))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('TAP TO ADD SIGNATURE', r.x + r.w / 2, r.y + r.h / 2 + 5);
  }
}

function drawLabelStrip(r) {
  ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = '#000000';
  const fontSize = Math.max(9, Math.round(r.h * 0.36));
  ctx.font = `700 ${fontSize}px sans-serif`;
  ctx.textAlign = 'center';
  const nameText = $('studentName').value.trim().toUpperCase();
  const dateText = $('photoDate').value.trim();
  if (nameText && dateText) {
    ctx.fillText(nameText, r.x + r.w / 2, r.y + r.h * 0.42);
    ctx.fillText('DOP: ' + dateText, r.x + r.w / 2, r.y + r.h * 0.85);
  } else {
    ctx.fillText(nameText || (dateText ? 'DOP: ' + dateText : 'NAME / DATE'), r.x + r.w / 2, r.y + r.h * 0.65);
  }
}

function buildExportData() {
  return exportCanvasWithTarget(canvas, {
    mime: $('outFormat').value,
    autoKB: $('autoKB').checked,
    targetKB: parseInt($('targetKBNum').value, 10) || 20,
    manualQ: parseInt($('manualQual').value, 10) / 100,
    dpi: parseInt($('outDPI').value, 10) || 200
  });
}

function drawCanvasOnly() {
  const r = getLayoutRegions();
  const borderW = parseInt($('borderW').value, 10);
  const divW = parseInt($('divW').value, 10);
  const showWatermark = $('showWatermark').checked;
  const targetKB = parseInt($('targetKBNum').value, 10) || 20;

  $('pZoomVal').textContent = parseFloat($('pZoom').value).toFixed(2) + 'x';
  $('pXVal').textContent = $('pX').value;
  $('pYVal').textContent = $('pY').value;
  $('pRotVal').textContent = $('pRot').value + '°';
  $('pBrightVal').textContent = $('pBright').value + '%';
  $('sThreshVal').textContent = $('sThresh').value;
  $('sZoomVal').textContent = parseFloat($('sZoom').value).toFixed(2) + 'x';
  $('sXVal').textContent = $('sX').value;
  $('sYVal').textContent = $('sY').value;
  $('sRotVal').textContent = $('sRot').value + '°';
  $('splitVal').textContent = $('splitRatio').value + '%';
  $('borderVal').textContent = borderW + 'px';
  $('divVal').textContent = divW + 'px';
  $('targetKbVal').textContent = targetKB + ' KB';
  $('manualQualVal').textContent = $('manualQual').value + '%';

  canvas.width = r.W; canvas.height = r.H;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, r.W, r.H);

  if (r.photo) drawPhotoRegion(r.photo);
  if (r.label) drawLabelStrip(r.label);
  if (r.sign) drawSignRegion(r.sign);

  if (divW > 0) {
    ctx.fillStyle = '#000000';
    if (mergeMode === 'vertical') {
      ctx.fillRect(0, r.sign.y - divW / 2, r.W, divW);
      if (r.label) ctx.fillRect(0, r.label.y - divW / 2, r.W, divW);
    } else if (mergeMode === 'horizontal') {
      ctx.fillRect(r.sign.x - divW / 2, 0, divW, r.H);
      if (r.label) ctx.fillRect(0, r.label.y - divW / 2, r.photo.w, divW);
    } else if (mergeMode === 'photo' && r.label) {
      ctx.fillRect(0, r.label.y - divW / 2, r.W, divW);
    }
  }

  if (showWatermark) {
    ctx.save();
    const wmSize = Math.max(8, Math.round(Math.min(r.W, r.H) * 0.032));
    ctx.font = `700 ${wmSize}px sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.fillText('made by karan with love', r.W - Math.max(6, borderW + 4), r.H - Math.max(5, borderW + 3));
    ctx.restore();
  }

  if (borderW > 0) {
    ctx.strokeStyle = '#000000'; ctx.lineWidth = borderW * 2;
    ctx.strokeRect(0, 0, r.W, r.H);
  }

  $('dimInfo').textContent = `${r.W} × ${r.H} px`;
  $('fmtInfo').textContent = ($('outFormat').value.split('/')[1] || 'JPG').toUpperCase().replace('JPEG', 'JPG');
}

function updateHumanStatus(kb, targetKB, auto) {
  const needPhoto = mergeMode !== 'sign' && !photoImg;
  const needSign = mergeMode !== 'photo' && !signImg;

  if (needPhoto && needSign) {
    humanStatus.textContent = 'Tap Photo & Signature slots to begin';
    statusStrip.className = 'status-strip glass';
  } else if (needPhoto) {
    humanStatus.textContent = 'Signature ready • Tap to add Photo';
    statusStrip.className = 'status-strip glass';
  } else if (needSign) {
    humanStatus.textContent = 'Photo ready • Tap to add Signature';
    statusStrip.className = 'status-strip glass';
  } else if (auto && kb > targetKB) {
    humanStatus.textContent = `Slightly over ${targetKB} KB (${kb.toFixed(1)} KB)`;
    statusStrip.className = 'status-strip glass warn';
  } else {
    humanStatus.textContent = `Ready for ${activePresetLabel} • ${kb.toFixed(1)} KB`;
    statusStrip.className = 'status-strip glass ok';
  }
}

function updateCompression() {
  const res = buildExportData();
  lastExportUrl = res.url;
  lastPreviewUrl = res.previewUrl || res.url;
  lastEffectiveMime = res.effectiveMime || $('outFormat').value;
  lastExportKB = res.kb;
  compressedImg.src = lastPreviewUrl;

  if (wipeActive) {
    applyWipeVisual();
  } else if (!holdingOriginal) {
    compressedImg.classList.add('visible');
    previewTag.textContent = 'COMPRESSED';
    previewTag.classList.remove('orig');
  }

  const targetKB = parseInt($('targetKBNum').value, 10) || 20;
  const auto = $('autoKB').checked;
  const badge = $('sizeBadge');
  badge.textContent = auto ? `${res.kb.toFixed(1)} / ${targetKB} KB` : `${res.kb.toFixed(1)} KB`;
  badge.className = 'badge glass ' + (!auto || res.kb <= targetKB ? 'ok' : 'warn');
  $('qualInfo').textContent = res.quality;
  updateHumanStatus(res.kb, targetKB, auto);
}

function scheduleRender(immediateCompress = false) {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    if (!immediateCompress) compressedImg.classList.remove('visible');
    drawCanvasOnly();
    clearTimeout(compressTimer);
    if (immediateCompress) updateCompression();
    else compressTimer = setTimeout(updateCompression, 110);
  });
}

document.querySelectorAll('#tab-photo input, #tab-sign input, #tab-sign select, #tab-layout input, #tab-export input, #tab-export select').forEach((el) => {
  if (el.type !== 'file' && el.id !== 'targetKB' && el.id !== 'targetKBNum' && el.id !== 'autoName' && el.id !== 'studentRoll') {
    el.addEventListener('input', () => scheduleRender(false));
    el.addEventListener('change', () => scheduleRender(true));
  }
});

let toastTimer;
function showToast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

function getFileExt() {
  const fmt = lastEffectiveMime || $('outFormat').value;
  if (fmt === 'application/pdf') return 'pdf';
  if (fmt === 'image/bmp') return 'bmp';
  if (fmt === 'image/avif') return 'avif';
  if (fmt === 'image/png') return 'png';
  if (fmt === 'image/webp') return 'webp';
  return 'jpg';
}

// Convert DataURL to raw binary Blob (octet-stream stops Android Chrome renaming .jpg -> .jpeg)
function dataUrlToBlob(dataUrl, forceMime) {
  const parts = dataUrl.split(',');
  const mime = forceMime || (parts[0].match(/:(.*?);/) || [])[1] || 'application/octet-stream';
  const bin = atob(parts[1] || '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

// ================= REUSABLE SAVE / SHARE WITH HISTORY =================
async function saveDataUrl(dataUrl, fullName, kb, logHistory = true) {
  const base64Data = dataUrl.split(',')[1];
  if (Capacitor.isNativePlatform()) {
    try {
      await Filesystem.writeFile({ path: fullName, data: base64Data, directory: Directory.Documents });
      showToast(`Saved: Documents/${fullName} (${kb.toFixed(1)} KB)`);
    } catch (err) { showToast('Save failed: ' + err.message); return; }
  } else {
    // Force octet-stream so Chrome preserves exact .jpg extension instead of renaming to .jpeg
    const blob = dataUrlToBlob(dataUrl, 'application/octet-stream');
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = fullName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 4000);
    showToast(`Saved ${fullName} (${kb.toFixed(1)} KB)`);
  }
  if (logHistory) {
    await addExportHistory({
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name: fullName,
      kb,
      mime: lastEffectiveMime,
      dims: $('dimInfo').textContent,
      dataUrl,
      thumbUrl: lastPreviewUrl || dataUrl,
      createdAt: Date.now()
    });
    historyModal.refreshCount();
  }
}

async function shareDataUrl(dataUrl, fullName, mime, logHistory = true) {
  const base64Data = dataUrl.split(',')[1];
  if (Capacitor.isNativePlatform()) {
    try {
      const saved = await Filesystem.writeFile({ path: fullName, data: base64Data, directory: Directory.Cache });
      await Share.share({ title: 'AltumSign Export', url: saved.uri });
    } catch (err) { showToast('Share failed: ' + err.message); return; }
  } else if (navigator.share) {
    try {
      const blob = dataUrlToBlob(dataUrl, mime);
      const file = new File([blob], fullName, { type: mime });
      await navigator.share({ files: [file], title: 'AltumSign Export' });
    } catch { showToast('Share cancelled'); return; }
  } else {
    showToast('Use Save Image in this browser');
    return;
  }
  if (logHistory) {
    const kb = dataUrlBytes(dataUrl) / 1024;
    await addExportHistory({
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name: fullName,
      kb,
      mime,
      dims: $('dimInfo').textContent,
      dataUrl,
      thumbUrl: lastPreviewUrl || dataUrl,
      createdAt: Date.now()
    });
    historyModal.refreshCount();
  }
}

$('saveBtn').addEventListener('click', async () => {
  haptic(14);
  updateCompression();
  const baseName = ($('fileName').value.trim() || 'student_01').replace(/[^a-zA-Z0-9_-]/g, '_');
  const fullName = `${baseName}.${getFileExt()}`;
  await saveDataUrl(lastExportUrl, fullName, lastExportKB, true);
});

$('shareBtn').addEventListener('click', async () => {
  haptic(12);
  updateCompression();
  const baseName = ($('fileName').value.trim() || 'student_01').replace(/[^a-zA-Z0-9_-]/g, '_');
  const fullName = `${baseName}.${getFileExt()}`;
  await shareDataUrl(lastExportUrl, fullName, lastEffectiveMime, true);
});

// ================= HISTORY & PRINT SHEET MODALS =================
const histCountEl = $('histCount');
const historyModal = createHistoryModal({
  saveDataUrl,
  shareDataUrl,
  showToast,
  haptic,
  onCountChange(count) {
    histCountEl.textContent = String(count);
    histCountEl.style.display = count > 0 ? 'inline-flex' : 'none';
  }
});
$('historyBtn').addEventListener('click', () => historyModal.open());
historyModal.refreshCount();

const printModal = createPrintModal({
  getSourceCanvas() { drawCanvasOnly(); return canvas; },
  getBaseName() { return ($('fileName').value.trim() || 'student_01').replace(/[^a-zA-Z0-9_-]/g, '_'); },
  saveDataUrl,
  shareDataUrl,
  showToast,
  haptic
});
$('printBtn').addEventListener('click', () => printModal.open());

// ================= CUSTOM PRESET CREATOR =================
const CUSTOM_PRESETS_KEY = 'altumsign_custom_presets_v1';
const customPresetList = $('customPresetList');

function loadCustomPresets() {
  try { return JSON.parse(localStorage.getItem(CUSTOM_PRESETS_KEY) || '[]'); }
  catch { return []; }
}
function saveCustomPresets(list) {
  localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(list));
}

function renderCustomPresets() {
  const list = loadCustomPresets();
  customPresetList.innerHTML = '';
  list.forEach((p, idx) => {
    const chip = document.createElement('div');
    chip.className = 'cp-chip';
    chip.innerHTML = `<span><i data-lucide="star" class="lc-ic sm"></i> ${p.name} (≤${p.kb}KB)</span><button type="button" class="cp-del" title="Delete"><i data-lucide="x" class="lc-ic sm"></i></button>`;
    chip.addEventListener('click', (e) => {
      if (e.target.closest('.cp-del')) return;
      haptic(10);
      activePresetLabel = p.name;
      $('sizeUnit').value = p.unit;
      setMergeMode(p.mode, false);
      $('outW').value = p.w;
      $('outH').value = p.h;
      $('outDPI').value = p.dpi;
      $('outFormat').value = p.fmt;
      $('autoKB').checked = p.autoKB;
      $('targetKB').value = Math.min(200, p.kb);
      $('targetKBNum').value = p.kb;
      $('borderW').value = p.borderW;
      $('divW').value = p.divW;
      $('showLabel').checked = p.showLabel;
      refreshLiquidSelects();
      updateExportModeUI();
      scheduleRender(true);
      pushUndoSnapshot();
      showToast(`Preset "${p.name}" loaded`);
    });
    chip.querySelector('.cp-del').addEventListener('click', (e) => {
      e.stopPropagation();
      haptic(8);
      const next = loadCustomPresets();
      next.splice(idx, 1);
      saveCustomPresets(next);
      renderCustomPresets();
      showToast('Custom preset deleted');
    });
    customPresetList.appendChild(chip);
  });
  refreshIcons(customPresetList);
}

$('saveCustomPresetBtn').addEventListener('click', () => {
  const name = $('customPresetName').value.trim();
  if (!name) { showToast('Enter a preset name first'); return; }
  const list = loadCustomPresets();
  list.push({
    name,
    mode: mergeMode,
    w: parseFloat($('outW').value) || 300,
    h: parseFloat($('outH').value) || 390,
    unit: $('sizeUnit').value,
    dpi: parseInt($('outDPI').value, 10) || 200,
    fmt: $('outFormat').value,
    autoKB: $('autoKB').checked,
    kb: parseInt($('targetKBNum').value, 10) || 20,
    borderW: parseInt($('borderW').value, 10),
    divW: parseInt($('divW').value, 10),
    showLabel: $('showLabel').checked
  });
  saveCustomPresets(list);
  $('customPresetName').value = '';
  haptic(12);
  renderCustomPresets();
  showToast(`Saved preset "${name}"`);
});
renderCustomPresets();

// ================= UNDO / REDO + AUTO-DRAFT RECOVERY =================
const undoBtn = $('undoBtn');
const redoBtn = $('redoBtn');
const STATE_IDS = [
  'pZoom', 'pX', 'pY', 'pRot', 'pBright',
  'sClean', 'sInk', 'sThresh', 'sZoom', 'sX', 'sY', 'sRot',
  'splitRatio', 'borderW', 'divW', 'showLabel', 'studentName', 'studentRoll', 'photoDate', 'showWatermark',
  'outFormat', 'sizeUnit', 'outW', 'outH', 'outDPI', 'autoKB', 'targetKB', 'targetKBNum', 'manualQual', 'autoName', 'fileName'
];

let undoStack = [];
let redoStack = [];
let restoringState = false;
let draftTimer = null;

function captureSnapshot() {
  const fields = {};
  for (const id of STATE_IDS) {
    const el = $(id);
    if (!el) continue;
    fields[id] = el.type === 'checkbox' ? el.checked : el.value;
  }
  return {
    mergeMode,
    activePresetLabel,
    fields,
    photoSrc: photoImg ? photoImg.src : null,
    signSrc: signImg ? signImg.src : null
  };
}

function updateUndoUI() {
  undoBtn.disabled = undoStack.length <= 1;
  redoBtn.disabled = redoStack.length === 0;
}

function scheduleDraftSave() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => saveDraft(captureSnapshot()), 450);
}

function pushUndoSnapshot() {
  if (restoringState) return;
  const snap = captureSnapshot();
  const prev = undoStack[undoStack.length - 1];
  if (prev && JSON.stringify(prev.fields) === JSON.stringify(snap.fields) && prev.mergeMode === snap.mergeMode && prev.photoSrc === snap.photoSrc && prev.signSrc === snap.signSrc) {
    return;
  }
  undoStack.push(snap);
  if (undoStack.length > 20) undoStack.shift();
  redoStack = [];
  updateUndoUI();
  scheduleDraftSave();
}

function loadImgFromUrl(url) {
  return new Promise((resolve) => {
    if (!url) { resolve(null); return; }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function applySnapshot(snap) {
  if (!snap) return;
  restoringState = true;
  mergeMode = snap.mergeMode || 'vertical';
  activePresetLabel = snap.activePresetLabel || 'UP Scholarship';

  document.querySelectorAll('#mergeModeRow .mode-chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.mode === mergeMode);
  });
  $('splitControl').style.display = (mergeMode === 'vertical' || mergeMode === 'horizontal') ? 'block' : 'none';
  $('splitLabel').textContent = mergeMode === 'horizontal' ? 'Photo Width Split' : 'Photo Height Split';

  for (const id of STATE_IDS) {
    const el = $(id);
    if (!el || !(id in (snap.fields || {}))) continue;
    if (el.type === 'checkbox') el.checked = !!snap.fields[id];
    else el.value = snap.fields[id];
  }

  photoImg = await loadImgFromUrl(snap.photoSrc);
  if (photoImg && !rawPhotoImg) rawPhotoImg = photoImg;
  signImg = await loadImgFromUrl(snap.signSrc);
  if (signImg && !rawSignImg) rawSignImg = signImg;

  refreshLiquidSelects();
  updateExportModeUI();
  scheduleRender(true);
  restoringState = false;
  scheduleDraftSave();
}

undoBtn.addEventListener('click', async () => {
  if (undoStack.length <= 1) return;
  haptic(8);
  redoStack.push(undoStack.pop());
  await applySnapshot(undoStack[undoStack.length - 1]);
  updateUndoUI();
  showToast('Undone');
});

redoBtn.addEventListener('click', async () => {
  if (redoStack.length === 0) return;
  haptic(8);
  const next = redoStack.pop();
  undoStack.push(next);
  await applySnapshot(next);
  updateUndoUI();
  showToast('Redone');
});

document.querySelectorAll('#tab-photo input, #tab-sign input, #tab-sign select, #tab-layout input, #tab-export input, #tab-export select').forEach((el) => {
  el.addEventListener('change', () => pushUndoSnapshot());
});
$('nextStudentBtn').addEventListener('click', () => setTimeout(pushUndoSnapshot, 30));
document.querySelectorAll('#mergeModeRow .mode-chip, .preset-btn').forEach((b) => {
  b.addEventListener('click', () => setTimeout(pushUndoSnapshot, 30));
});
previewStage.addEventListener('pointerup', () => setTimeout(pushUndoSnapshot, 40));

setInterval(() => {
  if (!restoringState) {
    const last = undoStack[undoStack.length - 1];
    const pSrc = photoImg ? photoImg.src : null;
    const sSrc = signImg ? signImg.src : null;
    if (last && (last.photoSrc !== pSrc || last.signSrc !== sSrc)) {
      pushUndoSnapshot();
    }
  }
}, 500);

(async () => {
  const draft = await loadDraft();
  if (draft && (draft.photoSrc || draft.signSrc || (draft.fields && draft.fields.studentName))) {
    await applySnapshot(draft);
    undoStack = [captureSnapshot()];
    updateUndoUI();
    showToast('Previous draft restored');
  } else {
    scheduleRender(true);
    undoStack = [captureSnapshot()];
    updateUndoUI();
  }
})();

// ================= IN-APP UPDATER & VERSION BADGE =================
const updater = createUpdater({ showToast, haptic });
const verBadge = $('versionBadge');
if (verBadge) {
  verBadge.textContent = APP_BUILD ? `v${APP_VERSION} • b${APP_BUILD}` : `v${APP_VERSION}`;
  verBadge.addEventListener('click', () => { haptic(8); updater.checkForUpdates(true); });
}
if (APP_BUILD > 0) {
  setTimeout(() => updater.checkForUpdates(false), 3200);
}
