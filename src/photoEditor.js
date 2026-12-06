import { refreshIcons } from './icons.js';
export function createPhotoEditor(onApply, showToast) {
  const modal = document.createElement('div');
  modal.id = 'photoEditorModal';
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-header glass">
      <button class="modal-btn cancel" id="peCancel">Cancel</button>
      <h2>Photo Studio</h2>
      <button class="modal-btn apply" id="peApply"><i data-lucide="check"></i> Apply</button>
    </div>

    <div class="crop-stage-wrap glass" id="peStageWrap" style="padding:8px;">
      <div class="crop-viewport" id="peViewport">
        <canvas id="peCanvas"></canvas>
        <div class="snap-line v" id="peSnapV"></div>
        <div class="snap-line h" id="peSnapH"></div>
        <div class="crop-live-pill" id="peLivePill">Match Layout</div>
        <div class="crop-hint-pill" id="peHintPill">Drag to pan • Pinch to zoom • Double-tap reset</div>

        <div class="crop-box-v3" id="peCropBox">
          <div class="crop-grid"></div>
          <svg class="bio-guide visible" id="peBioGuide" viewBox="0 0 100 120" preserveAspectRatio="none">
            <ellipse cx="50" cy="43" rx="23" ry="28" fill="none" stroke="rgba(56,189,248,0.85)" stroke-width="1.2" stroke-dasharray="3 2.5"/>
            <line x1="22" y1="42" x2="78" y2="42" stroke="rgba(255,255,255,0.45)" stroke-width="0.7" stroke-dasharray="2 2"/>
            <path d="M 10 118 C 12 86, 30 78, 50 78 C 70 78, 88 86, 90 118" fill="none" stroke="rgba(56,189,248,0.8)" stroke-width="1.2" stroke-dasharray="3 2.5"/>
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

    <div class="editor-controls glass">
      <div class="chip-row" id="peRatioRow">
        <button class="chip active" data-ratio="layout"><i data-lucide="target"></i> Match Layout</button>
        <button class="chip" data-ratio="free">Free</button>
        <button class="chip" data-ratio="passport">Passport (3.5:4.5)</button>
        <button class="chip" data-ratio="3:4">3:4</button>
        <button class="chip" data-ratio="1:1">1:1</button>
      </div>

      <div class="chip-row">
        <button class="chip active" id="peGuideToggle"><i data-lucide="user"></i> Face Guide</button>
        <button class="chip" id="peStudioLight"><i data-lucide="sparkles"></i> Studio Light</button>
        <button class="chip" id="peRotL"><i data-lucide="rotate-ccw"></i> -90°</button>
        <button class="chip" id="peRotR"><i data-lucide="rotate-cw"></i> +90°</button>
        <button class="chip" id="peFlipH"><i data-lucide="flip-horizontal"></i> Flip</button>
        <button class="chip" id="peReset">Reset</button>
      </div>

      <div class="chip-row" id="peBgRow">
        <button class="chip active" data-bg="none">Original BG</button>
        <button class="chip" data-bg="white"><span class="bg-swatch" style="background:#ffffff;"></span>Clean White</button>
        <button class="chip" data-bg="blue"><span class="bg-swatch" style="background:#dbeafe;"></span>Passport Blue</button>
        <button class="chip" data-bg="grey"><span class="bg-swatch" style="background:#e2e8f0;"></span>Studio Grey</button>
      </div>

      <div class="control" id="peBgTolBox" style="margin:0;display:none;">
        <label>BG Cleanup Strength <span id="peBgTolVal">42</span></label>
        <input type="range" id="peBgTol" min="15" max="95" step="1" value="42" />
      </div>

      <div class="grid-2">
        <div class="control" style="margin:0;">
          <label>Zoom <span id="peZoomVal">1.00x</span></label>
          <input type="range" id="peZoom" min="1" max="4" step="0.01" value="1" />
        </div>
        <div class="control" style="margin:0;">
          <label>Straighten <span id="peStrVal">0°</span></label>
          <input type="range" id="peStr" min="-45" max="45" step="1" value="0" />
        </div>
      </div>

      <div class="grid-3">
        <div class="control" style="margin:0;">
          <label>Bright <span id="peBriVal">100%</span></label>
          <input type="range" id="peBri" min="55" max="155" step="1" value="100" />
        </div>
        <div class="control" style="margin:0;">
          <label>Contrast <span id="peConVal">100%</span></label>
          <input type="range" id="peCon" min="55" max="165" step="1" value="100" />
        </div>
        <div class="control" style="margin:0;">
          <label>Color <span id="peSatVal">100%</span></label>
          <input type="range" id="peSat" min="0" max="175" step="1" value="100" />
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  refreshIcons(modal);

  const $m = (id) => modal.querySelector('#' + id);
  const viewport = $m('peViewport');
  const peCanvas = $m('peCanvas');
  const peCtx = peCanvas.getContext('2d');
  const cropBox = $m('peCropBox');
  const bioGuide = $m('peBioGuide');
  const livePill = $m('peLivePill');
  const hintPill = $m('peHintPill');
  const snapV = $m('peSnapV');
  const snapH = $m('peSnapH');

  let rawImg = null;
  let transformedCanvas = null;
  let vpW = 300;
  let vpH = 260;
  let slotAspect = 300 / 292;
  let aspectMode = 'layout';
  let aspect = slotAspect;
  let showGuide = true;

  let crop = { x: 40, y: 20, w: 220, h: 220 };
  let imgX = 150;
  let imgY = 130;
  let imgScale = 1;
  let minScale = 0.2;

  let state = { rot90: 0, straighten: 0, flipH: 1, bri: 100, con: 100, sat: 100, bgMode: 'none', bgTol: 42, studioLight: false };

  const haptic = (ms = 8) => { if (navigator.vibrate) navigator.vibrate(ms); };

  function getActiveAspect() {
    if (aspectMode === 'free') return null;
    if (aspectMode === 'layout') return slotAspect;
    if (aspectMode === 'passport') return 3.5 / 4.5;
    if (aspectMode === '3:4') return 3 / 4;
    if (aspectMode === '1:1') return 1;
    return null;
  }

  function resetState() {
    state = { rot90: 0, straighten: 0, flipH: 1, bri: 100, con: 100, sat: 100, bgMode: 'none', bgTol: 42, studioLight: false };
    aspectMode = 'layout';
    aspect = getActiveAspect();
    $m('peStr').value = 0;
    $m('peBri').value = 100;
    $m('peCon').value = 100;
    $m('peSat').value = 100;
    $m('peBgTol').value = 42;
    $m('peBgTolBox').style.display = 'none';
    $m('peStudioLight').classList.remove('active');
    modal.querySelectorAll('#peRatioRow .chip').forEach((c) => c.classList.remove('active'));
    modal.querySelector('#peRatioRow .chip[data-ratio="layout"]').classList.add('active');
    modal.querySelectorAll('#peBgRow .chip').forEach((c) => c.classList.remove('active'));
    modal.querySelector('#peBgRow .chip[data-bg="none"]').classList.add('active');
  }

  // Border-Connected Soft Background Cleanup (Rescues dull/uneven walls)
  function applyBackdropCleanup(canvasEl, bgMode, tol) {
    const bgColors = {
      white: [255, 255, 255],
      blue: [219, 234, 254],
      grey: [226, 232, 240]
    };
    const targetRGB = bgColors[bgMode];
    if (!targetRGB) return;

    const w = canvasEl.width;
    const h = canvasEl.height;
    const cctx = canvasEl.getContext('2d');
    const imgData = cctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    // Sample top-left, top-right, and upper-side wall pixels
    const samplePts = [
      [2, 2], [w - 3, 2], [Math.round(w * 0.12), 2], [Math.round(w * 0.88), 2],
      [2, Math.round(h * 0.25)], [w - 3, Math.round(h * 0.25)]
    ];
    let sr = 0, sg = 0, sb = 0;
    for (const [sx, sy] of samplePts) {
      const idx = (Math.max(0, Math.min(h - 1, sy)) * w + Math.max(0, Math.min(w - 1, sx))) * 4;
      sr += d[idx]; sg += d[idx + 1]; sb += d[idx + 2];
    }
    sr /= samplePts.length; sg /= samplePts.length; sb /= samplePts.length;

    // BFS flood-fill from image border so face/clothes inside aren't touched
    const visited = new Uint8Array(w * h);
    const alphaMask = new Float32Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0, tail = 0;
    const maxDist = tol * 1.85;

    function pushIfBg(x, y) {
      const p = y * w + x;
      if (visited[p]) return;
      const i = p * 4;
      const dist = Math.hypot(d[i] - sr, d[i + 1] - sg, d[i + 2] - sb);
      if (dist <= maxDist) {
        visited[p] = 1;
        alphaMask[p] = dist < maxDist * 0.65 ? 1 : (maxDist - dist) / (maxDist * 0.35);
        queue[tail++] = p;
      }
    }

    for (let x = 0; x < w; x++) { pushIfBg(x, 0); pushIfBg(x, 1); }
    for (let y = 0; y < Math.round(h * 0.72); y++) { pushIfBg(0, y); pushIfBg(w - 1, y); }

    while (head < tail) {
      const p = queue[head++];
      const x = p % w;
      const y = (p - x) / w;
      if (x > 0) pushIfBg(x - 1, y);
      if (x < w - 1) pushIfBg(x + 1, y);
      if (y > 0) pushIfBg(x, y - 1);
      if (y < h - 1) pushIfBg(x, y + 1);
    }

    for (let p = 0; p < w * h; p++) {
      const a = alphaMask[p];
      if (a > 0) {
        const i = p * 4;
        d[i] = Math.round(d[i] * (1 - a) + targetRGB[0] * a);
        d[i + 1] = Math.round(d[i + 1] * (1 - a) + targetRGB[1] * a);
        d[i + 2] = Math.round(d[i + 2] * (1 - a) + targetRGB[2] * a);
      }
    }
    cctx.putImageData(imgData, 0, 0);
  }

  function buildTransformedCanvas(maxDim = 1100) {
    if (!rawImg) return null;
    const swap = Math.abs(state.rot90) % 180 === 90;
    let baseW = swap ? rawImg.height : rawImg.width;
    let baseH = swap ? rawImg.width : rawImg.height;
    const s = Math.min(1, maxDim / Math.max(baseW, baseH));
    baseW = Math.max(10, Math.round(baseW * s));
    baseH = Math.max(10, Math.round(baseH * s));

    const off = document.createElement('canvas');
    off.width = baseW;
    off.height = baseH;
    const octx = off.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, baseW, baseH);

    octx.save();
    octx.translate(baseW / 2, baseH / 2);
    octx.rotate(((state.rot90 + state.straighten) * Math.PI) / 180);
    octx.scale(state.flipH, 1);
    const bri = state.studioLight ? Math.min(155, state.bri + 10) : state.bri;
    const con = state.studioLight ? Math.min(165, state.con + 12) : state.con;
    const sat = state.studioLight ? Math.min(175, state.sat + 8) : state.sat;
    octx.filter = `brightness(${bri}%) contrast(${con}%) saturate(${sat}%)`;
    const drawW = swap ? baseH : baseW;
    const drawH = swap ? baseW : baseH;
    octx.drawImage(rawImg, -drawW / 2, -drawH / 2, drawW, drawH);
    octx.restore();

    if (state.bgMode !== 'none') {
      applyBackdropCleanup(off, state.bgMode, state.bgTol);
    }
    return off;
  }

  function fitCropBoxToViewport() {
    const padX = 24, padY = 34;
    const availW = Math.max(120, vpW - padX * 2);
    const availH = Math.max(120, vpH - padY * 2);
    const ratio = getActiveAspect();

    let w, h;
    if (!ratio) {
      const imgR = transformedCanvas ? transformedCanvas.width / transformedCanvas.height : 1;
      w = availW; h = w / imgR;
      if (h > availH) { h = availH; w = h * imgR; }
    } else {
      w = availW; h = w / ratio;
      if (h > availH) { h = availH; w = h * ratio; }
    }
    crop = { x: (vpW - w) / 2, y: (vpH - h) / 2, w, h };
  }

  function ensureImageCoversCrop(centerReset = false) {
    if (!transformedCanvas) return;
    const iw = transformedCanvas.width;
    const ih = transformedCanvas.height;
    minScale = Math.max(crop.w / iw, crop.h / ih);
    if (centerReset || imgScale < minScale) imgScale = minScale;
    if (imgScale > minScale * 4.5) imgScale = minScale * 4.5;
    if (centerReset) { imgX = crop.x + crop.w / 2; imgY = crop.y + crop.h / 2; }

    const halfW = (iw * imgScale) / 2;
    const halfH = (ih * imgScale) / 2;
    imgX = Math.max(crop.x + crop.w - halfW, Math.min(crop.x + halfW, imgX));
    imgY = Math.max(crop.y + crop.h - halfH, Math.min(crop.y + halfH, imgY));

    const zoomRatio = imgScale / minScale;
    $m('peZoom').value = Math.min(4, Math.max(1, zoomRatio)).toFixed(2);
    $m('peZoomVal').textContent = zoomRatio.toFixed(2) + 'x';
  }

  function updateCropBoxUI() {
    cropBox.style.left = `${crop.x}px`;
    cropBox.style.top = `${crop.y}px`;
    cropBox.style.width = `${crop.w}px`;
    cropBox.style.height = `${crop.h}px`;
    if (transformedCanvas) {
      const outW = Math.round(crop.w / imgScale);
      const outH = Math.round(crop.h / imgScale);
      const label = aspectMode === 'layout' ? 'Match Layout' : aspectMode.toUpperCase();
      livePill.textContent = `${label} • ${outW} × ${outH} px`;
    }
  }

  function renderStage() {
    if (!transformedCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    peCanvas.width = Math.round(vpW * dpr);
    peCanvas.height = Math.round(vpH * dpr);
    peCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    peCtx.clearRect(0, 0, vpW, vpH);
    const dw = transformedCanvas.width * imgScale;
    const dh = transformedCanvas.height * imgScale;
    peCtx.drawImage(transformedCanvas, imgX - dw / 2, imgY - dh / 2, dw, dh);
    updateCropBoxUI();
  }

  function rebuildAndRender(resetCrop = false) {
    if (!rawImg) return;
    $m('peStrVal').textContent = state.straighten + '°';
    $m('peBriVal').textContent = state.bri + '%';
    $m('peConVal').textContent = state.con + '%';
    $m('peSatVal').textContent = state.sat + '%';
    $m('peBgTolVal').textContent = state.bgTol;

    vpW = Math.max(220, viewport.clientWidth);
    vpH = Math.max(220, viewport.clientHeight);

    transformedCanvas = buildTransformedCanvas(state.bgMode === 'none' ? 1200 : 750);
    if (resetCrop) { fitCropBoxToViewport(); ensureImageCoversCrop(true); }
    else { ensureImageCoversCrop(false); }
    renderStage();
  }

  modal.querySelectorAll('#peRatioRow .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      modal.querySelectorAll('#peRatioRow .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      aspectMode = chip.dataset.ratio;
      aspect = getActiveAspect();
      haptic(8);
      fitCropBoxToViewport();
      ensureImageCoversCrop(true);
      renderStage();
    });
  });

  modal.querySelectorAll('#peBgRow .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      modal.querySelectorAll('#peBgRow .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.bgMode = chip.dataset.bg;
      $m('peBgTolBox').style.display = state.bgMode === 'none' ? 'none' : 'block';
      haptic(8);
      rebuildAndRender(false);
    });
  });

  $m('peBgTol').addEventListener('input', (e) => { state.bgTol = parseInt(e.target.value); rebuildAndRender(false); });

  $m('peGuideToggle').addEventListener('click', () => {
    showGuide = !showGuide;
    $m('peGuideToggle').classList.toggle('active', showGuide);
    bioGuide.classList.toggle('visible', showGuide);
    haptic(6);
  });

  $m('peStudioLight').addEventListener('click', () => {
    state.studioLight = !state.studioLight;
    $m('peStudioLight').classList.toggle('active', state.studioLight);
    haptic(10);
    rebuildAndRender(false);
    showToast(state.studioLight ? 'Studio Lighting ON' : 'Studio Lighting OFF');
  });

  $m('peRotL').addEventListener('click', () => { state.rot90 = (state.rot90 - 90) % 360; haptic(8); rebuildAndRender(true); });
  $m('peRotR').addEventListener('click', () => { state.rot90 = (state.rot90 + 90) % 360; haptic(8); rebuildAndRender(true); });
  $m('peFlipH').addEventListener('click', () => { state.flipH *= -1; haptic(8); rebuildAndRender(false); });
  $m('peReset').addEventListener('click', () => { resetState(); haptic(10); rebuildAndRender(true); showToast('Photo reset'); });

  $m('peZoom').addEventListener('input', (e) => {
    const z = parseFloat(e.target.value);
    const oldScale = imgScale;
    const nextScale = minScale * z;
    const cx = crop.x + crop.w / 2, cy = crop.y + crop.h / 2;
    const ratio = nextScale / oldScale;
    imgX = cx + (imgX - cx) * ratio;
    imgY = cy + (imgY - cy) * ratio;
    imgScale = nextScale;
    ensureImageCoversCrop(false);
    renderStage();
  });
  $m('peStr').addEventListener('input', (e) => { state.straighten = parseInt(e.target.value); rebuildAndRender(false); });
  $m('peBri').addEventListener('input', (e) => { state.bri = parseInt(e.target.value); rebuildAndRender(false); });
  $m('peCon').addEventListener('input', (e) => { state.con = parseInt(e.target.value); rebuildAndRender(false); });
  $m('peSat').addEventListener('input', (e) => { state.sat = parseInt(e.target.value); rebuildAndRender(false); });

  const activePtrs = new Map();
  let mode = null;
  let startPtr = { x: 0, y: 0 };
  let startImg = { x: 0, y: 0, scale: 1 };
  let startCrop = { x: 0, y: 0, w: 0, h: 0 };
  let startPinchDist = 0;
  let startPinchMid = { x: 0, y: 0 };
  let lastTapTime = 0;
  let wasSnappedV = false, wasSnappedH = false;

  const MIN_CROP = 64, PAD = 14, SNAP_DIST = 7;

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
      mode = 'pinch';
      cropBox.classList.add('interacting');
      const p = getPinchInfo();
      startPinchDist = p.dist; startPinchMid = p.mid;
      startImg = { x: imgX, y: imgY, scale: imgScale };
      return;
    }

    const now = Date.now();
    if (now - lastTapTime < 280 && !e.target.closest('.ch-handle')) {
      lastTapTime = 0;
      fitCropBoxToViewport(); ensureImageCoversCrop(true); renderStage();
      haptic(10); showToast('View reset');
      return;
    }
    lastTapTime = now;

    const handle = e.target.closest('.ch-handle');
    mode = handle ? handle.dataset.dir : 'pan';
    cropBox.classList.add('interacting');
    startPtr = { x: e.clientX, y: e.clientY };
    startImg = { x: imgX, y: imgY, scale: imgScale };
    startCrop = { ...crop };
  });

  viewport.addEventListener('pointermove', (e) => {
    if (!activePtrs.has(e.pointerId)) return;
    activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (mode === 'pinch' && activePtrs.size >= 2) {
      const p = getPinchInfo();
      const nextScale = startImg.scale * (p.dist / startPinchDist);
      const ratio = nextScale / startImg.scale;
      imgScale = nextScale;
      imgX = p.mid.x + (startImg.x - startPinchMid.x) * ratio;
      imgY = p.mid.y + (startImg.y - startPinchMid.y) * ratio;
      ensureImageCoversCrop(false); renderStage();
      return;
    }

    if (mode === 'pan') {
      imgX = startImg.x + (e.clientX - startPtr.x);
      imgY = startImg.y + (e.clientY - startPtr.y);
      ensureImageCoversCrop(false); renderStage();
      return;
    }

    if (mode && mode !== 'pinch') {
      const dx = e.clientX - startPtr.x, dy = e.clientY - startPtr.y;
      let { x, y, w, h } = startCrop;
      const right = startCrop.x + startCrop.w, bottom = startCrop.y + startCrop.h;
      const ratio = getActiveAspect();

      if (mode.includes('e')) w = Math.max(MIN_CROP, Math.min(vpW - PAD - x, startCrop.w + dx));
      if (mode.includes('s')) h = Math.max(MIN_CROP, Math.min(vpH - PAD - y, startCrop.h + dy));
      if (mode.includes('w')) { const nx = Math.max(PAD, Math.min(right - MIN_CROP, startCrop.x + dx)); w = right - nx; x = nx; }
      if (mode.includes('n')) { const ny = Math.max(PAD, Math.min(bottom - MIN_CROP, startCrop.y + dy)); h = bottom - ny; y = ny; }

      if (ratio) {
        if (mode === 'n' || mode === 's') { w = h * ratio; x = startCrop.x + (startCrop.w - w) / 2; }
        else { h = w / ratio; if (mode === 'e' || mode === 'w') y = startCrop.y + (startCrop.h - h) / 2; }
        if (mode.includes('n')) y = bottom - h;
        if (mode.includes('w')) x = right - w;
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

      crop = { x, y, w: Math.max(MIN_CROP, w), h: Math.max(MIN_CROP, h) };
      ensureImageCoversCrop(false); renderStage();
    }
  });

  function endPointer(e) {
    activePtrs.delete(e.pointerId);
    if (activePtrs.size === 0) {
      mode = null; cropBox.classList.remove('interacting');
      snapV.classList.remove('show'); snapH.classList.remove('show');
      wasSnappedV = false; wasSnappedH = false;
    } else if (activePtrs.size === 1 && mode === 'pinch') {
      const pt = Array.from(activePtrs.values())[0];
      mode = 'pan'; startPtr = { x: pt.x, y: pt.y }; startImg = { x: imgX, y: imgY, scale: imgScale };
    }
  }
  viewport.addEventListener('pointerup', endPointer);
  viewport.addEventListener('pointercancel', endPointer);

  function close() { modal.classList.remove('open'); }
  $m('peCancel').addEventListener('click', close);

  $m('peApply').addEventListener('click', () => {
    if (!transformedCanvas) { close(); return; }
    const iw = transformedCanvas.width, ih = transformedCanvas.height;
    const imgLeft = imgX - (iw * imgScale) / 2, imgTop = imgY - (ih * imgScale) / 2;
    const sx = Math.max(0, Math.round((crop.x - imgLeft) / imgScale));
    const sy = Math.max(0, Math.round((crop.y - imgTop) / imgScale));
    const sw = Math.max(10, Math.min(iw - sx, Math.round(crop.w / imgScale)));
    const sh = Math.max(10, Math.min(ih - sy, Math.round(crop.h / imgScale)));

    const out = document.createElement('canvas');
    out.width = sw; out.height = sh;
    out.getContext('2d').drawImage(transformedCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

    const edited = new Image();
    edited.onload = () => { haptic(12); onApply(edited); close(); };
    edited.src = out.toDataURL('image/jpeg', 0.95);
  });

  return {
    open(img, keepPreviousEdits = false, layoutAspect = 300 / 292) {
      rawImg = img;
      slotAspect = layoutAspect || (300 / 292);
      if (!keepPreviousEdits) resetState();
      else aspect = getActiveAspect();
      hintPill.style.opacity = '1';
      modal.classList.add('open');
      void modal.offsetHeight;
      requestAnimationFrame(() => {
        rebuildAndRender(!keepPreviousEdits);
        setTimeout(() => rebuildAndRender(!keepPreviousEdits), 120);
      });
    }
  };
}
