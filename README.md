# Beach Head 2026

A modern, mobile-first three.js tribute to **Beach Head** (Access Software, 1983, Commodore 64).
Built to play in Safari on iPhone (landscape, touch controls, add to home screen), and on desktop browsers.

**Play:** https://pathassey-code.github.io/beach-head/

## Stages

1. **The Hidden Passage**: steer the lead destroyer through a rocky channel. Avoid drifting mines, torpedo ambushes and the rocks, or shoot the mines with the deck gun.
2. **Air Raid**: the classic stage. You man a first-person twin 40mm AA gun against dive bombers, level bombers and low strafers. The shells have a proximity fuse, and gold diamonds show the lead point. Red arrows point to aircraft off screen.
3. **Fleet Action**: lay the main battery on enemy ships. Set elevation to match the range readout, watch your splashes and correct. Use ZOOM for binoculars.
4. **Storm Kuhn-Lin**: drive tanks up the beach past tank traps. Knock out pillboxes and enemy armour, then destroy the fortress of Kuhn-Lin.

Your score, fleet count (ships, which become tanks on the beach) and high score carry through the stages. Clearing all four starts a harder wave.

## Controls

| | iPhone / touch | Desktop |
|---|---|---|
| Aim / steer / drive | Left thumb, a floating virtual stick (anywhere on the left half) | WASD / arrow keys, or mouse (click to lock the pointer) in stages 2 and 3 |
| Fire | Right thumb, hold anywhere on the right half | Space or left click |
| Binoculars (stage 3) | ZOOM button | Z / right click |
| Pause | II button | Esc / P |

## Tech

* three.js r170 (vendored ES modules, import map, no build step). Everything lives in `site/`.
* Preetham atmospheric sky, a reflective ocean (three.js Water shader), and a procedural FBM cloud layer. Image-based lighting comes from a PMREM of the sky.
* PBR materials on procedurally modelled ships, aircraft, tanks, mines, rocks, bunkers and the fortress. Soft shadows, ACES tone mapping, and bloom where performance allows.
* GPU point-sprite particles for fire, smoke, flak, spray and wakes, plus instanced tracers and debris.
* Adaptive quality: it drops bloom first, then pixel ratio (down to 0.6), then shadows, if frames run slower than about 48 fps. It scales back up when there is headroom. Use `?q=low` or `?q=high` to force a level.
* All sound is synthesised with WebAudio, with no samples. Audio unlocks on the first tap, as iOS requires.
* iOS: `viewport-fit=cover` with safe-area insets, no scroll, pinch or double-tap zoom, a portrait "rotate your phone" prompt, and a web app manifest plus apple-touch-icon for a fullscreen home-screen launch.

Debug URL parameters: `?stage=1..4` jumps to a stage, `&go` skips the briefing card, and `&q=low|high` sets quality.

## Asset credits

* Rock (cliff_side), sand (coast_sand_01), concrete (chipped_concrete) and metal plate (metal_plate) textures: [Poly Haven](https://polyhaven.com), **CC0**.
* Ocean normal map `waternormals.jpg`: from the three.js examples (MIT).
* three.js: MIT licence.
* All models, the camouflage, the KUHN-LIN sign, particles, clouds, music and sound effects are procedural and original to this project.

Beach Head is a trademark of its respective owners. This is a non-commercial fan tribute. It uses no code, graphics or audio from the original game.

## Tests

`npm i` installs three and Playwright. These scripts drive Chrome with SwiftShader WebGL under iPhone 15 Pro landscape emulation:

* `node tests/touch.mjs` checks title tap, card tap, the virtual stick, the multi-touch fire zone and audio unlock.
* `node tests/shots.mjs` captures the screenshots in `screens/`.
