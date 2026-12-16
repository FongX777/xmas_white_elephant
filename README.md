# White Elephant Gift Exchange

A one-page app for running a Christmas white elephant gift exchange on a projector. It shows a title screen, four slides that explain the rules, and a board with one card per gift.

![Game board showing gift keywords, revealed gifts, and locked gifts during play](docs/images/gameplay.png)

The host runs the game from a spreadsheet. When the host types a gift's name, its card flips over. When the host raises a gift's steal count, the card gets a sticker or a lock. The page only displays what the spreadsheet says. It does not track players or turns.

## Run the app

1. Open `index.html` in Chrome by double-clicking it. There is nothing to install or build.
2. In the dialog, connect a [Google Sheet](#connect-a-google-sheet) or a [local CSV file](#connect-a-local-csv-file).
3. Put the window on the projector and make it full screen.

To try it first, connect `sample/gifts-test.csv`. Type a name in the Answer column and save the file. The card flips.

The page remembers your choice for the next visit. To change it, click the status pill on the title screen or at the top right of the board. While syncing works, the pill shrinks to a small green dot. Hover over the dot to see the last sync time.

## Spreadsheet format

The page skips the first row, which is the header. It reads the columns by position, so keep this order:

| No | Keyword 1 | Keyword 2 | Keyword 3 | Answer | Steals |
|----|-----------|-----------|-----------|--------|--------|
| 1 | Rainy | Foldable | Handle | | 0 |

- **No** must be different for every gift. The page ignores a row with an empty No.
- **Answer** is the gift's name. Type it to flip the card. Clear it to flip the card back.
- **Steals** is `0`, `1` or `2`. At `1`, the card shows "Stolen once!". At `2`, it shows a red X and a LOCKED stamp. A higher number counts as `2`.

The board has four columns and adds rows to fit the number of gifts.

Two sample files have 16 unopened gifts each. `sample/gifts.csv` is a starting point for a real game. `sample/gifts-test.csv` is for testing, and includes Chinese text, a comma inside a keyword and a long keyword.

## Connect a Google Sheet

1. Create a sheet with the columns above.
2. Select the columns, then choose **Format > Number > Plain text**. Without this step, Google can return an empty value for a cell that does not match the rest of its column.
3. Choose **Share**, then set **General access** to **Anyone with the link** and **Viewer**.
4. Copy the link from the browser's address bar. A link from **Publish to web** does not work.
5. In the app's dialog, paste the link and click **Connect sheet**.

If the link contains a tab's `gid`, the app reads that tab.

## Connect a local CSV file

This option needs Chrome or Edge.

1. In the dialog, click **Choose CSV file…** and pick the file.
2. Edit the file in Excel, Numbers or a text editor. Save it as **CSV UTF-8** to keep Chinese text readable.

After a reload, the browser may ask for permission to read the file again. If the pill says "Click to reconnect", click it and then click **Reconnect**.

## Controls

| Key | Title screen | Slides | Board |
|-----|--------------|--------|-------|
| Right arrow, Page Down, Space, Enter | Start the slides | Next step | No effect |
| Left arrow, Page Up | No effect | Previous step | No effect |
| Esc | No effect | Title screen | Title screen, or closes the turn timer if it is open |

Presentation clickers work, because they send Page Down and Page Up or the arrow keys. **Start Game** on the title screen skips the slides.

## Timers

- **Meet the gifts (slide 4).** The second step of slide 4 shows a 90-second countdown, and it starts when that step appears. Players come up and look at the gifts. Click **Pause** to hold it. Going back a step or leaving the slide resets it.
- **Turn timer (board).** Click **⏱ 20s** at the top right of the board. A 20-second countdown opens in the middle of the screen. Use **Pause**, **Resume** and **Quit**. When time is up, **Again** starts a new 20 seconds. The arrow keys and the clicker do nothing while it is open.

To change a length, edit `MEET_SECONDS` in `screens.js` or `TURN_SECONDS` in `turn-timer.js`.

To open a screen directly when you rehearse, add one of these to the end of the URL, then reload the page:

- `#game` opens the board.
- `#slide2` opens slide 2. `#slide4` opens slide 4.
- `#slide2/3` opens slide 2 with its first three steps shown.

## Game rules

These are the rules on the slides:

1. Everyone brings one gift. Each gift has a number and three keywords, and players guess what is inside.
2. Players take turns in order of player number. On your turn, **pick** a wrapped gift or **steal** an opened one.
3. If someone steals your gift, you pick or steal right away.
4. A gift can be stolen at most twice. After the second steal, it is locked. Picking a gift does not count as a steal.
5. A gift stolen this round cannot be stolen again in the same round. The host keeps track of this, because the page does not.
6. Player 1 has nothing to steal at the start, so they pick. After the last player, Player 1 may swap with anyone, but not for a locked gift.

## How the code works

```text
Google Sheet --+
               +--> rows --> toGifts --> diffGifts --> board.render
Local CSV -----+             (core.js)   (core.js)     (board.js)
   (sources.js)

app.js repeats this 1.5 seconds after each read finishes.
```

`diffGifts` compares the new gift list with the previous one and returns `reveal` and `steal` events. `board.render` first repaints every card from the new list, then plays an animation for each event. Because the repaint does not depend on the events, the board is always correct after a reload or a missed read. If a read fails, the board stays as it is, the status pill shows the error, and the app tries again.

| File | What it does |
|------|--------------|
| `index.html` | All the markup: title screen, slides, board, card template and dialog |
| `styles.css` | All the styling and animations |
| `core.js` | Pure functions: parses CSV and sheet data, builds the gift list, finds what changed |
| `sources.js` | Reads the Google Sheet or the CSV file, and remembers which one you chose |
| `board.js` | Draws the cards, shrinks text until it fits, plays the animations |
| `screens.js` | Moves between the title screen, the slides and the board |
| `background.js` | Draws the snow and the string of lights |
| `app.js` | Runs the read loop, the status pill and the dialog |
| `tests/core.test.js` | Unit tests for `core.js` |
| `mockup.html` | The original design mockup. The app does not use it. |

Two constraints come from opening the page as a file, without a server:

- **The scripts are plain scripts.** Chrome blocks ES modules on a `file://` page. `core.js`, `sources.js` and `board.js` share their functions through `window.WhiteElephant`, so the order of the script tags in `index.html` matters.
- **The Google Sheet loads through a script tag (JSONP).** The browser blocks `fetch` to Google from a `file://` page.

### Where to make common changes

| To change | Edit |
|-----------|------|
| How often the page reads the data | `POLL_MS` in `app.js` |
| The order of the spreadsheet columns | `toGifts` in `core.js`, and the column list in the dialog in `index.html` |
| The number of keywords | `toGifts` in `core.js`, and the card template (`.keywords` and `.hint`) and the dialog in `index.html` |
| The maximum number of steals | `MAX_STEALS` in `core.js`, the `data-steals` rules in `styles.css`, the card template and the text in `index.html`, and the tests |
| The number of board columns | `COLUMNS` in `board.js` and `grid-template-columns` for `main` in `styles.css` |
| The text on the slides | `index.html`. Elements with the same `data-frag` number appear together. |

### Known limit

If you insert a row in the middle of the spreadsheet during a game, the new card appears at the end of the board. Reload the page to put the cards in spreadsheet order.

## Run the tests

You need Node.js. Run this command in the project folder:

```
node --test
```

The tests cover `core.js` only. After you change another file, open the page and check it with `sample/gifts-test.csv`.
