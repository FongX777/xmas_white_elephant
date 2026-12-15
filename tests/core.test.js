const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseCsv, toGifts, parseSheetLink, gvizJsonpUrl, gvizToRows, diffGifts,
  startCountdown, timeLeft, pauseCountdown, resumeCountdown, formatClock,
} = require('../core.js');

const gift = (id, answer = '', steals = 0) => ({ id, keywords: ['a', 'b', 'c'], answer, steals });

test('parseCsv', async t => {
  await t.test('keeps commas, newlines and doubled quotes inside quoted fields', () => {
    const text = 'No,Answer\n1,"Soap, scented"\n2,"line1\nline2"\n3,"say ""hi"""\n';
    assert.deepEqual(parseCsv(text), [
      ['No', 'Answer'], ['1', 'Soap, scented'], ['2', 'line1\nline2'], ['3', 'say "hi"'],
    ]);
  });

  await t.test('strips a UTF-8 BOM so the first header cell is clean', () => {
    assert.deepEqual(parseCsv('﻿No,Answer\n1,x\n')[0], ['No', 'Answer']);
  });

  await t.test('reads CRLF and LF the same', () => {
    assert.deepEqual(parseCsv('a,b\r\n1,2\r\n'), parseCsv('a,b\n1,2\n'));
  });

  await t.test('ignores a trailing empty line but keeps a final line with no newline', () => {
    assert.deepEqual(parseCsv('a,b\n1,2\n'), [['a', 'b'], ['1', '2']]);
    assert.deepEqual(parseCsv('a,b\n1,2'), [['a', 'b'], ['1', '2']]);
  });

  await t.test('keeps empty cells so columns stay aligned', () => {
    assert.deepEqual(parseCsv('1,,,x,,0\n'), [['1', '', '', 'x', '', '0']]);
  });

  await t.test('keeps Chinese text intact', () => {
    assert.deepEqual(parseCsv('1,夏天,涼爽\n')[0], ['1', '夏天', '涼爽']);
  });
});

test('toGifts', async t => {
  const header = ['No', 'Keyword 1', 'Keyword 2', 'Keyword 3', 'Answer', 'Steals'];

  await t.test('skips the header row even when it looks like data', () => {
    assert.deepEqual(toGifts([['1', 'a', 'b', 'c', '', '0']]), []);
  });

  await t.test('maps columns and trims every field', () => {
    const gifts = toGifts([header, [' 7 ', ' Warm', 'Neck ', ' Fluffy ', ' Wool Scarf ', ' 1 ']]);
    assert.deepEqual(gifts, [{ id: '7', keywords: ['Warm', 'Neck', 'Fluffy'], answer: 'Wool Scarf', steals: 1 }]);
  });

  await t.test('skips rows with a blank No and keeps sheet order', () => {
    const gifts = toGifts([header, ['3', 'a', 'b', 'c'], ['', 'x', 'y', 'z'], ['  '], ['1', 'a', 'b', 'c']]);
    assert.deepEqual(gifts.map(g => g.id), ['3', '1']);
  });

  await t.test('fills missing cells with empty strings and zero steals', () => {
    assert.deepEqual(toGifts([header, ['4', 'Glow']]), [{ id: '4', keywords: ['Glow', '', ''], answer: '', steals: 0 }]);
  });

  await t.test('clamps steals to 0..2 and treats junk as 0', () => {
    const inputs = ['5', 'x', '-1', '', '1', '2', '1.9'];
    const steals = inputs.map((s, i) => toGifts([header, [String(i + 1), '', '', '', '', s]])[0].steals);
    assert.deepEqual(steals, [2, 0, 0, 0, 1, 2, 1]);
  });
});

