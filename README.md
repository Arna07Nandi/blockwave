# Blockwave

A block-puzzle game template. Plain HTML, CSS and JavaScript. No build step, no dependencies, no asset files.

Drag blocks from the tray onto the 8x8 grid. Fill a full row or column to clear it. Score points, beat your best score, and use a rewarded revive when the game ends.

## Files

- `index.html` - page and HUD
- `style.css` - theme and responsive layout
- `game.js` - game logic
- `manifest.webmanifest`, `sw.js` - installable app and offline support
- `icon-*.png`, `screenshot-*.png` - app icons and store screenshots

## Play locally

Open `index.html` in a browser. For the installable app and offline mode, serve the folder over HTTPS (or localhost) so the service worker can run:

```
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Install on a phone

Open the page in Chrome or Safari, then use "Install app" or "Add to Home Screen". The game opens full screen and works offline after the first visit.

## Customize

- Colors: edit the `COLORS` array in `game.js` and the CSS variables in `style.css`.
- Shapes: edit the `SHAPES` array in `game.js`.
- Board size: change `ROWS` and `COLS` in `game.js`.
- Brand name: edit the `.brand` text in `index.html` and `name` / `short_name` in `manifest.webmanifest`.
- Icons: replace `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` and `icon-200.png`.

## Sound

Sound is generated with the Web Audio API, so there are no audio files. A speaker button in the HUD turns sound on and off. The choice is saved in the browser.

## Rewarded revive (ads)

`showRewardedAd(done)` is a hook. By default it shows a 3 second demo overlay and calls `done(true)`. To use a real ad network, set this before the game loads:

```js
window.BlockwaveAds = {
  show: function (done) { /* show your ad, then call done(true) on reward */ }
};
```

The player gets one revive per run. It clears the bottom 3 rows, refills the tray, and refills the board if no piece fits.

## License

Use in one end product. Reskinning and selling the result is allowed. Do not resell this template as-is.
```

## Store screenshots

`screenshot-mobile.png` (1080x1920) and `screenshot-wide.png` (1920x1080) are ready for the store listing. `preview-banner.png` (1600x800) is the listing banner.
