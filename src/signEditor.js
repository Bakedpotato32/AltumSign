import { refreshIcons } from './icons.js';

export function createSignEditor(onApply, showToast) {
  const modal = document.createElement('div');
  modal.id = 'signEditorModal';
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-header glass">
      <button class="modal-btn cancel" id="seCancel">Cancel</button>
      <h2>Signature Studio</h2>
      <button class="modal-btn apply" id="seApply"><i data-lucide="check"></i> Apply</button>
    </div>

    <div class="mode-switch glass">
      <button class="mode-btn active" id="seModePhoto"><i data-lucide="image"></i> Photo & Clean</button>
      <button class="mode-btn" id="seModeDraw"><i data-lucide="pencil"></i> Draw on Screen</button>
    </div>

    <!-- FULL-VIEWPORT PHOTO / CROP STAGE (Exact match to Photo Studio) -->
    <div class="crop-stage-wrap glass" id="seStageWrap" style="padding:8px;">
      <div class="crop-viewport" id="seViewport">
        <canvas id="seCanvas"></canvas>
        <div class="snap-line v" id="seSnapV"></div>
        <div class="snap-line h" id="seSnapH"></div>
        <div class="crop-live-pill" id="seLivePill">Match Layout</div>
        <div class="crop-hint-pill" id="seHintPill">Drag to pan • Pinch to zoom • Double-tap reset</div>

        <div class="crop-box-v3" id="seCropBox">
          <div class="crop-grid"></div>
          <svg class="bio-guide visible" id="seBaseGuide" viewBox="0 0 100 40" preserveAspectRatio="none">
            <line x1="8" y1="28" x2="92" y2="28" stroke="rgba(56,189,248,0.9)" stroke-width="1.1" stroke-dasharray="3 2.5"/>
            <line x1="50" y1="6" x2="50" y2="34" stroke="rgba(255,255,255,0.45)" stroke-width="0.7" stroke-dasharray="2 2"/>
          </svg>
          <div class="ch-handle nw" data-dir="nw"></div>
          <div class="ch-handle ne" data-dir="ne"></div>
          <div class="ch-handle sw" data-dir="sw"></div>
          <div class="ch-handle se" data-dir="se"></div>
          <div class="ch-handle n" data-dir="n"></div>
          <div class="ch-handle s" data-dir="s"></div>
          <div class="ch-handle e" data-dir="e"></div>
          <div class="ch-handle w" data-dir="w"></div>
        </div>
      </div>
    </div>

    <!-- DRAW PAD STAGE -->
    <div class="crop-stage-wrap glass" id="seDrawWrap" style="display:none;">
      <div class="draw-pad-shell">
        <canvas id="seDrawCanvas" width="880" height="400"></canvas>
        <div class="draw-hint" id="seDrawHint">SIGN HERE WITH FINGER</div>
      </div>
    </div>

    <!-- PHOTO CONTROLS -->
    <div class="editor-controls glass" id="sePhotoControls">
      <div class="chip-row" id="seRatioRow">
        <button class="chip active" data-ratio="layout"><i data-lucide="target"></i> Match Layout</button>
        <button class="chip" data-ratio="free">Free</button>
        <button class="chip" data-ratio="3:1">3:1 Wide</button>
        <button class="chip" data-ratio="2:1">2:1 Standard</button>
      </div>

      <div class="chip-row">
        <button class="chip" id="seCleanToggle"><i data-lucide="sparkles"></i> Shadow-Free</button>
        <button class="chip" id="seFitInk"><i data-lucide="maximize-2"></i> Fit Ink</button>
        <button class="chip active" id="seGuideToggle"><i data-lucide="minus"></i> Baseline</button>
        <button class="chip" id="seRotL"><i data-lucide="rotate-ccw"></i> -90°</button>
        <button class="chip" id="seRotR"><i data-lucide="rotate-cw"></i> +90°</button>
        <button class="chip" id="seFlipH"><i data-lucide="flip-horizontal"></i> Flip</button>
        <button class="chip" id="seReset">Reset</button>
      </div>

      <div class="chip-row" id="seInkRow">
        <button class="chip active" data-ink="normal"><i data-lucide="image"></i> Normal Photo</button>
        <button class="chip" data-ink="black"><i data-lucide="circle" class="lc-ic sm dot-black"></i> Pure Black</button>
        <button class="chip" data-ink="blue"><i data-lucide="circle" class="lc-ic sm dot-blue"></i> Ballpoint Blue</button>
        <button class="chip" data-ink="original"><i data-lucide="palette"></i> Clean Original</button>
      </div>

      <div class="grid-2">
        <div class="control" style="margin:0;">
          <label>Zoom <span id="seZoomVal">1.00x</span></label>
          <input type="range" id="seZoom" min="0.5" max="4" step="0.01" value="1" />
        </div>
        <div class="control" style="margin:0;">
          <label>Angle <span id="seFineRotVal">0°</span></label>
          <input type="range" id="seFineRot" min="-25" max="25" step="1" value="0" />
        </div>
      </div>

      <div class="grid-3">
        <div class="control" style="margin:0;">
          <label>Paper Clean <span id="seSensVal">26</span></label>
          <input type="range" id="seSens" min="8" max="75" step="1" value="26" />
        </div>
        <div class="control" style="margin:0;">
          <label>Boldness <span id="seBoldVal">1</span></label>
          <input type="range" id="seBold" min="0" max="2" step="1" value="1" />
        </div>
        <div class="control" style="margin:0;">
          <label>Deskew <span id="seSkewVal">0°</span></label>
          <input type="range" id="seSkew" min="-25" max="25" step="1" value="0" />
        </div>
      </div>
    </div>

    <!-- DRAW CONTROLS -->
    <div class="editor-controls glass" id="seDrawControls" style="display:none;">
      <div class="chip-row" id="seDrawInkRow">
        <button class="chip active" data-dink="#0f172a"><i data-lucide="circle" class="lc-ic sm dot-black"></i> Black Pen</button>
        <button class="chip" data-dink="#1240c4"><i data-lucide="circle" class="lc-ic sm dot-blue"></i> Blue Pen</button>
        <button class="chip" id="seUndo"><i data-lucide="undo-2"></i> Undo</button>
        <button class="chip" id="seClear"><i data-lucide="trash-2"></i> Clear</button>
      </div>
      <div class="control" style="margin:0;">
        <label>Pen Thickness <span id="sePenVal">6px</span></label>
        <input type="range" id="sePenSize" min="2" max="16" step="1" value="6" />
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  refreshIcons(modal);

  const $m = (id) => modal.querySelector('#' + id);
  const viewport = $m('seViewport');
  const seCanvas = $m('seCanvas');
  const seCtx = seCanvas.getContext('2d');
  const cropBox = $m('seCropBox');
  const baseGuide = $m('seBaseGuide');
  const stageWrap = $m('seStageWrap');
  const drawWrap = $m('seDrawWrap');
  const drawCanvas = $m('seDrawCanvas');
  const drawCtx = drawCanvas.getContext('2d');
  const drawHint = $m('seDrawHint');
  const livePill = $m('seLivePill');
  const hintPill = $m('seHintPill');
  const snapV = $m('seSnapV');
  const snapH = $m('seSnapH');

  let mode = 'photo';
  let rawImg = null;
  let processedCanvas = null;
  let vpW = 300;
  let vpH = 260;
  let slotAspect = 3.0;
  let aspectMode = 'layout';
  let showGuide = true;

  let crop = { x: 24, y: 60, w: 252, h: 84 };
  let imgX = 150;
  let imgY = 130;
  let imgScale = 1;
  let baseScale = 1;

  // DEFAULT: Normal untouched color photo (Shadow-Free OFF)
  let state = { rot90: 0, fineRot: 0, skew: 0, flipH: 1, clean: false, ink: 'normal', sens: 26, bold: 1 };

  let strokes = [];
  let currentStroke = null;
  let drawInk = '#0f172a';
  let penSize = 6;

  const haptic = (ms = 8) => { if (navigator.vibrate) navigator.vibrate(ms); };

  function getActiveAspect() {
    if (aspectMode === 'free') return null;
    if (aspectMode === 'layout') return slotAspect;
    if (aspectMode === '3:1') return 3;
    if (aspectMode === '2:1') return 2;
    return null;
  }

  function syncCleanChips() {
    $m('seCleanToggle').classList.toggle('active', state.clean);
    modal.querySelectorAll('#seInkRow .chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.ink === (state.clean ? state.ink : 'normal'));
    });
  }

  function setMode(nextMode) {
    mode = nextMode;
    const isDraw = mode === 'draw';
    $m('seModePhoto').classList.toggle('active', !isDraw);
    $m('seModeDraw').classList.toggle('active', isDraw);
    stageWrap.style.display = isDraw ? 'none' : 'flex';
    drawWrap.style.display = isDraw ? 'flex' : 'none';
    $m('sePhotoControls').style.display = isDraw ? 'none' : 'flex';
    $m('seDrawControls').style.display = isDraw ? 'flex' : 'none';
    if (!isDraw && rawImg) {
      requestAnimationFrame(() => {
        rebuildAndRender(false);
        setTimeout(() => rebuildAndRender(false), 120);
      });
    } else if (isDraw) {
      redrawPad();
    }
  }

  $m('seModePhoto').addEventListener('click', () => {
    if (!rawImg) { showToast('Pick a signature image first'); return; }
    setMode('photo');
  });
  $m('seModeDraw').addEventListener('click', () => setMode('draw'));

  function resetPhotoState() {
    state = { rot90: 0, fineRot: 0, skew: 0, flipH: 1, clean: false, ink: 'normal', sens: 26, bold: 1 };
    aspectMode = 'layout';
    $m('seSens').value = 26;
    $m('seBold').value = 1;
    $m('seFineRot').value = 0;
    $m('seSkew').value = 0;
    modal.querySelectorAll('#seRatioRow .chip').forEach((c) => c.classList.remove('active'));
    modal.querySelector('#seRatioRow .chip[data-ratio="layout"]').classList.add('active');
    syncCleanChips();
  }

  function buildProcessedSignature(maxDim = 1100) {
    if (!rawImg) return null;
    const swap = Math.abs(state.rot90) % 180 === 90;
    let w = swap ? rawImg.height : rawImg.width;
    let h = swap ? rawImg.width : rawImg.height;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    w = Math.max(10, Math.round(w * scale));
    h = Math.max(10, Math.round(h * scale));

    const off = document.createElement('canvas');
    off.width = w; off.height = h;
    const octx = off.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, w, h);

    octx.save();
    octx.translate(w / 2, h / 2);
    octx.rotate(((state.rot90 + state.fineRot) * Math.PI) / 180);
    if (state.skew !== 0) octx.transform(1, 0, Math.tan((state.skew * Math.PI) / 180), 1, 0, 0);
    octx.scale(state.flipH, 1);
    const dw = swap ? h : w;
    const dh = swap ? w : h;
    octx.drawImage(rawImg, -dw / 2, -dh / 2, dw, dh);
    octx.restore();

    if (!state.clean) return off;

    const bgSmall = document.createElement('canvas');
    const bgScale = Math.min(1, 26 / Math.max(w, h));
    bgSmall.width = Math.max(4, Math.round(w * bgScale));
    bgSmall.height = Math.max(4, Math.round(h * bgScale));
    bgSmall.getContext('2d').drawImage(off, 0, 0, bgSmall.width, bgSmall.height);

    const bgFull = document.createElement('canvas');
    bgFull.width = w; bgFull.height = h;
    const bfctx = bgFull.getContext('2d');
    bfctx.imageSmoothingEnabled = true;
    bfctx.drawImage(bgSmall, 0, 0, w, h);

    const imgData = octx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const bg = bfctx.getImageData(0, 0, w, h).data;
    const sens = state.sens;
    const mask = new Float32Array(w * h);

    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const bgGray = 0.299 * bg[i] + 0.587 * bg[i + 1] + 0.114 * bg[i + 2];
      const diff = bgGray - gray;
      if (diff > sens) mask[p] = Math.min(1, (diff - sens) / 38);
    }

    let finalMask = mask;
    for (let pass = 0; pass < state.bold; pass++) {
      const next = new Float32Array(finalMask.length);
      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const idx = row + x;
          let m = finalMask[idx];
          if (finalMask[idx - 1] > m) m = finalMask[idx - 1];
          if (finalMask[idx + 1] > m) m = finalMask[idx + 1];
          if (finalMask[idx - w] > m) m = finalMask[idx - w];
          if (finalMask[idx + w] > m) m = finalMask[idx + w];
          next[idx] = m;
        }
      }
      finalMask = next;
    }

    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const s = finalMask[p];
      if (s <= 0.02) {
        d[i] = 255; d[i + 1] = 255; d[i + 2] = 255;
      } else if (state.ink === 'black') {
        const v = Math.round(255 * (1 - s));
        d[i] = v; d[i + 1] = v; d[i + 2] = v;
      } else if (state.ink === 'blue') {
        d[i] = Math.round(255 * (1 - s) + 14 * s);
        d[i + 1] = Math.round(255 * (1 - s) + 56 * s);
        d[i + 2] = Math.round(255 * (1 - s) + 195 * s);
      } else {
        d[i] = Math.round(255 * (1 - s) + d[i] * s);
        d[i + 1] = Math.round(255 * (1 - s) + d[i + 1] * s);
        d[i + 2] = Math.round(255 * (1 - s) + d[i + 2] * s);
      }
    }

    octx.putImageData(imgData, 0, 0);
    return off;
  }

  function fitCropBoxToViewport() {
    const padX = 24;
    const padY = 34;
    const availW = Math.max(120, vpW - padX * 2);
    const availH = Math.max(90, vpH - padY * 2);
    const ratio = getActiveAspect();

    let w, h;
    if (!ratio) {
      const imgR = processedCanvas ? processedCanvas.width / processedCanvas.height : 2.5;
      w = availW; h = w / imgR;
      if (h > availH) { h = availH; w = h * imgR; }
    } else {
      w = availW; h = w / ratio;
      if (h > availH) { h = availH; w = h * ratio; }
    }

    crop = {
      x: (vpW - w) / 2,
      y: (vpH - h) / 2,
      w: Math.max(64, w),
      h: Math.max(36, h)
    };
  }

  function syncZoomSlider() {
    if (!processedCanvas) return;
    baseScale = Math.max(crop.w / processedCanvas.width, crop.h / processedCanvas.height) || 0.2;
    const z = imgScale / baseScale;
    $m('seZoom').value = Math.min(4, Math.max(0.5, z)).toFixed(2);
    $m('seZoomVal').textContent = z.toFixed(2) + 'x';
  }

  function centerImageInCrop() {
    if (!processedCanvas) return;
    const coverScale = Math.max(crop.w / processedCanvas.width, crop.h / processedCanvas.height);
    imgScale = coverScale;
    imgX = crop.x + crop.w / 2;
    imgY = crop.y + crop.h / 2;
    syncZoomSlider();
  }

  function fitInkInsideCrop(silent = false) {
    if (!processedCanvas) return;
    const w = processedCanvas.width;
    const h = processedCanvas.height;
    const d = processedCanvas.getContext('2d').getImageData(0, 0, w, h).data;

    let minX = w, minY = h, maxX = 0, maxY = 0, found = false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i] < 225 || d[i + 1] < 225 || d[i + 2] < 225) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          found = true;
        }
      }
    }

    if (!found) {
      centerImageInCrop();
      if (!silent) showToast('No ink detected');
      return;
    }

    const inkW = Math.max(12, maxX - minX);
    const inkH = Math.max(12, maxY - minY);
    const inkCx = (minX + maxX) / 2;
    const inkCy = (minY + maxY) / 2;

    imgScale = Math.max(0.05, Math.min((crop.w * 0.84) / inkW, (crop.h * 0.80) / inkH));
    imgX = (crop.x + crop.w / 2) - (inkCx - w / 2) * imgScale;
    imgY = (crop.y + crop.h / 2) - (inkCy - h / 2) * imgScale;

    syncZoomSlider();
    if (!silent) { haptic(8); showToast('Signature centered & fitted'); }
  }

  function updateCropBoxUI() {
    cropBox.style.left = `${crop.x}px`;
    cropBox.style.top = `${crop.y}px`;
    cropBox.style.width = `${crop.w}px`;
    cropBox.style.height = `${crop.h}px`;

    if (processedCanvas && imgScale > 0) {
      const outW = Math.round(crop.w / imgScale);
      const outH = Math.round(crop.h / imgScale);
      const label = aspectMode === 'layout' ? 'Match Layout' : aspectMode.toUpperCase();
      livePill.textContent = `${label} • ${outW} × ${outH} px`;
    }
  }

  function renderStage() {
    if (!processedCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    seCanvas.width = Math.round(vpW * dpr);
    seCanvas.height = Math.round(vpH * dpr);
    seCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    seCtx.fillStyle = state.clean ? '#ffffff' : '#0b1120';
    seCtx.fillRect(0, 0, vpW, vpH);

    const dw = processedCanvas.width * imgScale;
    const dh = processedCanvas.height * imgScale;
    seCtx.drawImage(processedCanvas, imgX - dw / 2, imgY - dh / 2, dw, dh);
    updateCropBoxUI();
  }

  function rebuildAndRender(resetCrop = false) {
    if (!rawImg) return;
    $m('seSensVal').textContent = state.sens;
    $m('seBoldVal').textContent = state.bold;
    $m('seFineRotVal').textContent = state.fineRot + '°';
    $m('seSkewVal').textContent = state.skew + '°';

    vpW = Math.max(220, viewport.clientWidth);
    vpH = Math.max(200, viewport.clientHeight);

    processedCanvas = buildProcessedSignature(1100);
    if (resetCrop) {
      fitCropBoxToViewport();
      centerImageInCrop();
    } else {
      syncZoomSlider();
    }
    renderStage();
  }

  modal.querySelectorAll('#seRatioRow .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      modal.querySelectorAll('#seRatioRow .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      aspectMode = chip.dataset.ratio;
      haptic(8);
      fitCropBoxToViewport();
      centerImageInCrop();
      renderStage();
    });
  });

  $m('seGuideToggle').addEventListener('click', () => {
    showGuide = !showGuide;
    $m('seGuideToggle').classList.toggle('active', showGuide);
    baseGuide.classList.toggle('visible', showGuide);
    haptic(6);
  });

  $m('seCleanToggle').addEventListener('click', () => {
    state.clean = !state.clean;
    if (state.clean && state.ink === 'normal') state.ink = 'black';
    if (!state.clean) state.ink = 'normal';
    syncCleanChips();
    haptic(8);
    rebuildAndRender(false);
  });

  modal.querySelectorAll('#seInkRow .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const ink = chip.dataset.ink;
      if (ink === 'normal') {
        state.clean = false;
        state.ink = 'normal';
      } else {
        state.clean = true;
        state.ink = ink;
      }
      syncCleanChips();
      haptic(8);
      rebuildAndRender(false);
    });
  });

  $m('seFitInk').addEventListener('click', () => { fitInkInsideCrop(false); renderStage(); });
  $m('seRotL').addEventListener('click', () => { state.rot90 = (state.rot90 - 90) % 360; haptic(8); rebuildAndRender(true); });
  $m('seRotR').addEventListener('click', () => { state.rot90 = (state.rot90 + 90) % 360; haptic(8); rebuildAndRender(true); });
  $m('seFlipH').addEventListener('click', () => { state.flipH *= -1; haptic(8); rebuildAndRender(false); });
  $m('seReset').addEventListener('click', () => { resetPhotoState(); haptic(10); rebuildAndRender(true); showToast('Signature reset'); });

  $m('seZoom').addEventListener('input', (e) => {
    const z = parseFloat(e.target.value);
    const oldScale = imgScale;
    const nextScale = baseScale * z;
    const cx = crop.x + crop.w / 2;
    const cy = crop.y + crop.h / 2;
    const ratio = nextScale / oldScale;
    imgX = cx + (imgX - cx) * ratio;
    imgY = cy + (imgY - cy) * ratio;
    imgScale = nextScale;
    $m('seZoomVal').textContent = z.toFixed(2) + 'x';
    renderStage();
  });
  $m('seSens').addEventListener('input', (e) => { state.sens = parseInt(e.target.value, 10); if (!state.clean) { state.clean = true; state.ink = 'black'; syncCleanChips(); } rebuildAndRender(false); });
  $m('seBold').addEventListener('input', (e) => { state.bold = parseInt(e.target.value, 10); if (!state.clean) { state.clean = true; state.ink = 'black'; syncCleanChips(); } rebuildAndRender(false); });
  $m('seFineRot').addEventListener('input', (e) => { state.fineRot = parseInt(e.target.value, 10); rebuildAndRender(false); });
  $m('seSkew').addEventListener('input', (e) => { state.skew = parseInt(e.target.value, 10); rebuildAndRender(false); });

  // ================= MULTI-TOUCH PINCH, PAN, 8-POINT HANDLES & DOUBLE-TAP =================
  const activePtrs = new Map();
  let dragMode = null;
  let startPtr = { x: 0, y: 0 };
  let startImg = { x: 0, y: 0, scale: 1 };
  let startCrop = { x: 0, y: 0, w: 0, h: 0 };
  let startPinchDist = 0;
  let startPinchMid = { x: 0, y: 0 };
  let lastTapTime = 0;
  let wasSnappedV = false;
  let wasSnappedH = false;

  const MIN_CROP_W = 64, MIN_CROP_H = 34, PAD = 14, SNAP_DIST = 7;

  function getPinchInfo() {
    const pts = Array.from(activePtrs.values());
    const rect = viewport.getBoundingClientRect();
    return {
      dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1,
      mid: { x: (pts[0].x + pts[1].x) / 2 - rect.left, y: (pts[0].y + pts[1].y) / 2 - rect.top }
    };
  }

  viewport.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    viewport.setPointerCapture(e.pointerId);
    activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    hintPill.style.opacity = '0';

    if (activePtrs.size === 2) {
      dragMode = 'pinch';
      cropBox.classList.add('interacting');
      const p = getPinchInfo();
      startPinchDist = p.dist; startPinchMid = p.mid;
      startImg = { x: imgX, y: imgY, scale: imgScale };
      return;
    }

    const now = Date.now();
    if (now - lastTapTime < 280 && !e.target.closest('.ch-handle')) {
      lastTapTime = 0;
      fitCropBoxToViewport(); centerImageInCrop(); renderStage();
      haptic(10); showToast('View reset');
      return;
    }
    lastTapTime = now;

    const handle = e.target.closest('.ch-handle');
    dragMode = handle ? handle.dataset.dir : 'pan';
    cropBox.classList.add('interacting');
    startPtr = { x: e.clientX, y: e.clientY };
    startImg = { x: imgX, y: imgY, scale: imgScale };
    startCrop = { ...crop };
  });

  viewport.addEventListener('pointermove', (e) => {
    if (!activePtrs.has(e.pointerId)) return;
    activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (dragMode === 'pinch' && activePtrs.size >= 2) {
      const p = getPinchInfo();
      const nextScale = Math.max(baseScale * 0.4, Math.min(baseScale * 4.5, startImg.scale * (p.dist / startPinchDist)));
      const ratio = nextScale / startImg.scale;
      imgScale = nextScale;
      imgX = p.mid.x + (startImg.x - startPinchMid.x) * ratio;
      imgY = p.mid.y + (startImg.y - startPinchMid.y) * ratio;
      syncZoomSlider(); renderStage();
      return;
    }

    if (dragMode === 'pan') {
      imgX = startImg.x + (e.clientX - startPtr.x);
      imgY = startImg.y + (e.clientY - startPtr.y);
      renderStage();
      return;
    }

    if (dragMode && dragMode !== 'pinch') {
      const dx = e.clientX - startPtr.x, dy = e.clientY - startPtr.y;
      let { x, y, w, h } = startCrop;
      const right = startCrop.x + startCrop.w, bottom = startCrop.y + startCrop.h;
      const ratio = getActiveAspect();

      if (dragMode.includes('e')) w = Math.max(MIN_CROP_W, Math.min(vpW - PAD - x, startCrop.w + dx));
      if (dragMode.includes('s')) h = Math.max(MIN_CROP_H, Math.min(vpH - PAD - y, startCrop.h + dy));
      if (dragMode.includes('w')) { const nx = Math.max(PAD, Math.min(right - MIN_CROP_W, startCrop.x + dx)); w = right - nx; x = nx; }
      if (dragMode.includes('n')) { const ny = Math.max(PAD, Math.min(bottom - MIN_CROP_H, startCrop.y + dy)); h = bottom - ny; y = ny; }

      if (ratio) {
        if (dragMode === 'n' || dragMode === 's') { w = h * ratio; x = startCrop.x + (startCrop.w - w) / 2; }
        else { h = w / ratio; if (dragMode === 'e' || dragMode === 'w') y = startCrop.y + (startCrop.h - h) / 2; }
        if (dragMode.includes('n')) y = bottom - h;
        if (dragMode.includes('w')) x = right - w;
        if (x < PAD) { x = PAD; w = Math.min(vpW - PAD * 2, w); h = w / ratio; }
        if (y < PAD) { y = PAD; h = Math.min(vpH - PAD * 2, h); w = h * ratio; }
        if (x + w > vpW - PAD) { w = vpW - PAD - x; h = w / ratio; }
        if (y + h > vpH - PAD) { h = vpH - PAD - y; w = h * ratio; }
      }

      const snapToV = Math.abs(x + w / 2 - vpW / 2) < SNAP_DIST;
      const snapToH = Math.abs(y + h / 2 - vpH / 2) < SNAP_DIST;
      if (snapToV) { x = vpW / 2 - w / 2; if (!wasSnappedV) haptic(6); }
      if (snapToH) { y = vpH / 2 - h / 2; if (!wasSnappedH) haptic(6); }
      wasSnappedV = snapToV; wasSnappedH = snapToH;
      snapV.classList.toggle('show', snapToV);
      snapH.classList.toggle('show', snapToH);

      crop = { x, y, w: Math.max(MIN_CROP_W, w), h: Math.max(MIN_CROP_H, h) };
      syncZoomSlider(); renderStage();
    }
  });

  function endPointer(e) {
    activePtrs.delete(e.pointerId);
    if (activePtrs.size === 0) {
      dragMode = null; cropBox.classList.remove('interacting');
      snapV.classList.remove('show'); snapH.classList.remove('show');
      wasSnappedV = false; wasSnappedH = false;
    } else if (activePtrs.size === 1 && dragMode === 'pinch') {
      const pt = Array.from(activePtrs.values())[0];
      dragMode = 'pan'; startPtr = { x: pt.x, y: pt.y }; startImg = { x: imgX, y: imgY, scale: imgScale };
    }
  }
  viewport.addEventListener('pointerup', endPointer);
  viewport.addEventListener('pointercancel', endPointer);

  // ================= DRAW PAD ENGINE =================
  function redrawPad() {
    drawCtx.fillStyle = '#ffffff';
    drawCtx.fillRect(0, 0, drawCanvas.width, drawCanvas.height);
    drawHint.classList.toggle('hidden', strokes.length > 0);
    for (const s of strokes) {
      if (s.points.length < 1) continue;
      drawCtx.strokeStyle = s.color; drawCtx.fillStyle = s.color;
      drawCtx.lineWidth = s.width; drawCtx.lineCap = 'round'; drawCtx.lineJoin = 'round';
      if (s.points.length === 1) {
        drawCtx.beginPath(); drawCtx.arc(s.points[0].x, s.points[0].y, s.width / 2, 0, Math.PI * 2); drawCtx.fill(); continue;
      }
      drawCtx.beginPath(); drawCtx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length - 1; i++) {
        const mx = (s.points[i].x + s.points[i + 1].x) / 2;
        const my = (s.points[i].y + s.points[i + 1].y) / 2;
        drawCtx.quadraticCurveTo(s.points[i].x, s.points[i].y, mx, my);
      }
      const last = s.points[s.points.length - 1];
      drawCtx.lineTo(last.x, last.y); drawCtx.stroke();
    }
  }

  function getPadPoint(e) {
    const rect = drawCanvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * drawCanvas.width, y: ((e.clientY - rect.top) / rect.height) * drawCanvas.height };
  }

  drawCanvas.addEventListener('pointerdown', (e) => {
    e.preventDefault(); drawCanvas.setPointerCapture(e.pointerId);
    currentStroke = { color: drawInk, width: penSize, points: [getPadPoint(e)] };
    strokes.push(currentStroke); redrawPad();
  });
  drawCanvas.addEventListener('pointermove', (e) => {
    if (!currentStroke) return;
    currentStroke.points.push(getPadPoint(e)); redrawPad();
  });
  const endDraw = () => { currentStroke = null; };
  drawCanvas.addEventListener('pointerup', endDraw);
  drawCanvas.addEventListener('pointercancel', endDraw);

  modal.querySelectorAll('#seDrawInkRow .chip[data-dink]').forEach((chip) => {
    chip.addEventListener('click', () => {
      modal.querySelectorAll('#seDrawInkRow .chip[data-dink]').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active'); drawInk = chip.dataset.dink;
    });
  });
  $m('sePenSize').addEventListener('input', (e) => { penSize = parseInt(e.target.value, 10); $m('sePenVal').textContent = penSize + 'px'; });
  $m('seUndo').addEventListener('click', () => { strokes.pop(); redrawPad(); });
  $m('seClear').addEventListener('click', () => { strokes = []; redrawPad(); });

  function close() { modal.classList.remove('open'); }
  $m('seCancel').addEventListener('click', close);

  $m('seApply').addEventListener('click', () => {
    if (mode === 'draw') {
      if (strokes.length === 0) { showToast('Draw a signature first'); return; }
      const w = drawCanvas.width, h = drawCanvas.height;
      const d = drawCtx.getImageData(0, 0, w, h).data;
      let minX = w, minY = h, maxX = 0, maxY = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) {
            if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
      }
      const pad = 20;
      const sx = Math.max(0, minX - pad), sy = Math.max(0, minY - pad);
      const sw = Math.max(20, Math.min(w - sx, maxX - minX + pad * 2));
      const sh = Math.max(20, Math.min(h - sy, maxY - minY + pad * 2));
      const out = document.createElement('canvas');
      out.width = sw; out.height = sh;
      out.getContext('2d').drawImage(drawCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
      const img = new Image();
      img.onload = () => { haptic(12); onApply(img); close(); };
      img.src = out.toDataURL('image/png');
      return;
    }

    if (!processedCanvas) { close(); return; }
    const iw = processedCanvas.width, ih = processedCanvas.height;
    const imgLeft = imgX - (iw * imgScale) / 2, imgTop = imgY - (ih * imgScale) / 2;
    const outW = Math.max(20, Math.round(crop.w / imgScale));
    const outH = Math.max(12, Math.round(crop.h / imgScale));

    const out = document.createElement('canvas');
    out.width = outW; out.height = outH;
    const octx = out.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, outW, outH);

    const dx = (imgLeft - crop.x) / imgScale;
    const dy = (imgTop - crop.y) / imgScale;
    octx.drawImage(processedCanvas, dx, dy, iw, ih);

    const img = new Image();
    img.onload = () => { haptic(12); onApply(img); close(); };
    img.src = out.toDataURL('image/jpeg', 0.95);
  });

  return {
    openImage(img, keepPreviousEdits = false, layoutAspect = 3.0) {
      rawImg = img;
      slotAspect = layoutAspect || 3.0;
      if (!keepPreviousEdits) resetPhotoState();
      hintPill.style.opacity = '1';
      setMode('photo');
      modal.classList.add('open');
      void modal.offsetHeight; // Force immediate repaint (fixes stall after async HEIC decode)
      requestAnimationFrame(() => {
        rebuildAndRender(!keepPreviousEdits);
        setTimeout(() => rebuildAndRender(!keepPreviousEdits), 140);
      });
    },
    openDraw() {
      setMode('draw');
      modal.classList.add('open');
      void modal.offsetHeight;
      redrawPad();
    }
  };
}
