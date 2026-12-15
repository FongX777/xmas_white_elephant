// Pure functions only: no DOM, no network, no storage. The other scripts do that work.
(function () {
  const MAX_STEALS = 2;

  // RFC 4180 reader: quoted fields, "" escapes, commas and newlines inside quotes, CRLF or LF.
  function parseCsv(text) {
    const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;

    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (quoted) {
        if (c !== '"') field += c;
        else if (src[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else if (c === '"') {
        quoted = true;
      } else if (c === ',') {
        row.push(field); field = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && src[i + 1] === '\n') i++;
        row.push(field); field = '';
        rows.push(row); row = [];
      } else {
        field += c;
      }
    }
    // A final line without a newline still counts; a trailing newline leaves nothing pending.
    if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
    return rows;
  }

  // Gift = { id, keywords: [k1, k2, k3], answer, steals: 0|1|2 }
  function toGifts(rows) {
    const gifts = [];
    for (const row of rows.slice(1)) {
      const cell = i => (row[i] ?? '').trim();
      const id = cell(0);
      if (id === '') continue;
      const steals = parseInt(cell(5), 10);
      gifts.push({
        id,
        keywords: [cell(1), cell(2), cell(3)],
        answer: cell(4),
        steals: Math.min(MAX_STEALS, Math.max(0, Number.isNaN(steals) ? 0 : steals)),
      });
    }
    return gifts;
  }

  // Only normal sheet links work: JSONP is served by /d/{id}/gviz, not by published /d/e/ links.
  function parseSheetLink(input) {
    const url = String(input ?? '').trim();
    const m = url.match(/^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]+)/);
    if (!m || m[1] === 'e') return null;
    const gid = (url.match(/[#?&]gid=(\d+)/) || [])[1];
    return { id: m[1], gid: gid ?? null };
  }

  function gvizJsonpUrl({ id, gid }, callbackName) {
    const gidParam = gid == null ? '' : `&gid=${gid}`;
    return `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=responseHandler:${callbackName};out:json&headers=1${gidParam}`;
  }

  // Header row from column labels, then one string per column per row, so toGifts reads it like parsed CSV.
  function gvizToRows(response) {
    if (response.status === 'error') {
      const err = (response.errors || [])[0] || {};
      throw new Error(err.detailed_message || err.message || 'The sheet returned an error.');
    }
    const { cols, rows } = response.table;
    const header = cols.map(c => c.label);
    const body = rows.map(r => cols.map((_, i) => {
      const cell = (r.c || [])[i];
      return cell == null ? '' : String(cell.f ?? cell.v ?? '');
    }));
    return [header, ...body];
  }

  // Events come only from the prev -> next transition. Decreases and answer edits repaint without one.
  function diffGifts(prev, next) {
    if (!prev) return [];
    const before = new Map(prev.map(g => [g.id, g]));
    const events = [];
    for (const g of next) {
      const old = before.get(g.id);
      if (!old) continue;
      if (old.answer === '' && g.answer !== '') events.push({ type: 'reveal', id: g.id });
      if (g.steals > old.steals) events.push({ type: 'steal', id: g.id });
    }
    return events;
  }

  // A countdown is { totalMs, remainingMs, endsAt }. endsAt is a timestamp while it runs and null while it is paused.
  // Time left comes from endsAt, not from counting ticks, so a slow or hidden tab does not make it drift.
  const startCountdown = (totalMs, now) => ({ totalMs, remainingMs: totalMs, endsAt: now + totalMs });
  const timeLeft = (c, now) => (c.endsAt == null ? c.remainingMs : Math.max(0, c.endsAt - now));
  const pauseCountdown = (c, now) => ({ ...c, remainingMs: timeLeft(c, now), endsAt: null });
  const resumeCountdown = (c, now) => ({ ...c, endsAt: now + c.remainingMs });

  // Rounds up, so the clock shows 1 until time is really up. A countdown of a minute or more always shows m:ss.
  function formatClock(ms, totalMs) {
    const s = Math.ceil(ms / 1000);
    return totalMs >= 60000 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s);
  }

  const api = {
    parseCsv, toGifts, parseSheetLink, gvizJsonpUrl, gvizToRows, diffGifts,
    startCountdown, timeLeft, pauseCountdown, resumeCountdown, formatClock,
  };
  if (typeof window !== 'undefined') window.WhiteElephant = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
