  /* --- 2. Extension-Side 1:1 MP4 Patcher, Upload Card & Panel Handover --- */
  const escapeHtmlAttr = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const findSidebarBtn = (label) => {
    const btns = Array.from(document.querySelectorAll('button[data-tt="Sidebar_Sidebar_Clickable"]'));
    return btns.find((b) => {
      const txt = (b.innerText || b.textContent || '').trim();
      return txt.toLowerCase().includes(label.toLowerCase());
    });
  };

  const METHOD_STORAGE_KEY = 'fish_acc_selected_method';
  const WEB_METHODS_JSON_URL = 'https://www.cutefish.my.id/assets/vendor/tiktok-method/methods.json';
  const _webMethodsState = {
    status: '',
    defaultMethod: '',
    defaultCompressMode: '1080p',
    compressModes: [],
    modules: {},
    compress: null,
    methods: [],
    loaded: false
  };

  const getSelectedMethodObj = () => {
    const id = getSelectedMethodId();
    return _webMethodsState.methods.find((m) => m.id === id) || _webMethodsState.methods[0] || null;
  };

  const getSelectedMethodId = () => {
    try {
      const saved = window.localStorage.getItem(METHOD_STORAGE_KEY);
      if (saved && _webMethodsState.methods.some((m) => m.id === saved)) return saved;
    } catch (_) {}
    return _webMethodsState.defaultMethod || 'fish';
  };

  const setSelectedMethodId = (methodId) => {
    const clean = String(methodId || 'fish').trim() || 'fish';
    try { window.localStorage.setItem(METHOD_STORAGE_KEY, clean); } catch (_) {}
  };

  const getMethodStatus = () => {
    if (!_webMethodsState.loaded) return 'SYNCING';
    const selectedId = getSelectedMethodId();
    const found = _webMethodsState.methods.find((m) => m.id === selectedId);
    const raw = (found && found.status) || _webMethodsState.status || 'WORKING';
    return String(raw).trim().toUpperCase();
  };

  const updateMethodStatusBadge = () => {
    const badge = document.getElementById('m3-bypass-status');
    if (!badge) return;
    const status = getMethodStatus();
    const isWorking = status === 'WORKING' || status === 'SYNCING';
    badge.classList.toggle('m3-status-working', isWorking);
    badge.classList.toggle('m3-status-patched', !isWorking);
    badge.title = `Method Status: ${status}`;
    const textEl = badge.querySelector('.m3-status-text');
    if (textEl) textEl.textContent = status;
  };

  const syncCardControlsFromState = () => {
    const toggle = document.getElementById('m3-bypass-toggle');
    const compressToggle = document.getElementById('m3-compress-toggle');
    const compressSection = document.getElementById('m3-compress-section');
    const compressRow = document.getElementById('m3-compress-row');
    const compressSwitch = document.getElementById('m3-compress-switch');
    const wmRow = document.getElementById('m3-watermark-row');
    const wmInput = document.getElementById('m3-watermark-input');
    const methodRow = document.getElementById('m3-method-row');
    const methodSwitch = document.getElementById('m3-method-switch');
    const enabled = isBypassUploadEnabled();
    const compEnabled = typeof isCompressVideoEnabled === 'function' ? isCompressVideoEnabled() : true;
    const activePreset = typeof getActiveCompressPreset === 'function' ? getActiveCompressPreset() : '1080p';
    const mObj = getSelectedMethodObj();
    const hideCompressSection = enabled && mObj && mObj.supportsCompress === false;

    if (toggle && toggle.checked !== enabled) {
      toggle.checked = enabled;
    }
    if (methodRow) {
      methodRow.classList.toggle('m3-hidden', !enabled);
    }
    if (wmRow) {
      wmRow.classList.toggle('m3-hidden', !enabled);
    }
    if (compressSection) {
      compressSection.classList.toggle('m3-hidden', Boolean(hideCompressSection));
    }
    if (compressToggle && compressToggle.checked !== compEnabled) {
      compressToggle.checked = compEnabled;
    }
    if (compressRow) {
      compressRow.classList.toggle('m3-hidden', !compEnabled);
    }
    if (compressSwitch) {
      compressSwitch.querySelectorAll('.m3-method-pill').forEach((btn) => {
        const active = btn.dataset.compressMode === activePreset;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-checked', active ? 'true' : 'false');
      });
    }
    if (methodSwitch) {
      const cur = getSelectedMethodId();
      methodSwitch.querySelectorAll('.m3-method-pill').forEach((btn) => {
        const active = btn.dataset.methodId === cur;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-checked', active ? 'true' : 'false');
      });
    }
    if (wmInput && document.activeElement !== wmInput && wmInput.value !== getBypassWatermark()) {
      wmInput.value = getBypassWatermark();
    }
  };

  const syncAllWebModules = async (methodId = getSelectedMethodId()) => {
    let data = null;
    try {
      const directRes = await fetch(WEB_METHODS_JSON_URL, { cache: 'no-store' });
      if (directRes.ok) {
        const parsed = await directRes.json();
        if (parsed && Array.isArray(parsed.methods)) data = parsed;
      }
    } catch (_) {}
    if (!data) {
      const res = await sendRuntimeMsg({ type: 'GET_WEB_METHODS' });
      if (res && res.data && Array.isArray(res.data.methods)) data = res.data;
    }
    if (!data || !data.methods.length) return null;

    _webMethodsState.status = data.status || 'WORKING';
    _webMethodsState.defaultMethod = data.defaultMethod || data.methods[0].id || 'fish';
    _webMethodsState.modules = (data.modules && typeof data.modules === 'object') ? data.modules : {};
    _webMethodsState.compress = (data.compress && typeof data.compress === 'object') ? data.compress : null;
    _webMethodsState.methods = data.methods;
    _webMethodsState.loaded = true;

    const targetId = methodId || getSelectedMethodId();
    const selObj = _webMethodsState.methods.find((m) => m.id === targetId) || _webMethodsState.methods[0];
    _webMethodsState.defaultCompressMode = data.defaultCompressMode || '1080p';
    _webMethodsState.compressModes = Array.isArray(data.compressModes) ? data.compressModes : [];
    const mods = _webMethodsState.modules;
    const tasks = [
      { methodId: 'engine', methodFile: mods.engine || 'engine.js' },
      { methodId: 'compress', methodFile: mods.compress || 'compress.js' },
      { methodId: 'normalize', methodFile: mods.normalize || 'normalize.js' }
    ];
    if (selObj) {
      tasks.push({ methodId: selObj.id, methodFile: selObj.file || `${selObj.id}.js` });
    }
    for (const t of tasks) {
      await sendRuntimeMsg({ type: 'SYNC_WEB_METHOD', ...t });
    }
    return data;
  };

  const _uploadVersionState = {
    coreVersion: '',
    latestVersion: '',
    hasUpdate: false,
    updating: false,
    checking: false
  };
  let _lastVersionCheckAt = 0;

  const sendRuntimeMsg = (payload) => new Promise((resolve) => {
    if (!isExtensionAlive() || !chrome.runtime?.sendMessage) {
      resolve(null);
      return;
    }
    try {
      chrome.runtime.sendMessage(payload, (res) => {
        if (chrome.runtime?.lastError) {
          resolve(null);
          return;
        }
        resolve(res || null);
      });
    } catch (_) {
      resolve(null);
    }
  });

  const renderUploadVersionBadge = () => {
    const badge = document.getElementById('m3-upload-version-badge');
    if (!badge) return;

    badge.classList.toggle('has-update', Boolean(_uploadVersionState.hasUpdate && !_uploadVersionState.updating));
    badge.classList.toggle('is-updating', Boolean(_uploadVersionState.updating));
    badge.classList.toggle('is-checking', Boolean(_uploadVersionState.checking));
    badge.disabled = Boolean(_uploadVersionState.updating || _uploadVersionState.checking);

    if (_uploadVersionState.updating) {
      badge.title = 'Downloading & verifying update...';
      badge.innerHTML = '<span>Updating...</span>';
      return;
    }

    if (_uploadVersionState.checking) {
      badge.title = 'Checking for updates...';
      badge.innerHTML = '<span>Checking...</span>';
      return;
    }

    if (_uploadVersionState.hasUpdate) {
      const nextVer = _uploadVersionState.latestVersion ? `v${_uploadVersionState.latestVersion}` : 'latest';
      const curVer = _uploadVersionState.coreVersion ? ` (current v${_uploadVersionState.coreVersion})` : '';
      badge.title = `Update available: ${nextVer}${curVer} — Click to update & refresh`;
      badge.innerHTML = `
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
          <path d="M5 20h14v-2H5v2zm14-11h-4V3H9v6H5l7 7 7-7z"/>
        </svg>
        <span>Update</span>
      `;
      return;
    }

    const verLabel = _uploadVersionState.coreVersion ? `v${escapeHtmlAttr(_uploadVersionState.coreVersion)}` : 'v...';
    badge.title = _uploadVersionState.coreVersion
      ? `Fish Acceleration Core v${_uploadVersionState.coreVersion} — Click to check for updates`
      : 'Check for updates';
    badge.innerHTML = `<span>${verLabel}</span>`;
  };

  const refreshUploadVersionBadge = async (force = false) => {
    if (!_uploadVersionState.coreVersion) {
      const ver = await sendRuntimeMsg({ type: 'GET_VERSIONS' });
      if (ver?.coreVersion) {
        _uploadVersionState.coreVersion = String(ver.coreVersion);
        renderUploadVersionBadge();
      }
    }

    const now = Date.now();
    if (!force && _lastVersionCheckAt && (now - _lastVersionCheckAt < 30000)) {
      renderUploadVersionBadge();
      return;
    }
    _lastVersionCheckAt = now;

    const status = await sendRuntimeMsg({ type: 'CHECK_UPDATE_STATUS' });
    if (status) {
      if (status.coreVersion) _uploadVersionState.coreVersion = String(status.coreVersion);
      _uploadVersionState.latestVersion = status.latestVersion ? String(status.latestVersion) : '';
      _uploadVersionState.hasUpdate = Boolean(status.hasUpdate);
      renderUploadVersionBadge();
    }
  };

  const handleUploadVersionBadgeClick = async (e) => {
    e.preventDefault();
    if (_uploadVersionState.updating || _uploadVersionState.checking) return;

    if (_uploadVersionState.hasUpdate) {
      _uploadVersionState.updating = true;
      renderUploadVersionBadge();

      const res = await sendRuntimeMsg({ type: 'CHECK_AND_VERIFY_UPDATE' });
      if (res?.status === 'updated' || res?.status === 'ok') {
        await sendRuntimeMsg({ type: 'APPROVE_SESSION', bypassed: false });
        window.location.reload();
        return;
      }

      if (res?.status === 'sha_mismatch' || res?.status === 'user_scripts_disabled') {
        await sendRuntimeMsg({ type: 'OPEN_UPDATER_GATE', targetUrl: window.location.href });
        return;
      }

      _uploadVersionState.updating = false;
      renderUploadVersionBadge();
      const badge = document.getElementById('m3-upload-version-badge');
      if (badge && res?.error) {
        badge.title = `Update failed: ${res.error} — Click to retry`;
      }
      return;
    }

    _uploadVersionState.checking = true;
    renderUploadVersionBadge();
    await refreshUploadVersionBadge(true);
    _uploadVersionState.checking = false;
    renderUploadVersionBadge();
  };

  const removeUploadBypassCard = () => {
    ['m3-bypass-upload-card', 'm3-compress-section', 'm3-bypass-credit', 'm3-upload-top-bar', 'm3-upload-page-back-btn'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
  };

  const injectUploadBypassCard = () => {
    if (!window.location.pathname.includes('/upload')) {
      removeUploadBypassCard();
      return;
    }

    const fileInput = document.querySelector('input[type="file"][accept*="video"]') ||
                      document.querySelector('input[type="file"]:not(#fish-proxy-file-input)');
    const uploadContainer = fileInput?.closest('div[role="button"]') ||
                            document.querySelector('[data-e2e="select_video_container"]')?.parentElement ||
                            document.querySelector('.upload, [class*="upload"]');
    if (!uploadContainer) return;

    updateMethodStatusBadge();

    // 1. Top Bar di atas Upload Container: Back to Posts (kiri) + Version / Update Badge (kanan)
    let topBar = document.getElementById('m3-upload-top-bar');
    if (!topBar) {
      topBar = document.createElement('div');
      topBar.id = 'm3-upload-top-bar';
      topBar.className = 'm3-upload-top-bar';

      const backBtn = document.createElement('button');
      backBtn.id = 'm3-upload-page-back-btn';
      backBtn.type = 'button';
      backBtn.className = 'm3-upload-page-back-btn';
      backBtn.title = 'Back to Posts';
      backBtn.innerHTML = `
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
          <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/>
        </svg>
        <span>Back to Posts</span>
      `;
      backBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const postsBtn = findSidebarBtn('Posts') || findSidebarBtn('Manage posts') || findSidebarBtn('Content');
        if (postsBtn) {
          postsBtn.click();
        } else {
          window.location.href = 'https://www.tiktok.com/tiktokstudio/content';
        }
      });

      const versionBadge = document.createElement('button');
      versionBadge.id = 'm3-upload-version-badge';
      versionBadge.type = 'button';
      versionBadge.className = 'm3-upload-version-badge';
      versionBadge.addEventListener('click', handleUploadVersionBadgeClick);

      topBar.appendChild(backBtn);
      topBar.appendChild(versionBadge);

      try {
        uploadContainer.before(topBar);
      } catch (_) {
        try {
          if (uploadContainer.parentNode && uploadContainer.parentNode.contains(uploadContainer)) {
            uploadContainer.parentNode.insertBefore(topBar, uploadContainer);
          }
        } catch (_) {}
      }

      renderUploadVersionBadge();
      refreshUploadVersionBadge(false);
    }

    if (document.getElementById('m3-bypass-upload-card')) return;

    const card = document.createElement('div');
    card.id = 'm3-bypass-upload-card';
    card.className = 'm3-bypass-card';

    const isEnabled = isBypassUploadEnabled();
    const compEnabled = typeof isCompressVideoEnabled === 'function' ? isCompressVideoEnabled() : true;
    const activePreset = typeof getActiveCompressPreset === 'function' ? getActiveCompressPreset() : '1080p';
    const currentWm = getBypassWatermark();
    const statusAtRender = getMethodStatus();
    const isWorking = statusAtRender === 'WORKING';

    card.innerHTML = `
      <div class="m3-card-real-content" id="m3-card-real-content">
        <div class="m3-bypass-header">
          <div class="m3-bypass-title-row">
            <label class="m3-switch" for="m3-bypass-toggle" title="Toggle Bypass Upload">
              <input type="checkbox" id="m3-bypass-toggle" ${isEnabled ? 'checked' : ''} />
              <span class="m3-slider"></span>
            </label>
            <span class="m3-bypass-title">Bypass Upload</span>
          </div>
          <div class="m3-status-badge ${isWorking ? 'm3-status-working' : 'm3-status-patched'}" id="m3-bypass-status" title="Method Status: ${escapeHtmlAttr(statusAtRender)}">
            <span class="m3-pulse-dot"></span>
            <span class="m3-status-text">${escapeHtmlAttr(statusAtRender)}</span>
          </div>
        </div>
        <div class="m3-field ${isEnabled ? '' : 'm3-hidden'}" id="m3-method-row">
          <span class="m3-field-label">Method</span>
          <div class="m3-method-switch" id="m3-method-switch" role="radiogroup" aria-label="Method">
            ${_webMethodsState.methods.map((m) => {
              const active = m.id === getSelectedMethodId();
              return `<button type="button" class="m3-method-pill ${active ? 'is-active' : ''}" data-method-id="${escapeHtmlAttr(m.id)}" role="radio" aria-checked="${active ? 'true' : 'false'}">${escapeHtmlAttr(m.name || m.id)}</button>`;
            }).join('')}
          </div>
        </div>
        <div class="m3-field ${isEnabled ? '' : 'm3-hidden'}" id="m3-watermark-row">
          <label class="m3-field-label" for="m3-watermark-input">Watermark</label>
          <input type="text" id="m3-watermark-input" class="m3-watermark-input" value="${escapeHtmlAttr(currentWm)}" placeholder="Method from @username" />
        </div>
      </div>
    `;

    const compressCard = document.createElement('div');
    compressCard.id = 'm3-compress-section';
    compressCard.className = 'm3-bypass-card m3-compress-card';
    compressCard.innerHTML = `
      <div class="m3-card-real-content">
        <div class="m3-bypass-header">
          <div class="m3-bypass-title-row">
            <label class="m3-switch" for="m3-compress-toggle" title="Toggle Compression">
              <input type="checkbox" id="m3-compress-toggle" ${compEnabled ? 'checked' : ''} />
              <span class="m3-slider"></span>
            </label>
            <span class="m3-bypass-title">Compression</span>
          </div>
        </div>
        <div class="m3-field ${compEnabled ? '' : 'm3-hidden'}" id="m3-compress-row">
          <div class="m3-method-switch" id="m3-compress-switch" role="radiogroup" aria-label="Compression">
            <button type="button" class="m3-method-pill ${activePreset === '720p' ? 'is-active' : ''}" data-compress-mode="720p" role="radio" aria-checked="${activePreset === '720p' ? 'true' : 'false'}">720P</button>
            <button type="button" class="m3-method-pill ${activePreset === '1080p' ? 'is-active' : ''}" data-compress-mode="1080p" role="radio" aria-checked="${activePreset === '1080p' ? 'true' : 'false'}">1080P</button>
          </div>
          <p class="m3-compress-limit-note m3-hidden" id="m3-compress-limit-note"></p>
        </div>
      </div>
    `;

    const toggle = card.querySelector('#m3-bypass-toggle');
    const compressToggle = compressCard.querySelector('#m3-compress-toggle');
    const compressSwitch = compressCard.querySelector('#m3-compress-switch');
    const methodSwitch = card.querySelector('#m3-method-switch');
    const wmInput = card.querySelector('#m3-watermark-input');

    const bindMethodPills = (container) => {
      if (!container) return;
      container.querySelectorAll('.m3-method-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextId = btn.dataset.methodId || 'fish';
          setSelectedMethodId(nextId);
          container.querySelectorAll('.m3-method-pill').forEach((other) => {
            const active = other.dataset.methodId === nextId;
            other.classList.toggle('is-active', active);
            other.setAttribute('aria-checked', active ? 'true' : 'false');
          });
          updateMethodStatusBadge();
          syncCardControlsFromState();
          const mObj = _webMethodsState.methods.find((m) => m.id === nextId);
          sendRuntimeMsg({ type: 'SYNC_WEB_METHOD', methodId: nextId, methodFile: mObj?.file || '' });
        });
      });
    };

    toggle.addEventListener('change', (e) => {
      setBypassUploadEnabled(e.target.checked);
      syncCardControlsFromState();
    });

    if (compressToggle) {
      compressToggle.addEventListener('change', (e) => {
        if (_compressLocked) {
          e.target.checked = true;
          return;
        }
        if (typeof setCompressVideoEnabled === 'function') setCompressVideoEnabled(e.target.checked);
        syncCardControlsFromState();
      });
    }

    bindMethodPills(methodSwitch);

    const bindCompressPills = (container) => {
      if (!container) return;
      container.querySelectorAll('.m3-method-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.compressMode || _webMethodsState.defaultCompressMode || '1080p';
          if (typeof setCompressMode === 'function') setCompressMode(mode);
          syncCardControlsFromState();
        });
      });
    };
    bindCompressPills(compressSwitch);

    syncAllWebModules(getSelectedMethodId()).then((data) => {
      if (!data) return;
      const sw = document.getElementById('m3-method-switch');
      if (sw) {
        const cur = getSelectedMethodId();
        sw.innerHTML = data.methods.map((m) => {
          const active = m.id === cur;
          return `<button type="button" class="m3-method-pill ${active ? 'is-active' : ''}" data-method-id="${escapeHtmlAttr(m.id)}" role="radio" aria-checked="${active ? 'true' : 'false'}">${escapeHtmlAttr(m.name || m.id)}</button>`;
        }).join('');
        bindMethodPills(sw);
      }
      const cSw = document.getElementById('m3-compress-switch');
      const modes = Array.isArray(data.compressModes) ? data.compressModes.filter((cm) => cm.id !== 'off') : [];
      if (cSw && modes.length) {
        const curPreset = typeof getActiveCompressPreset === 'function' ? getActiveCompressPreset() : (_webMethodsState.defaultCompressMode || '1080p');
        cSw.innerHTML = modes.map((cm) => {
          const active = cm.id === curPreset;
          return `<button type="button" class="m3-method-pill ${active ? 'is-active' : ''}" data-compress-mode="${escapeHtmlAttr(cm.id)}" role="radio" aria-checked="${active ? 'true' : 'false'}">${escapeHtmlAttr(cm.label || cm.id)}</button>`;
        }).join('');
        bindCompressPills(cSw);
      }
      updateMethodStatusBadge();
      syncCardControlsFromState();
    });

    if (wmInput) {
      wmInput.addEventListener('input', (e) => {
        setBypassWatermark(e.target.value);
      });
    }

    try {
      uploadContainer.after(card);
    } catch (_) {
      try {
        if (uploadContainer.parentNode && uploadContainer.parentNode.contains(uploadContainer)) {
          const next = uploadContainer.nextSibling;
          if (next && uploadContainer.parentNode.contains(next)) {
            uploadContainer.parentNode.insertBefore(card, next);
          } else {
            uploadContainer.parentNode.appendChild(card);
          }
        }
      } catch (_) {}
    }

    card.after(compressCard);

    let credit = document.getElementById('m3-bypass-credit');
    if (!credit) {
      credit = document.createElement('div');
      credit.id = 'm3-bypass-credit';
      credit.className = 'm3-bypass-credit';
      credit.innerHTML = 'Thanks for <a href="https://www.tiktok.com/@itsmefachry" target="_blank" rel="noopener noreferrer">fachry</a> to help this method alive!';
    }
    compressCard.after(credit);
    syncCardControlsFromState();

    log('Bypass Upload Card mounted (local extension mode)');
  };

  let _activePatching = false;
  let _isHandingOver = false;
  let _proxyFileInput = null;
  let _compressLocked = false;

  const setCompressLimitLock = (locked, reasonText = '') => {
    _compressLocked = Boolean(locked);
    const compressToggle = document.getElementById('m3-compress-toggle');
    const compressLabel = compressToggle ? compressToggle.closest('.m3-switch') : null;
    const noteEl = document.getElementById('m3-compress-limit-note');

    if (compressToggle) {
      compressToggle.disabled = _compressLocked;
    }
    if (compressLabel) {
      compressLabel.classList.toggle('is-locked', _compressLocked);
    }
    if (_compressLocked && typeof isCompressVideoEnabled === 'function' && !isCompressVideoEnabled()) {
      if (typeof setCompressVideoEnabled === 'function') setCompressVideoEnabled(true);
      syncCardControlsFromState();
    }
    if (noteEl) {
      if (_compressLocked && reasonText) {
        noteEl.textContent = reasonText;
        noteEl.classList.remove('m3-hidden');
      } else {
        noteEl.textContent = '';
        noteEl.classList.add('m3-hidden');
      }
    }
  };

  const probeVideoDuration = (file) => new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    const url = URL.createObjectURL(file);
    const done = (dur) => {
      try { URL.revokeObjectURL(url); } catch (_) {}
      resolve(dur);
    };
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : 0);
    v.onerror = () => done(0);
    v.src = url;
  });

  const getProxyFileInput = () => {
    if (!_proxyFileInput || !document.body.contains(_proxyFileInput)) {
      _proxyFileInput = document.createElement('input');
      _proxyFileInput.type = 'file';
      _proxyFileInput.accept = 'video/*,.mp4,.mov,.webm';
      _proxyFileInput.style.display = 'none';
      _proxyFileInput.id = 'fish-proxy-file-input';
      document.body.appendChild(_proxyFileInput);

      _proxyFileInput.addEventListener('change', (e) => {
        if (_activePatching) return;
        if (e.target.files && e.target.files.length) {
          const file = e.target.files[0];
          e.target.value = '';
          processAndCalibrateFile(file);
        }
      });
    }
    return _proxyFileInput;
  };

  // Handover file hasil patch dari extension ke <input type="file"> panel upload TikTok
  const handoverFileToUploadPanel = (fileInput, calibratedFile) => {
    if (!fileInput) return;
    _isHandingOver = true;
    fileInput.dataset.fishHandover = '1';
    try {
      const dt = new DataTransfer();
      dt.items.add(calibratedFile);
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      fileInput.dispatchEvent(new Event('input', { bubbles: true }));
      log('✓ Handover complete -> TikTok upload panel:', calibratedFile.name);
    } finally {
      delete fileInput.dataset.fishHandover;
      _isHandingOver = false;
    }
  };

  const uint8ToBase64 = (bytes) => {
    let binary = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    return btoa(binary);
  };

  const base64ToUint8 = (b64) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  };

  const execFFmpegViaOffscreen = async ({ inputName, inputBytes, args, outputName }, onProgress = () => {}, onLog = () => {}) => {
    const ensureRes = await new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'ENSURE_OFFSCREEN' }, resolve);
    });
    if (!ensureRes?.ok) {
      throw new Error(ensureRes?.error || 'Failed to start FFmpeg offscreen worker.');
    }

    const u8 = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes);
    const CHUNK_SIZE = 2 * 1024 * 1024;
    const totalChunks = Math.max(1, Math.ceil(u8.byteLength / CHUNK_SIZE));

    return new Promise((resolve, reject) => {
      const port = chrome.runtime.connect({ name: 'fa-ffmpeg-exec' });
      let outChunks = [];
      let outTotalSize = 0;
      let outTotalChunks = 1;
      let settled = false;

      port.onDisconnect.addListener(() => {
        if (!settled) {
          settled = true;
          reject(new Error('FFmpeg offscreen bridge unavailable — reload extension loader once to activate generic FFmpeg worker.'));
        }
      });

      port.onMessage.addListener((msg) => {
        if (!msg) return;
        if (msg.type === 'LOG') {
          if (msg.message) {
            console.log('[fish-acc][ffmpeg]', msg.message);
            onLog(msg);
          }
          return;
        }
        if (msg.type === 'PROGRESS') {
          onProgress({
            stage: msg.stage || 'ffmpeg',
            percent: Number(msg.percent) || 0,
            detail: msg.detail || ''
          });
          return;
        }
        if (msg.type === 'RESULT_INIT') {
          outChunks = [];
          outTotalSize = Number(msg.totalSize) || 0;
          outTotalChunks = Math.max(1, Number(msg.totalChunks) || 1);
          onProgress({
            stage: 'finalize',
            percent: 0,
            detail: 'Finalizing...'
          });
          return;
        }
        if (msg.type === 'RESULT_CHUNK' && typeof msg.b64 === 'string') {
          outChunks.push(base64ToUint8(msg.b64));
          const pct = Math.min(99, Math.round((outChunks.length / outTotalChunks) * 100));
          onProgress({
            stage: 'finalize',
            percent: pct,
            detail: outTotalChunks > 1
              ? `Finalizing (${outChunks.length}/${outTotalChunks})...`
              : 'Finalizing...'
          });
          return;
        }
        if (msg.type === 'RESULT_DONE') {
          settled = true;
          try { port.disconnect(); } catch (_) {}
          const merged = new Uint8Array(outTotalSize || outChunks.reduce((a, c) => a + c.byteLength, 0));
          let off = 0;
          for (const c of outChunks) {
            merged.set(c, off);
            off += c.byteLength;
          }
          resolve(merged);
          return;
        }
        if (msg.type === 'ERROR') {
          settled = true;
          try { port.disconnect(); } catch (_) {}
          reject(new Error(msg.error || 'FFmpeg execution failed.'));
        }
      });

      onProgress({
        stage: 'upload',
        percent: 0,
        detail: totalChunks > 1 ? `Preparing (0/${totalChunks})...` : 'Preparing...'
      });
      port.postMessage({
        type: 'INIT',
        inputName: inputName || 'input.mp4',
        outputName: outputName || 'output.mp4',
        args: Array.isArray(args) ? args : [],
        totalSize: u8.byteLength,
        totalChunks
      });
      for (let i = 0; i < totalChunks; i++) {
        const slice = u8.subarray(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        port.postMessage({ type: 'CHUNK', index: i, b64: uint8ToBase64(slice) });
        if (totalChunks > 1) {
          onProgress({
            stage: 'upload',
            percent: Math.round(((i + 1) / totalChunks) * 100),
            detail: `Preparing (${i + 1}/${totalChunks})...`
          });
        }
      }
      port.postMessage({ type: 'COMMIT' });
      onProgress({
        stage: 'init',
        percent: 0,
        detail: 'Processing...'
      });
    });
  };

  // Relay generic FFmpeg execution requests from MAIN world web modules -> Offscreen Worker
  window.addEventListener('message', async (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const msg = event.data;
    if (!msg || msg.source !== 'fish-acc-main' || msg.type !== 'FISH_FFMPEG_EXEC') return;

    const reply = (ok, buffer, error) => {
      try {
        const transfer = buffer instanceof ArrayBuffer ? [buffer] : [];
        window.postMessage({
          source: 'fish-acc-isolated',
          type: 'FISH_FFMPEG_EXEC_RESULT',
          reqId: msg.reqId,
          ok,
          buffer: buffer || null,
          error: error || ''
        }, window.location.origin, transfer);
      } catch (_) {}
    };

    try {
      const outU8 = await execFFmpegViaOffscreen({
        inputName: msg.inputName,
        inputBytes: new Uint8Array(msg.buffer),
        args: msg.args,
        outputName: msg.outputName
      }, (prog) => {
        try {
          window.postMessage({
            source: 'fish-acc-isolated',
            type: 'FISH_FFMPEG_PROGRESS',
            reqId: msg.reqId,
            stage: prog?.stage || 'ffmpeg',
            percent: Number(prog?.percent) || 0,
            detail: prog?.detail || ''
          }, window.location.origin);
        } catch (_) {}
      }, (logMsg) => {
        try {
          window.postMessage({
            source: 'fish-acc-isolated',
            type: 'FISH_FFMPEG_LOG',
            reqId: msg.reqId,
            stream: logMsg?.stream || 'stderr',
            message: logMsg?.message || ''
          }, window.location.origin);
        } catch (_) {}
      });
      const outAb = outU8.buffer.slice(outU8.byteOffset, outU8.byteOffset + outU8.byteLength);
      reply(true, outAb, '');
    } catch (err) {
      reply(false, null, err?.message || String(err));
    }
  });

  const processAndCalibrateFile = async (file) => {
    if (_activePatching) return;
    _activePatching = true;

    const fileInput = document.querySelector('input[type="file"][accept*="video"]') ||
                      document.querySelector('input[type="file"]:not(#fish-proxy-file-input)');
    const uploadContainer = fileInput?.closest('div[role="button"]') ||
                            document.querySelector('[data-e2e="select_video_container"]')?.parentElement ||
                            document.querySelector('.upload, [class*="upload"]');
    const dropCard = document.querySelector('[data-e2e="select_video_container"]') ||
                     uploadContainer?.querySelector('.upload-card') ||
                     uploadContainer;

    if (!dropCard) {
      _activePatching = false;
      return;
    }

    if (uploadContainer) {
      uploadContainer.classList.add('fish-dropzone-disabled');
      uploadContainer.style.pointerEvents = 'none';
    }

    const innerElements = Array.from(dropCard.children).filter((el) => el.id !== 'fish-upload-progress-overlay');
    innerElements.forEach((el) => el.classList.add('fish-dropzone-fadeout'));

    const videoSgt = uploadContainer ? uploadContainer.querySelector('.video-suggestion') : null;
    if (videoSgt) videoSgt.classList.add('fish-dropzone-fadeout');

    dropCard.style.position = 'relative';

    let overlay = document.getElementById('fish-upload-progress-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'fish-upload-progress-overlay';
      overlay.className = 'fish-progress-overlay';
      overlay.innerHTML = `
        <div class="fish-progress-fill" id="fish-progress-fill"></div>
        <div class="fish-progress-center">
          <span class="fish-progress-percent" id="fish-progress-percent">0%</span>
          <span class="fish-progress-sub" id="fish-progress-sub"></span>
        </div>
      `;
      dropCard.appendChild(overlay);
    }

    const fillEl = overlay.querySelector('#fish-progress-fill');
    const percentEl = overlay.querySelector('#fish-progress-percent');
    const subEl = overlay.querySelector('#fish-progress-sub');

    const setProgress = (val, subText = null) => {
      const clamped = Math.max(0, Math.min(100, Math.round(val)));
      if (fillEl) fillEl.style.setProperty('width', clamped + '%', 'important');
      if (percentEl) percentEl.textContent = clamped + '%';
      if (subEl && subText !== null) subEl.textContent = subText;
    };

    const animateProgress = (from, to, duration) => {
      return new Promise((resolve) => {
        const startTime = performance.now();
        const step = (now) => {
          const progress = Math.min((now - startTime) / duration, 1);
          setProgress(from + (to - from) * progress);
          if (progress < 1) {
            requestAnimationFrame(step);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(step);
      });
    };

    const restoreDropzone = () => {
      if (overlay) overlay.remove();
      innerElements.forEach((el) => el.classList.remove('fish-dropzone-fadeout'));
      if (videoSgt) videoSgt.classList.remove('fish-dropzone-fadeout');
      if (uploadContainer) {
        uploadContainer.classList.remove('fish-dropzone-disabled');
        uploadContainer.style.pointerEvents = '';
      }
    };

    try {
      if (!_webMethodsState.loaded) {
        await syncAllWebModules(getSelectedMethodId());
      }
      setProgress(5, 'Preparing...');
      const duration = await probeVideoDuration(file);
      const ab = await file.arrayBuffer();
      const reqId = 'pipe_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

      const pipeRes = await new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => {
          window.removeEventListener('message', onPipeMsg);
          reject(new Error('Web pipeline timeout.'));
        }, 960000);

        const onPipeMsg = (event) => {
          if (event.source !== window || event.origin !== window.location.origin) return;
          const msg = event.data;
          if (!msg || msg.source !== 'fish-acc-main' || msg.reqId !== reqId) return;
          if (msg.type === 'FISH_PIPELINE_PROGRESS') {
            if (typeof msg.pct === 'number' && !isNaN(msg.pct)) {
              setProgress(msg.pct, msg.status !== undefined ? msg.status : null);
            } else if (msg.status) {
              setProgress(parseInt(percentEl?.textContent || '0', 10) || 0, msg.status);
            }
            return;
          }
          if (msg.type === 'FISH_RUN_WEB_PIPELINE_RESULT') {
            window.clearTimeout(timer);
            window.removeEventListener('message', onPipeMsg);
            if (msg.ok && msg.buffer) resolve(msg);
            else reject(new Error(msg.error || 'Web pipeline failed.'));
          }
        };

        window.addEventListener('message', onPipeMsg);
        window.postMessage({
          source: 'fish-acc-isolated',
          type: 'FISH_RUN_WEB_PIPELINE',
          reqId,
          fileName: file.name,
          fileType: file.type || 'video/mp4',
          fileSize: file.size,
          duration,
          methodId: getSelectedMethodId(),
          compressMode: typeof getCompressMode === 'function' ? getCompressMode() : (_webMethodsState.defaultCompressMode || '1080p'),
          doBypass: isBypassUploadEnabled(),
          watermark: typeof getBypassWatermark === 'function' ? getBypassWatermark() : '',
          compressConfig: _webMethodsState.compress,
          buffer: ab
        }, window.location.origin, [ab]);
      });

      if (pipeRes.limits?.exceedsLimit) {
        setCompressLimitLock(
          true,
          pipeRes.limits.limitText || pipeRes.limits.reasons?.join(', ') || ''
        );
      } else {
        setCompressLimitLock(false);
      }

      const outName = file.name.replace(/\.[^.]+$/, '') + '.mp4';
      const workingFile = new File([pipeRes.buffer], outName, { type: 'video/mp4', lastModified: Date.now() });
      await animateProgress(95, 100, 120);
      restoreDropzone();
      handoverFileToUploadPanel(fileInput, workingFile);
    } catch (err) {
      log('Calibration error:', err?.message || err);
      restoreDropzone();
    } finally {
      _activePatching = false;
    }
  };

  let _lastPickerOpenAt = 0;
  const openProxyPicker = () => {
    const now = Date.now();
    if (now - _lastPickerOpenAt < 700) return;
    _lastPickerOpenAt = now;
    getProxyFileInput().click();
  };

  const DROPZONE_SELECTOR = '[data-e2e="select_video_container"], [data-e2e="select_video_button"], .upload-stage-btn';

  const shouldInterceptUpload = () => isBypassUploadEnabled() || isCompressVideoEnabled();

  const setupFileUploadInterceptor = () => {
    ['pointerdown', 'mousedown'].forEach((evtName) => {
      document.addEventListener(evtName, (e) => {
        if (!shouldInterceptUpload()) return;
        if (!e.target.closest || !e.target.closest(DROPZONE_SELECTOR)) return;
        e.stopImmediatePropagation();
      }, true);
    });

    document.addEventListener('click', (e) => {
      if (!shouldInterceptUpload()) return;
      const dropzone = e.target.closest && e.target.closest(DROPZONE_SELECTOR);
      if (!dropzone) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (_activePatching) return;
      openProxyPicker();
    }, true);

    document.addEventListener('dragover', (e) => {
      if (!shouldInterceptUpload()) return;
      const dropzone = e.target.closest && e.target.closest('[data-e2e="select_video_container"], .upload, [class*="upload"]');
      if (dropzone) e.preventDefault();
    }, true);

    document.addEventListener('drop', (e) => {
      if (!shouldInterceptUpload()) return;
      const dropzone = e.target.closest && e.target.closest('[data-e2e="select_video_container"], .upload, [class*="upload"]');
      if (dropzone) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const dt = e.dataTransfer;
        if (dt && dt.files && dt.files.length) {
          processAndCalibrateFile(dt.files[0]);
        }
      }
    }, true);

    document.addEventListener('change', (e) => {
      if (!shouldInterceptUpload()) return;
      if (_isHandingOver) return;
      const target = e.target;
      if (target && target.tagName === 'INPUT' && target.type === 'file' && target.id !== 'fish-proxy-file-input') {
        if (target.dataset.fishHandover === '1') return;
        if (target.files && target.files.length) {
          const file = target.files[0];
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          processAndCalibrateFile(file);
        }
      }
    }, true);
  };

  const startUploadCardObserver = () => {
    let scheduled = false;
    let wasOnUpload = false;
    const check = () => {
      scheduled = false;
      const onUpload = window.location.pathname.includes('/upload');
      if (onUpload) {
        wasOnUpload = true;
        injectUploadBypassCard();
      } else if (wasOnUpload) {
        wasOnUpload = false;
        removeUploadBypassCard();
      }
    };

    const scheduleCheck = () => {
      const onUpload = window.location.pathname.includes('/upload');
      if (!onUpload && !wasOnUpload) return;
      if (scheduled) return;
      scheduled = true;
      setTimeout(check, 150);
    };

    const observer = new MutationObserver(scheduleCheck);
    const attach = () => {
      check();
      if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
      }
    };

    if (document.body) {
      attach();
    } else {
      document.addEventListener('DOMContentLoaded', attach, { once: true });
    }
  };
