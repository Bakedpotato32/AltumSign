import { refreshIcons } from './icons.js';
import {
  getExportHistory,
  deleteExportHistoryItem,
  clearExportHistory
} from './storage.js';

export function createHistoryModal({ saveDataUrl, shareDataUrl, showToast, haptic, onCountChange }) {
  const modal = document.createElement('div');
  modal.id = 'historyModal';
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-header glass">
      <button class="modal-btn cancel" id="hmClose">Close</button>
      <h2>Recent Exports</h2>
      <button class="modal-btn cancel" id="hmClear" style="color:#f43f5e;">Clear All</button>
    </div>
    <div class="history-scroll" id="hmList"></div>
  `;
  document.body.appendChild(modal);
  refreshIcons(modal);

  const $m = (id) => modal.querySelector('#' + id);
  const listEl = $m('hmList');

  async function refresh() {
    const items = await getExportHistory();
    if (onCountChange) onCountChange(items.length);

    if (!items.length) {
      listEl.innerHTML = `
        <div class="history-empty glass" style="border-radius:20px;">
          <i data-lucide="folder" class="lc-ic lg"></i>
          <div>No saved student exports yet</div>
          <div style="font-size:0.7rem;opacity:0.75;">Every image you Save or Share appears here for 1-tap re-sharing.</div>
        </div>
      `;
      refreshIcons(listEl);
      return;
    }

    listEl.innerHTML = '';
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'history-card glass';
      const timeStr = new Date(item.createdAt).toLocaleString([], {
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
      });
      card.innerHTML = `
        <img class="history-thumb" src="${item.thumbUrl || item.dataUrl}" alt="${item.name}" />
        <div class="history-info">
          <div class="history-name">${item.name}</div>
          <div class="history-meta">${item.kb.toFixed(1)} KB • ${item.dims || ''} • ${timeStr}</div>
        </div>
        <div class="history-actions">
          <button class="hist-act-btn" data-act="save" title="Save again"><i data-lucide="download"></i></button>
          <button class="hist-act-btn" data-act="share" title="Share"><i data-lucide="share-2"></i></button>
          <button class="hist-act-btn del" data-act="del" title="Delete"><i data-lucide="trash-2"></i></button>
        </div>
      `;

      card.querySelector('[data-act="save"]').addEventListener('click', () => {
        haptic(10);
        saveDataUrl(item.dataUrl, item.name, item.kb, false);
      });
      card.querySelector('[data-act="share"]').addEventListener('click', () => {
        haptic(10);
        shareDataUrl(item.dataUrl, item.name, item.mime || 'image/jpeg', false);
      });
      card.querySelector('[data-act="del"]').addEventListener('click', async () => {
        haptic(8);
        await deleteExportHistoryItem(item.id);
        await refresh();
        showToast('Removed from history');
      });

      listEl.appendChild(card);
    }
    refreshIcons(listEl);
  }

  $m('hmClose').addEventListener('click', () => modal.classList.remove('open'));
  $m('hmClear').addEventListener('click', async () => {
    haptic(12);
    await clearExportHistory();
    await refresh();
    showToast('History cleared');
  });

  return {
    async open() {
      haptic(8);
      await refresh();
      modal.classList.add('open');
    },
    refreshCount: refresh
  };
}

export function createPrintModal({ getSourceCanvas, getBaseName, saveDataUrl, shareDataUrl, showToast, haptic }) {
  const modal = document.createElement('div');
  modal.id = 'printModal';
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-header glass">
      <button class="modal-btn cancel" id="pmClose">Close</button>
      <h2>Print Sheet Studio</h2>
      <button class="modal-btn apply" id="pmSave"><i data-lucide="download"></i> Save JPG</button>
    </div>

    <div class="print-stage glass">
      <canvas id="pmCanvas"></canvas>
    </div>

    <div class="editor-controls glass">
      <div class="chip-row" id="pmLayoutRow">
        <button class="chip active" data-sheet="4x6-8">4×6 (8 Copies)</button>
        <button class="chip" data-sheet="4x6-6">4×6 (6 Copies)</button>
        <button class="chip" data-sheet="a4-12">A4 (12 Copies)</button>
        <button class="chip" data-sheet="a4-20">A4 (20 Copies)</button>
        <button class="chip" data-sheet="a4-30">A4 (30 Copies)</button>
      </div>

      <div class="grid-2">
        <div class="control" style="margin:0;">
          <label>Spacing Gap <span id="pmGapVal">28px</span></label>
          <input type="range" id="pmGap" min="10" max="70" step="2" value="28" />
        </div>
        <div class="toggle-row" style="margin:0;align-self:end;">
          <span>Cut Guides</span>
          <label class="switch">
            <input type="checkbox" id="pmGuides" checked />
            <span class="slider-pill"></span>
          </label>
        </div>
      </div>

      <div class="grid-2">
        <button class="btn btn-save" id="pmSaveBottom" style="padding:9px;font-size:0.76rem;"><i data-lucide="download"></i> Save Print Sheet</button>
        <button class="btn btn-share" id="pmShare" style="padding:9px;font-size:0.76rem;"><i data-lucide="share-2"></i> Share Sheet</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  refreshIcons(modal);

  const $m = (id) => modal.querySelector('#' + id);
  const pmCanvas = $m('pmCanvas');
  const pmCtx = pmCanvas.getContext('2d');

  // 300 DPI standard print sizes
  const sheetConfigs = {
    '4x6-8': { w: 1800, h: 1200, cols: 4, rows: 2, label: '4x6_8up' },
    '4x6-6': { w: 1800, h: 1200, cols: 3, rows: 2, label: '4x6_6up' },
    'a4-12': { w: 2480, h: 3508, cols: 3, rows: 4, label: 'A4_12up' },
    'a4-20': { w: 2480, h: 3508, cols: 4, rows: 5, label: 'A4_20up' },
    'a4-30': { w: 2480, h: 3508, cols: 5, rows: 6, label: 'A4_30up' }
  };

  let activeSheet = '4x6-8';

  function renderSheet() {
    const src = getSourceCanvas();
    if (!src) return;
    const cfg = sheetConfigs[activeSheet];
    const gap = parseInt($m('pmGap').value, 10);
    const guides = $m('pmGuides').checked;
    $m('pmGapVal').textContent = gap + 'px';

    pmCanvas.width = cfg.w;
    pmCanvas.height = cfg.h;
    pmCtx.fillStyle = '#ffffff';
    pmCtx.fillRect(0, 0, cfg.w, cfg.h);

    const margin = Math.round(gap * 1.5);
    const availW = cfg.w - margin * 2 - gap * (cfg.cols - 1);
    const availH = cfg.h - margin * 2 - gap * (cfg.rows - 1);
    const cellW = availW / cfg.cols;
    const cellH = availH / cfg.rows;

    const srcRatio = src.width / Math.max(1, src.height);
    let tileW = cellW;
    let tileH = tileW / srcRatio;
    if (tileH > cellH) {
      tileH = cellH;
      tileW = tileH * srcRatio;
    }

    const totalGridW = cfg.cols * tileW + (cfg.cols - 1) * gap;
    const totalGridH = cfg.rows * tileH + (cfg.rows - 1) * gap;
    const startX = (cfg.w - totalGridW) / 2;
    const startY = (cfg.h - totalGridH) / 2;

    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const x = Math.round(startX + c * (tileW + gap));
        const y = Math.round(startY + r * (tileH + gap));
        const w = Math.round(tileW);
        const h = Math.round(tileH);
        pmCtx.drawImage(src, x, y, w, h);

        if (guides) {
          pmCtx.save();
          pmCtx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
          pmCtx.lineWidth = 2;
          pmCtx.setLineDash([10, 8]);
          pmCtx.strokeRect(x - 1, y - 1, w + 2, h + 2);
          pmCtx.restore();
        }
      }
    }
  }

  modal.querySelectorAll('#pmLayoutRow .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      modal.querySelectorAll('#pmLayoutRow .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      activeSheet = chip.dataset.sheet;
      haptic(8);
      renderSheet();
    });
  });

  $m('pmGap').addEventListener('input', renderSheet);
  $m('pmGuides').addEventListener('change', renderSheet);
  $m('pmClose').addEventListener('click', () => modal.classList.remove('open'));

  function exportSheet(action) {
    renderSheet();
    const url = pmCanvas.toDataURL('image/jpeg', 0.92);
    const kb = Math.round(((url.split(',')[1] || '').length * 3) / 4) / 1024;
    const cfg = sheetConfigs[activeSheet];
    const fileName = `${getBaseName()}_${cfg.label}.jpg`;
    haptic(12);
    if (action === 'save') saveDataUrl(url, fileName, kb, false);
    else shareDataUrl(url, fileName, 'image/jpeg', false);
  }

  $m('pmSave').addEventListener('click', () => exportSheet('save'));
  $m('pmSaveBottom').addEventListener('click', () => exportSheet('save'));
  $m('pmShare').addEventListener('click', () => exportSheet('share'));

  return {
    open() {
      haptic(8);
      modal.classList.add('open');
      requestAnimationFrame(renderSheet);
    }
  };
}
