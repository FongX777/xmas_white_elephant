// Connects a data source to the board: the polling loop, the status pill and the data source dialog.
(function () {
  const { toGifts, diffGifts, parseSheetLink, board, sheetSource, fileSource, settings, savedFile } = window.WhiteElephant;

  const POLL_MS = 1500;

  const rulesDialog = document.getElementById('rulesDlg');
  document.getElementById('rulesBtn').onclick = () => rulesDialog.showModal();
  rulesDialog.querySelectorAll('[data-rules-lang]').forEach(button => {
    button.onclick = () => {
      const language = button.dataset.rulesLang;
      rulesDialog.lang = language;
      rulesDialog.querySelectorAll('section[lang]').forEach(section => {
        section.hidden = section.lang !== language;
      });
      rulesDialog.querySelectorAll('[data-rules-lang]').forEach(control => {
        control.setAttribute('aria-pressed', String(control === button));
      });
      document.getElementById('rulesTitle').textContent = language === 'en' ? '📜 Game rules' : '📜 遊戲規則';
      rulesDialog.querySelectorAll('[data-rules-close]').forEach(control => {
        control.textContent = language === 'en' ? 'Close' : '關閉';
      });
      rulesDialog.querySelector('.rules-languages').setAttribute('aria-label', language === 'en' ? 'Rules language' : '規則語言');
    };
  });

  // ---------- Status pill: one on the title screen, one on the board ----------
  // state is 'none', 'ok' or 'error'. styles.css hides the text while it is 'ok'.
  function setStatus(state, text, { pulse = false } = {}) {
    document.querySelectorAll('.js-status').forEach(pill => {
      pill.dataset.state = state;
      pill.title = text;
      pill.querySelector('.js-status-text').textContent = text;
      if (pulse) {
        pill.classList.remove('pulse');
        void pill.offsetWidth; // forces a reflow, so adding the class again restarts its animation
        pill.classList.add('pulse');
      }
    });
  }

  // ---------- Polling: one read at a time, and the next is scheduled only after the last finishes ----------
  let previousGifts = null;
  let pollTimer = null;
  let activeSource = null;

  function startSource(source) {
    activeSource = source;
    clearTimeout(pollTimer);
    previousGifts = null;
    board.clear();
    setStatus('none', `Connecting to ${source.label}…`);
    poll(source);
  }

  async function poll(source) {
    try {
      const rows = await source.read();
      if (source !== activeSource) return; // the host switched source while this read was running
      const gifts = toGifts(rows);
      const events = diffGifts(previousGifts, gifts);
      board.render(gifts, events);
      previousGifts = gifts;
      const time = new Date().toLocaleTimeString('en-GB', { hour12: false });
      setStatus('ok', `${source.label} · synced ${time}`, { pulse: events.length > 0 });
    } catch (e) {
      if (source !== activeSource) return;
      setStatus('error', e.message || String(e));
    }
    pollTimer = setTimeout(() => poll(source), POLL_MS);
  }

  // ---------- Data source dialog ----------
  const dialog = document.getElementById('sourceDlg');
  const sheetInput = document.getElementById('sheetUrl');
  const sheetError = document.getElementById('sheetErr');
  const fileError = document.getElementById('fileErr');
  const chooseFileBtn = document.getElementById('goFile');
  const reconnectBtn = document.getElementById('goReconnect');
  let handleToReconnect = null;

  function showError(el, message) {
    el.textContent = message;
    el.hidden = !message;
  }

  function connectFile(handle) {
    handleToReconnect = null;
    reconnectBtn.hidden = true;
    settings.set('sourceKind', 'file');
    startSource(fileSource(handle));
    dialog.close();
  }

  function offerReconnect(handle) {
    handleToReconnect = handle;
    reconnectBtn.textContent = `Reconnect ${handle.name}`;
    reconnectBtn.hidden = false;
    setStatus('none', `Click to reconnect ${handle.name}`);
  }

  document.querySelectorAll('.js-status').forEach(pill => pill.onclick = () => dialog.showModal());

  document.getElementById('copySample').onclick = async () => {
    const url = 'https://docs.google.com/spreadsheets/d/1QEo7KzADCNc82Oi9iPA9Ja69ov-qD3fOfp_n_WHKTdk';
    const status = document.getElementById('copySampleStatus');
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = 'Copied! Paste it above.';
    } catch {
      // Clipboard access can be unavailable when opening index.html as a local file.
      sheetInput.value = url;
      status.textContent = 'Sample link added above.';
    }
  };

  document.getElementById('goSheet').onclick = () => {
    const url = sheetInput.value.trim();
    const link = parseSheetLink(url);
    if (!link) { showError(sheetError, "Paste the sheet's normal link from the address bar."); return; }
    showError(sheetError, '');
    settings.set('sheetUrl', url);
    settings.set('sourceKind', 'sheet');
    startSource(sheetSource(link));
    dialog.close();
  };

  if (typeof window.showOpenFilePicker !== 'function') {
    chooseFileBtn.disabled = true;
    chooseFileBtn.textContent = 'Needs Chrome or Edge';
  }

  chooseFileBtn.onclick = async () => {
    showError(fileError, '');
    let handle;
    try {
      [handle] = await window.showOpenFilePicker({ types: [{ description: 'CSV', accept: { 'text/csv': ['.csv'] } }] });
    } catch (e) {
      if (e.name !== 'AbortError') showError(fileError, e.message); // AbortError: the host closed the picker
      return;
    }
    await savedFile.save(handle).catch(() => showError(fileError, "Couldn't remember this file for next time."));
    connectFile(handle);
  };

  reconnectBtn.onclick = async () => {
    showError(fileError, '');
    const handle = handleToReconnect;
    try {
      if ((await handle.requestPermission({ mode: 'read' })) !== 'granted') throw new Error('Permission was not granted.');
    } catch (e) {
      showError(fileError, e.message);
      return;
    }
    connectFile(handle);
  };

  // ---------- Start: reconnect to the last source, or ask for one ----------
  async function connectSaved() {
    board.clear();
    setStatus('none', 'No data yet · click to set up');

    const sheetUrl = settings.get('sheetUrl');
    const sheetLink = parseSheetLink(sheetUrl);
    if (sheetUrl) sheetInput.value = sheetUrl;
    const handle = await savedFile.load().catch(() => null);

    if (handle && (settings.get('sourceKind') === 'file' || !sheetLink)) {
      // The browser may already remember read access. Only a user click can ask again.
      const permission = await handle.queryPermission({ mode: 'read' }).catch(() => 'prompt');
      if (permission === 'granted') startSource(fileSource(handle));
      else offerReconnect(handle);
    } else if (sheetLink) {
      startSource(sheetSource(sheetLink));
    } else {
      dialog.showModal();
    }
  }
  connectSaved();
})();
