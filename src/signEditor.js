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

    <!-- PHOTO / CROP STAGE -->
    <div class="crop-stage-wrap glass" id="seStageWrap" style="position:relative;">
      <div class="crop-live-pill" id="seLivePill">Free Crop</div>
      <div class="crop-canvas-shell" id="seShell">
        <canvas id="seCanvas"></canvas>
        <div class="crop-box-v3" id="seCropBox">
          <div class="crop-grid"></div>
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
      <div class="chip-row">
        <button class="chip" id="seMatchLayout"><i data-lucide="target"></i> Match Layout</button>
        <button class="chip active" id="seCleanToggle"><i data-lucide="sparkles"></i> Shadow-Free</button>
        <button class="chip" id="seAutoTrim"><i data-lucide="crop"></i> Auto-Trim</button>
        <button class="chip" id="seRotL"><i data-lucide="rotate-ccw"></i> -90°</button>
        <button class="chip" id="seRotR"><i data-lucide="rotate-cw"></i> +90°</button>
        <button class="chip" id="seFlipH"><i data-lucide="flip-horizontal"></i> Flip</button>
        <button class="chip" id="seReset">Reset</button>
      </div>

      <div class="chip-row" id="seInkRow">
        <button class="chip active" data-ink="black"><i data-lucide="circle" class="lc-ic sm dot-black"></i> Pure Black</button>
        <button class="chip" data-ink="blue"><i data-lucide="circle" class="lc-ic sm dot-blue"></i> Ballpoint Blue</button>
        <button class="chip" data-ink="original"><i data-lucide="palette"></i> Original Ink</button>
      </div>

      <div class="grid-2">
        <div class="control" style="margin:0;">
          <label>Paper Clean <span id="seSensVal">26</span></label>
          <input type="range" id="seSens" min="8" max="75" step="1" value="26" />
        </div>
        <div class="control" style="margin:0;">
          <label>Ink Boldness <span id="seBoldVal">1</span></label>
          <input type="range" id="seBold" min="0" max="2" step="1" value="1" />
        </div>
      </div>
      <div class="grid-2">
        <div class="control" style="margin:0;">
          <label>Fine Angle <span id="seFineRotVal">0°</span></label>
          <input type="range" id="seFineRot" min="-25" max="25" step="1" value="0" />
        </div>
        <div class="control" style="margin:0;">
          <label>Deskew Slant <span id="seSkewVal">0°</span></label>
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
  const seCanvas = $m('seCanvas');
  const seCtx = seCanvas.getContext('2d');
  const cropBox = $m('seCropBox');
  const stageWrap = $m('seStageWrap');
  const drawWrap = $m('seDrawWrap');
  const drawCanvas = $m('seDrawCanvas');
  const drawCtx = drawCanvas.getContext('2d');
  const drawHint = $m('seDrawHint');
  const livePill = $m('seLivePill');

  let mode = 'photo';
  let rawImg = null;
  let stageW = 240;
  let stageH = 140;
  let slotAspect = 3.0;
  let lockLayout = false;
  let crop = { x: 0, y: 0, w: 240, h: 140 };
  let state = { rot90: 0, fineRot: 0, skew: 0, flipH: 1, clean: true, ink: 'black', sens: 26, bold: 1 };

  let strokes = [];
  let currentStroke = null;
  let drawInk = '#0f172a';
  let penSize = 6;

  const haptic = (ms = 8) => { if (navigator.vibrate) navigator.vibrate(ms); };

  function setMode(nextMode) {
    mode = nextMode;
    const isDraw = mode === 'draw';
    $m('seModePhoto').classList.toggle('active', !isDraw);
    $m('seModeDraw').classList.toggle('active', isDraw);
    stageWrap.style.display = isDraw ? 'none' : 'flex';
    drawWrap.style.display = isDraw ? 'flex' : 'none';
    $m('sePhotoControls').style.display = isDraw ? 'none' : 'flex';
    $m('seDrawControls').style.display = isDraw ? 'flex' : 'none';
    if (!isDraw && rawImg) requestAnimationFrame(() => drawPhotoPreview(false));
    else if (isDraw) redrawPad();
  }

  $m('seModePhoto').addEventListener('click', () => {
    if (!rawImg) { showToast('Pick a signature image first'); return; }
    setMode('photo');
  });
  $m('seModeDraw').addEventListener('click', () => setMode('draw'));

  function resetPhotoState() {
    state = { rot90: 0, fineRot: 0, skew: 0, flipH: 1, clean: true, ink: 'black', sens: 26, bold: 1 };
    $m('seFineRot').value = 0; $m('seSkew').value = 0;
    lockLayout = false;
    $m('seMatchLayout').classList.remove('active');
    $m('seSens').value = 26;
    $m('seBold').value = 1;
    $m('seCleanToggle').classList.add('active');
    modal.querySelectorAll('#seInkRow .chip').forEach((c) => c.classList.remove('active'));
    modal.querySelector('#seInkRow .chip[data-ink="black"]').classList.add('active');
  }

  function renderProcessedSignature(maxDim) {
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

  function updateCropBoxUI() {
    cropBox.style.left = `${crop.x}px`;
    cropBox.style.top = `${crop.y}px`;
    cropBox.style.width = `${crop.w}px`;
    cropBox.style.height = `${crop.h}px`;
    if (seCanvas.width && stageW) {
      const pw = Math.round((crop.w / stageW) * seCanvas.width);
      const ph = Math.round((crop.h / stageH) * seCanvas.height);
      livePill.textContent = `${lockLayout ? 'Match Layout' : 'Free'} • ${pw} × ${ph} px`;
    }
  }

  function fitCropToSlotRatio() {
    let w = stageW * 0.92;
    let h = w / slotAspect;
    if (h > stageH * 0.92) {
      h = stageH * 0.92;
      w = h * slotAspect;
    }
    crop = { x: (stageW - w) / 2, y: (stageH - h) / 2, w, h };
    updateCropBoxUI();
  }

  function autoTrimCropBox(silent = false) {
    const w = seCanvas.width;
    const h = seCanvas.height;
    if (!w || !h) return;
    const d = seCtx.getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = 0, maxY = 0, found = false;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (d[idx] < 238 || d[idx + 1] < 238 || d[idx + 2] < 238) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          found = true;
        }
      }
    }

    if (!found) {
      if (!silent) showToast('No ink detected — lower Paper Clean');
      return;
    }

    const sx = stageW / w;
    const sy = stageH / h;
    const pad = 8;
    const x1 = Math.max(0, minX * sx - pad);
    const y1 = Math.max(0, minY * sy - pad);
    const x2 = Math.min(stageW, maxX * sx + pad);
    const y2 = Math.min(stageH, maxY * sy + pad);

    crop = { x: x1, y: y1, w: Math.max(40, x2 - x1), h: Math.max(28, y2 - y1) };
    updateCropBoxUI();
    if (!silent) { haptic(8); showToast('Auto-Trimmed whitespace'); }
  }

  function drawPhotoPreview(resetCrop = false) {
    if (!rawImg) return;
    $m('seSensVal').textContent = state.sens;
    $m('seBoldVal').textContent = state.bold;
    $m('seFineRotVal').textContent = state.fineRot + '°';
    $m('seSkewVal').textContent = state.skew + '°';

    const processed = renderProcessedSignature(720);
    const wrapRect = stageWrap.getBoundingClientRect();
    const maxW = Math.max(180, wrapRect.width - 24);
    const maxH = Math.max(150, wrapRect.height - 46);
    const scale = Math.min(maxW / processed.width, maxH / processed.height);

    stageW = Math.round(processed.width * scale);
    stageH = Math.round(processed.height * scale);

    seCanvas.width = processed.width;
    seCanvas.height = processed.height;
    seCanvas.style.width = `${stageW}px`;
    seCanvas.style.height = `${stageH}px`;
    seCtx.drawImage(processed, 0, 0);

    if (resetCrop) {
      crop = { x: stageW * 0.04, y: stageH * 0.04, w: stageW * 0.92, h: stageH * 0.92 };
      updateCropBoxUI();
      if (lockLayout) fitCropToSlotRatio();
      else if (state.clean) autoTrimCropBox(true);
    } else {
      crop.x = Math.max(0, Math.min(crop.x, stageW - 40));
      crop.y = Math.max(0, Math.min(crop.y, stageH - 28));
      crop.w = Math.min(crop.w, stageW - crop.x);
      crop.h = Math.min(crop.h, stageH - crop.y);
      updateCropBoxUI();
    }
  }

  $m('seMatchLayout').addEventListener('click', () => {
    lockLayout = !lockLayout;
    $m('seMatchLayout').classList.toggle('active', lockLayout);
    haptic(8);
    if (lockLayout) fitCropToSlotRatio();
    else updateCropBoxUI();
  });

  $m('seCleanToggle').addEventListener('click', () => {
    state.clean = !state.clean;
    $m('seCleanToggle').classList.toggle('active', state.clean);
    drawPhotoPreview(false);
  });
  $m('seAutoTrim').addEventListener('click', () => {
    lockLayout = false;
    $m('seMatchLayout').classList.remove('active');
    autoTrimCropBox(false);
  });
  $m('seRotL').addEventListener('click', () => { state.rot90 = (state.rot90 - 90) % 360; drawPhotoPreview(true); });
  $m('seRotR').addEventListener('click', () => { state.rot90 = (state.rot90 + 90) % 360; drawPhotoPreview(true); });
  $m('seFlipH').addEventListener('click', () => { state.flipH *= -1; drawPhotoPreview(false); });
  $m('seReset').addEventListener('click', () => { resetPhotoState(); drawPhotoPreview(true); showToast('Signature reset'); });

  modal.querySelectorAll('#seInkRow .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      modal.querySelectorAll('#seInkRow .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.ink = chip.dataset.ink;
      drawPhotoPreview(false);
    });
  });

  $m('seSens').addEventListener('input', (e) => { state.sens = parseInt(e.target.value); drawPhotoPreview(false); });
  $m('seBold').addEventListener('input', (e) => { state.bold = parseInt(e.target.value); drawPhotoPreview(false); });
  $m('seFineRot').addEventListener('input', (e) => { state.fineRot = parseInt(e.target.value); drawPhotoPreview(false); });
  $m('seSkew').addEventListener('input', (e) => { state.skew = parseInt(e.target.value); drawPhotoPreview(false); });

  // 8-Point Pointer Crop Interaction + Double-Tap Reset
  let dragMode = null;
  let startPtr = { x: 0, y: 0 };
  let startCrop = { x: 0, y: 0, w: 0, h: 0 };
  let lastTap = 0;

  cropBox.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const handle = e.target.closest('.ch-handle');
    const now = Date.now();
    if (!handle && now - lastTap < 280) {
      lastTap = 0;
      if (lockLayout) fitCropToSlotRatio();
      else autoTrimCropBox(false);
      return;
    }
    lastTap = now;

    dragMode = handle ? handle.dataset.dir : 'move';
    cropBox.classList.add('interacting');
    startPtr = { x: e.clientX, y: e.clientY };
    startCrop = { ...crop };
    cropBox.setPointerCapture(e.pointerId);
  });

  cropBox.addEventListener('pointermove', (e) => {
    if (!dragMode) return;
    const dx = e.clientX - startPtr.x;
    const dy = e.clientY - startPtr.y;

    if (dragMode === 'move') {
      crop.x = Math.max(0, Math.min(stageW - startCrop.w, startCrop.x + dx));
      crop.y = Math.max(0, Math.min(stageH - startCrop.h, startCrop.y + dy));
      updateCropBoxUI();
      return;
    }

    let { x, y, w, h } = startCrop;
    const right = startCrop.x + startCrop.w;
    const bottom = startCrop.y + startCrop.h;

    if (dragMode.includes('e')) w = Math.max(36, Math.min(stageW - x, startCrop.w + dx));
    if (dragMode.includes('s')) h = Math.max(24, Math.min(stageH - y, startCrop.h + dy));
    if (dragMode.includes('w')) {
      const nx = Math.max(0, Math.min(right - 36, startCrop.x + dx));
      w = right - nx; x = nx;
    }
    if (dragMode.includes('n')) {
      const ny = Math.max(0, Math.min(bottom - 24, startCrop.y + dy));
      h = bottom - ny; y = ny;
    }

    if (lockLayout) {
      if (dragMode === 'n' || dragMode === 's') {
        w = h * slotAspect;
        x = startCrop.x + (startCrop.w - w) / 2;
      } else {
        h = w / slotAspect;
      }
      if (dragMode.includes('n')) y = bottom - h;
      if (dragMode.includes('w')) x = right - w;
      if (x < 0) { x = 0; w = Math.min(stageW, w); h = w / slotAspect; }
      if (y < 0) { y = 0; h = Math.min(stageH, h); w = h * slotAspect; }
      if (x + w > stageW) { w = stageW - x; h = w / slotAspect; }
      if (y + h > stageH) { h = stageH - y; w = h * slotAspect; }
    }

    crop = { x, y, w: Math.max(36, w), h: Math.max(24, h) };
    updateCropBoxUI();
  });

  const endCrop = () => { dragMode = null; cropBox.classList.remove('interacting'); };
  cropBox.addEventListener('pointerup', endCrop);
  cropBox.addEventListener('pointercancel', endCrop);

  // ================= DRAW PAD ENGINE =================
  function redrawPad() {
    drawCtx.fillStyle = '#ffffff';
    drawCtx.fillRect(0, 0, drawCanvas.width, drawCanvas.height);
    drawHint.classList.toggle('hidden', strokes.length > 0);
    for (const s of strokes) {
      if (s.points.length < 1) continue;
      drawCtx.strokeStyle = s.color;
      drawCtx.fillStyle = s.color;
      drawCtx.lineWidth = s.width;
      drawCtx.lineCap = 'round';
      drawCtx.lineJoin = 'round';
      if (s.points.length === 1) {
        drawCtx.beginPath();
        drawCtx.arc(s.points[0].x, s.points[0].y, s.width / 2, 0, Math.PI * 2);
        drawCtx.fill();
        continue;
      }
      drawCtx.beginPath();
      drawCtx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length - 1; i++) {
        const mx = (s.points[i].x + s.points[i + 1].x) / 2;
        const my = (s.points[i].y + s.points[i + 1].y) / 2;
        drawCtx.quadraticCurveTo(s.points[i].x, s.points[i].y, mx, my);
      }
      const last = s.points[s.points.length - 1];
      drawCtx.lineTo(last.x, last.y);
      drawCtx.stroke();
    }
  }

  function getPadPoint(e) {
    const rect = drawCanvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * drawCanvas.width,
      y: ((e.clientY - rect.top) / rect.height) * drawCanvas.height
    };
  }

  drawCanvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    drawCanvas.setPointerCapture(e.pointerId);
    currentStroke = { color: drawInk, width: penSize, points: [getPadPoint(e)] };
    strokes.push(currentStroke);
    redrawPad();
  });
  drawCanvas.addEventListener('pointermove', (e) => {
    if (!currentStroke) return;
    currentStroke.points.push(getPadPoint(e));
    redrawPad();
  });
  const endDraw = () => { currentStroke = null; };
  drawCanvas.addEventListener('pointerup', endDraw);
  drawCanvas.addEventListener('pointercancel', endDraw);

  modal.querySelectorAll('#seDrawInkRow .chip[data-dink]').forEach((chip) => {
    chip.addEventListener('click', () => {
      modal.querySelectorAll('#seDrawInkRow .chip[data-dink]').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      drawInk = chip.dataset.dink;
    });
  });
  $m('sePenSize').addEventListener('input', (e) => {
    penSize = parseInt(e.target.value);
    $m('sePenVal').textContent = penSize + 'px';
  });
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
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      const pad = 20;
      const sx = Math.max(0, minX - pad);
      const sy = Math.max(0, minY - pad);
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

    if (!rawImg) { close(); return; }
    const full = renderProcessedSignature(1100);
    const rx = full.width / stageW;
    const ry = full.height / stageH;

    const sx = Math.max(0, Math.round(crop.x * rx));
    const sy = Math.max(0, Math.round(crop.y * ry));
    const sw = Math.max(10, Math.min(full.width - sx, Math.round(crop.w * rx)));
    const sh = Math.max(10, Math.min(full.height - sy, Math.round(crop.h * ry)));

    const out = document.createElement('canvas');
    out.width = sw; out.height = sh;
    out.getContext('2d').drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);

    const img = new Image();
    img.onload = () => { haptic(12); onApply(img); close(); };
    img.src = out.toDataURL('image/png');
  });

  return {
    openImage(img, keepPreviousEdits = false, layoutAspect = 3.0) {
      rawImg = img;
      slotAspect = layoutAspect || 3.0;
      if (!keepPreviousEdits) resetPhotoState();
      setMode('photo');
      modal.classList.add('open');
      requestAnimationFrame(() => drawPhotoPreview(!keepPreviousEdits));
    },
    openDraw() {
      setMode('draw');
      modal.classList.add('open');
      redrawPad();
    }
  };
}