test('parseSheetLink', async t => {
  const base = 'https://docs.google.com/spreadsheets/d/AbC-123_x';

  await t.test('edit URL with #gid keeps the tab', () => {
    assert.deepEqual(parseSheetLink(`${base}/edit#gid=456`), { id: 'AbC-123_x', gid: '456' });
  });

  await t.test('edit URL with ?gid or &gid keeps the tab', () => {
    assert.deepEqual(parseSheetLink(`${base}/edit?gid=456`), { id: 'AbC-123_x', gid: '456' });
    assert.deepEqual(parseSheetLink(`${base}/edit?usp=sharing&gid=0#gid=0`), { id: 'AbC-123_x', gid: '0' });
  });

  await t.test('edit URL without gid leaves gid null', () => {
    assert.deepEqual(parseSheetLink(`${base}/edit`), { id: 'AbC-123_x', gid: null });
    assert.deepEqual(parseSheetLink(`  ${base}  `), { id: 'AbC-123_x', gid: null });
  });

  await t.test('account-switcher /u/0/ form still finds the id', () => {
    assert.deepEqual(parseSheetLink('https://docs.google.com/spreadsheets/u/0/d/AbC-123_x/edit#gid=7'), { id: 'AbC-123_x', gid: '7' });
  });

  await t.test('published /d/e/ link is null because JSONP does not serve it', () => {
    assert.equal(parseSheetLink('https://docs.google.com/spreadsheets/d/e/2PACX-1vKEY/pub?output=csv'), null);
    assert.equal(parseSheetLink('https://docs.google.com/spreadsheets/d/e/2PACX-1vKEY/pubhtml?gid=9&single=true'), null);
  });

  await t.test('anything else is null', () => {
    const bad = ['', '   ', 'hello', 'https://example.com/spreadsheets/d/abc/edit', 'https://docs.google.com/document/d/abc/edit', null, undefined];
    for (const input of bad) assert.equal(parseSheetLink(input), null, String(input));
  });
});

test('gvizJsonpUrl', async t => {
  const url = gid => gvizJsonpUrl({ id: 'AbC-123_x', gid }, 'cb1');
  const base = 'https://docs.google.com/spreadsheets/d/AbC-123_x/gviz/tq?tqx=responseHandler:cb1;out:json&headers=1';

  await t.test('names the callback and asks for headers', () => {
    assert.equal(url(null), base);
  });

  await t.test('adds gid only when the link had one, including gid 0', () => {
    assert.equal(url('456'), `${base}&gid=456`);
    assert.equal(url('0'), `${base}&gid=0`);
  });
});

test('gvizToRows', async t => {
  const col = label => ({ label });
  const response = (cols, rows) => ({ status: 'ok', table: { cols: cols.map(col), rows } });

  await t.test('column labels become the header row', () => {
    assert.deepEqual(gvizToRows(response(['No', 'Answer'], [])), [['No', 'Answer']]);
  });

  await t.test('a null cell is an empty string', () => {
    const rows = [{ c: [{ v: 'x' }, null] }];
    assert.deepEqual(gvizToRows(response(['A', 'B'], rows)), [['A', 'B'], ['x', '']]);
  });

  await t.test('prefers the formatted value, so a number cell reads as the sheet shows it', () => {
    assert.deepEqual(gvizToRows(response(['No'], [{ c: [{ v: 1, f: '1' }] }]))[1], ['1']);
    assert.deepEqual(gvizToRows(response(['No'], [{ c: [{ v: 1, f: '01' }] }]))[1], ['01']);
  });

  await t.test('a value without a formatted form falls back to String(v)', () => {
    assert.deepEqual(gvizToRows(response(['A', 'B'], [{ c: [{ v: 3 }, { v: 'two' }] }]))[1], ['3', 'two']);
  });

  await t.test('a short row is padded to the column count', () => {
    assert.deepEqual(gvizToRows(response(['A', 'B', 'C'], [{ c: [{ v: 'x' }] }]))[1], ['x', '', '']);
  });

  await t.test('feeds toGifts unchanged', () => {
    const rows = gvizToRows(response(['No', 'K1', 'K2', 'K3', 'Answer', 'Steals'], [
      { c: [{ v: 1, f: '1' }, { v: 'Warm' }, null, { v: 'Soft' }, null, { v: 2, f: '2' }] },
    ]));
    assert.deepEqual(toGifts(rows), [{ id: '1', keywords: ['Warm', '', 'Soft'], answer: '', steals: 2 }]);
  });

  await t.test('an error response throws the sheet\'s detailed message', () => {
    const err = { status: 'error', errors: [{ reason: 'access_denied', message: 'Access denied', detailed_message: 'You need access to this sheet.' }] };
    assert.throws(() => gvizToRows(err), { message: 'You need access to this sheet.' });
  });

  await t.test('an error response without detail falls back to message, then a default', () => {
    assert.throws(() => gvizToRows({ status: 'error', errors: [{ message: 'Bad query' }] }), { message: 'Bad query' });
    assert.throws(() => gvizToRows({ status: 'error' }), { message: 'The sheet returned an error.' });
  });
});

