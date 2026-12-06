const registry = [];
let activeClose = null;

function closeActiveMenu() {
  if (activeClose) {
    activeClose();
    activeClose = null;
  }
}

export function initLiquidSelects() {
  document.querySelectorAll('select').forEach((selectEl) => {
    if (selectEl.dataset.lgEnhanced) return;
    selectEl.dataset.lgEnhanced = '1';
    selectEl.classList.add('lg-native-hidden');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'lg-select-trigger';
    trigger.innerHTML = `
      <span class="lg-select-label"></span>
      <svg class="lg-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="6 9 12 15 18 9"></polyline>
      </svg>
    `;
    selectEl.insertAdjacentElement('afterend', trigger);

    const labelEl = trigger.querySelector('.lg-select-label');

    function syncLabel() {
      const opt = selectEl.options[selectEl.selectedIndex];
      labelEl.textContent = opt ? opt.textContent : '';
    }
    syncLabel();

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (trigger.classList.contains('open')) {
        closeActiveMenu();
        return;
      }
      closeActiveMenu();

      const rect = trigger.getBoundingClientRect();
      const backdrop = document.createElement('div');
      backdrop.className = 'lg-menu-backdrop';

      const menu = document.createElement('div');
      menu.className = 'lg-menu';

      Array.from(selectEl.options).forEach((opt) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'lg-option' + (opt.value === selectEl.value ? ' selected' : '');
        item.innerHTML = `<span>${opt.textContent}</span><span class="lg-check">✓</span>`;
        item.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (selectEl.value !== opt.value) {
            selectEl.value = opt.value;
            syncLabel();
            selectEl.dispatchEvent(new Event('change', { bubbles: true }));
          }
          closeActiveMenu();
        });
        menu.appendChild(item);
      });

      document.body.appendChild(backdrop);
      document.body.appendChild(menu);

      // Position cleanly without clipping off-screen
      const menuW = Math.max(rect.width, 168);
      menu.style.width = `${menuW}px`;
      const left = Math.min(window.innerWidth - menuW - 10, Math.max(10, rect.left));
      menu.style.left = `${left}px`;

      const estH = selectEl.options.length * 38 + 14;
      const spaceBelow = window.innerHeight - rect.bottom - 14;
      if (spaceBelow < estH && rect.top > estH) {
        menu.classList.add('open-up');
        menu.style.bottom = `${window.innerHeight - rect.top + 6}px`;
      } else {
        menu.style.top = `${rect.bottom + 6}px`;
      }

      trigger.classList.add('open');
      requestAnimationFrame(() => menu.classList.add('visible'));

      const cleanup = () => {
        trigger.classList.remove('open');
        menu.classList.remove('visible');
        backdrop.remove();
        setTimeout(() => menu.remove(), 220);
      };

      backdrop.addEventListener('click', closeActiveMenu);
      activeClose = cleanup;
    });

    registry.push(syncLabel);
  });

  window.addEventListener('scroll', closeActiveMenu, true);
  window.addEventListener('resize', closeActiveMenu);
}

export function refreshLiquidSelects() {
  registry.forEach((fn) => fn());
}
