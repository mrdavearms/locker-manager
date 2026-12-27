# App icon proposal: teal

A proposal only. Nothing in the app, the installers or the website uses anything in this
folder. See `preview.png` for the current icon beside the proposal.

## What changed, and why

The idea is the same: two locker doors, each with vents and a dial, on a rounded square with
the same margins as the current icon.

- Blue becomes the app's teal (`#0e4a57` to `#0a3640`), so the icon matches the screens.
- Doors are the app's warm paper (`#fffdf8`); the dials are its accent orange (`#c4511c`).
- Doors and dials are larger, the gap between doors is wider, and there are two solid vents
  instead of three faint ones, so it reads at 16 pixels. Door edges fall on whole pixels there.
- The corners are transparent. The current `resources/build/icon.png` has solid white
  corners, which show as a white square on a dark background (see the preview).

## To adopt it

1. Replace `resources/build/icon.svg` with `icon-proposal.svg`.
2. Replace `resources/build/icon.png` with a 1024 by 1024 PNG made from that SVG, keeping
   the transparent corners. electron-builder makes the Windows and Mac icons from it, and the
   root `README.md` shows it.