test('diffGifts', async t => {
  await t.test('first load or new source emits nothing', () => {
    assert.deepEqual(diffGifts(null, [gift('1', 'Fan', 2)]), []);
  });

  await t.test('answer going from empty to filled is a reveal', () => {
    assert.deepEqual(diffGifts([gift('1'), gift('2')], [gift('1', 'Fan'), gift('2')]), [{ type: 'reveal', id: '1' }]);
  });

  await t.test('steal count going up is a steal', () => {
    assert.deepEqual(diffGifts([gift('1', 'Fan', 0)], [gift('1', 'Fan', 1)]), [{ type: 'steal', id: '1' }]);
    assert.deepEqual(diffGifts([gift('1', 'Fan', 1)], [gift('1', 'Fan', 2)]), [{ type: 'steal', id: '1' }]);
  });

  await t.test('a reveal and a steal in the same poll both fire', () => {
    assert.deepEqual(diffGifts([gift('1')], [gift('1', 'Fan', 1)]), [{ type: 'reveal', id: '1' }, { type: 'steal', id: '1' }]);
  });

  await t.test('a steal count going down is only a repaint', () => {
    assert.deepEqual(diffGifts([gift('1', 'Fan', 2)], [gift('1', 'Fan', 1)]), []);
  });

  await t.test('editing or clearing an answer is only a repaint', () => {
    assert.deepEqual(diffGifts([gift('1', 'Fan')], [gift('1', 'Electric Fan')]), []);
    assert.deepEqual(diffGifts([gift('1', 'Fan')], [gift('1', '')]), []);
  });

  await t.test('a gift that was not in the previous list fires nothing', () => {
    assert.deepEqual(diffGifts([gift('1')], [gift('1'), gift('2', 'Fan', 1)]), []);
  });
});

test('countdown', async t => {
  await t.test('counts down from the wall clock and stops at zero', () => {
    const c = startCountdown(20000, 1000);
    assert.equal(timeLeft(c, 1000), 20000);
    assert.equal(timeLeft(c, 6000), 15000);
    assert.equal(timeLeft(c, 99000), 0);
  });

  await t.test('time does not pass while paused, and resume continues from where it stopped', () => {
    const paused = pauseCountdown(startCountdown(20000, 0), 5000);
    assert.equal(timeLeft(paused, 60000), 15000);
    const resumed = resumeCountdown(paused, 60000);
    assert.equal(timeLeft(resumed, 62000), 13000);
  });
});

test('formatClock', async t => {
  await t.test('shows plain seconds for a short timer, rounded up so 0 means time is up', () => {
    assert.equal(formatClock(20000, 20000), '20');
    assert.equal(formatClock(100, 20000), '1');
    assert.equal(formatClock(0, 20000), '0');
  });

  await t.test('shows m:ss for a timer of a minute or more, even under a minute left', () => {
    assert.equal(formatClock(90000, 90000), '1:30');
    assert.equal(formatClock(59001, 90000), '1:00');
    assert.equal(formatClock(5000, 90000), '0:05');
  });
});
