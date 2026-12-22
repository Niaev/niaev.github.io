# niaev

A static portfolio built with HTML, CSS, JavaScript and locally hosted assets. Open `index.html` directly, or run `python3 -m http.server 8000 --bind 127.0.0.1` here and visit <http://127.0.0.1:8000/>.

## Publishing

For GitHub Pages, select the desired branch and the repository root as the publishing source. For a VPS, serve the repository root (`index.html`, subdirectories and `public/`) together. The site uses relative paths and needs no build, secrets or backend.

## Editing

- Edit the profile, project links, skills, timeline and contact address in `index.html`. The new and older project lists are always visible and linked by `#projects` and `#archive`.
- `public/css/site.css` defines the layout and effects. The six finished projects use two image sheets with three covers each. The [artwork notes](.github/ARTWORK.md) include the original prompts and interactive anchor coordinates.
- `public/js/site.js` controls the mobile menu, navigation highlighting, VHS setting and cover channels. Only the VHS preference is saved locally. The CRT texture covers the entire viewport, including all three cipher previews. Channels change at a random interval between 6 and 10 seconds while the scene is visible. Manual selection pauses rotation. Disabling VHS turns off the CRT/VHS post-processing and switches cover channels with a smooth crossfade while keeping the blinking cursors, tower/moon signals and channel rotation active; enabling reduced motion stops animations and autoplay.
- `public/js/visual-codes.js` opens the **Try Y Code** and **Try T Code** dialogs and loads their hosted writers from `ycode.tiag0nes.com` and `tcode.tiag0nes.com` on first use. The Y Code and T Code signals use the local SVG renderers in `public/js/ciphers.js` and reveal fixed, read-only messages. That file also implements the [cry2-web](https://github.com/Niaev/cry2-web) XOR encoder/decoder using the original 110-character alphabet and 3-digit overflow codes.
- `public/js/holograms.js` and `public/css/holograms.css` implement the zero-dependency 3D wireframe hologram renderer, unified canvas scheduler, and `#holo-dialog` inspector for cover channel emblems, project corners, upcoming cards, and skill tiles. `sample/index.html` and `public/js/sample-lab.js` provide an interactive `/sample/` catalog and tuning console.
- `public/js/achievements.js` and `public/css/achievements.css` implement local (`localStorage`) achievement tracking, toast pop-ups, and the hidden `/achievements/` log page (unlinked from the main page).

Space Grotesk and IBM Plex Mono are self-hosted Latin WOFF2 subsets from Fontsource. Their SIL Open Font Licenses are in `public/fonts/`.

## Quick checks

1. Run `node --test` to verify the Y Code, T Code, cry2-web, 3D hologram, achievement and navigation/tuner unit tests.
2. Check the **Projects** link with and without JavaScript.
3. Toggle **VHS** and reload. Enable reduced motion and check that the cursor, beacon and tracking band stop.
4. Open **Try Y Code** and **Try T Code**. Type `aei` and `abc` in the respective embedded writers and check that the drawings update. Close each dialog with its **Close** button.
5. Check **Try cry2-web** with `Olá, mundo` + `chave` → `Mmá113$otnwk`.
6. Switch to Cantareira and back. Check the pause button, menu, links, and CH 00 prompt Easter egg with a keyboard and at narrow screen widths. Open the São Paulo radio beacon and Cantareira moon signals and verify that **Reveal message** shows selectable, read-only text.
