import { refreshIcons } from './icons.js';

const REPO = 'Bakedpotato32/AltumSign';
export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
export const APP_BUILD = typeof __APP_BUILD__ !== 'undefined' ? Number(__APP_BUILD__) : 0;

function parseTag(tag) {
  const clean = (tag || '').replace(/^v/i, '');
  const [verPart, buildPart] = clean.split('-b');
  return {
    version: verPart || '0.0.0',
    build: parseInt(buildPart || '0', 10) || 0
  };
}

function compareSemver(a, b) {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

export function createUpdater({ showToast, haptic }) {
  const modal = document.createElement('div');
  modal.id = 'updateModal';
  modal.className = 'modal-backdrop';
  modal.style.justifyContent = 'center';
  modal.style.alignItems = 'center';
  modal.innerHTML = `
    <div class="update-card glass">
      <div class="update-icon-wrap">
        <i data-lucide="download-cloud" class="lc-ic" style="width:26px;height:26px;"></i>
      </div>
      <h2 id="upTitle" class="update-title">Update Available</h2>
      <div id="upBadge" class="update-ver-pill">v1.0.0</div>
      <p id="upNotes" class="update-notes">A newer signed version of AltumSign is ready. It installs directly over your current app.</p>
      <div class="update-actions">
        <button id="upLater" class="modal-btn cancel">Later</button>
        <a id="upDownload" href="#" target="_blank" rel="noopener" class="modal-btn apply" style="text-decoration:none;">
          <i data-lucide="download"></i> Download APK
        </a>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  refreshIcons(modal);

  const $m = (id) => modal.querySelector('#' + id);
  $m('upLater').addEventListener('click', () => {
    haptic(6);
    modal.classList.remove('open');
  });

  async function checkForUpdates(manual = false) {
    if (manual) showToast('Checking for updates...');
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' }
      });
      if (!res.ok) {
        if (manual) showToast('No published releases yet');
        return;
      }
      const data = await res.json();
      const remote = parseTag(data.tag_name);
      const apkAsset = (data.assets || []).find((a) => a.name.endsWith('.apk'));
      const downloadUrl = apkAsset ? apkAsset.browser_download_url : data.html_url;

      const semCmp = compareSemver(remote.version, APP_VERSION);
      const isNewer =
        semCmp > 0 ||
        (semCmp === 0 && APP_BUILD > 0 && remote.build > APP_BUILD) ||
        (manual && APP_BUILD === 0 && !!apkAsset);

      if (isNewer) {
        $m('upTitle').textContent = APP_BUILD === 0 ? 'Latest APK Ready' : 'Update Available';
        $m('upBadge').textContent = `v${remote.version} • Build ${remote.build}`;
        $m('upNotes').textContent =
          (data.body || 'Signed update ready. Install directly over your existing app without uninstalling.').slice(0, 220);
        $m('upDownload').href = downloadUrl;
        haptic(12);
        modal.classList.add('open');
      } else if (manual) {
        showToast(`Up to date (v${APP_VERSION}${APP_BUILD ? ' • b' + APP_BUILD : ''})`);
      }
    } catch {
      if (manual) showToast('Could not reach GitHub — check internet');
    }
  }

  return { checkForUpdates };
}
