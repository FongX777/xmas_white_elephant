// Where the gifts come from, and remembering that choice between visits.
// A source is { label, read(): Promise<string[][]> }. read() rejects with a message the host can act on.
(function () {
  const { parseCsv, gvizJsonpUrl, gvizToRows } = window.WhiteElephant;

  const READ_TIMEOUT_MS = 8000;
  const SHEET_ERROR = "Can't read the sheet. Is it shared as 'Anyone with the link can view'?";

  // ---------- Google Sheet ----------
  let jsonpSeq = 0;

  // A file:// page sends Origin: null and Google sends no CORS headers for it, so fetch is blocked. JSONP is not.
  function requestSheet(link) {
    return new Promise((resolve, reject) => {
      const callback = `__weSheet${++jsonpSeq}`;
      const script = document.createElement('script');

      function cleanUp() {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        script.remove();
      }
      function fail(message) {
        cleanUp();
        window[callback] = () => {}; // a slow reply can still arrive after the timeout
        reject(new Error(message));
      }

      window[callback] = response => {
        cleanUp();
        delete window[callback];
        resolve(response);
      };
      script.onerror = () => fail(SHEET_ERROR);
      // The callback runs before load fires, so a load with no callback means a sign-in page, not JSONP.
      script.onload = () => fail(SHEET_ERROR);
      const timer = setTimeout(() => fail('Timed out reading the sheet.'), READ_TIMEOUT_MS);

      script.src = gvizJsonpUrl(link, callback);
      document.head.append(script);
    });
  }

  function sheetSource(link) {
    return {
      label: 'Google Sheets',
      read: async () => gvizToRows(await requestSheet(link)),
    };
  }

  // ---------- Local CSV ----------
  function fileSource(handle) {
    return {
      label: handle.name,
      async read() {
        try {
          return parseCsv(await (await handle.getFile()).text());
        } catch {
          throw new Error(`Can't read ${handle.name}. Was it moved, or is access lost?`);
        }
      },
    };
  }

  // ---------- Remembered choice ----------
  // localStorage holds the sheet link and which kind was used last. It throws when the browser blocks storage.
  const settings = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* the choice lasts for this visit only */ } },
  };

  // A file handle is an object, so it needs IndexedDB. localStorage holds only strings.
  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('white-elephant', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function inStore(mode, operation) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('kv', mode);
      const req = operation(tx.objectStore('kv'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
    });
  }

  const savedFile = {
    load: () => inStore('readonly', store => store.get('fileHandle')),
    save: handle => inStore('readwrite', store => store.put(handle, 'fileHandle')),
  };

  Object.assign(window.WhiteElephant, { sheetSource, fileSource, settings, savedFile });
})();
