# Working on egouda.xyz

- The site is generated into `site/` by `python3 tools/build.py` (Python standard library, plus
  Pillow for the share pictures) and the generated pages are committed, so deploying is still
  "serve `site/`". Edit the sources, never the generated pages: `src/site.json` (home page
  words), `src/page.css`, `posts/<slug>/en.md` and `ar.md`, `tools/scenes.py`, and the words in
  `tools/build.py`. No framework, no third-party scripts, fonts or analytics.
- The one inline script (`PREFS` in `tools/build.py`) remembers the visitor's language and `[look]`
  panel choices (light, letters, size, motion) in localStorage. The served CSP allows it by hash: change it together with the `sha256-`
  in home-server's `services/egouda-site/nginx.conf` (the build stops and prints the new hash).
- Two languages, cleanly: English at `/`, Arabic at `/ar/` (right to left). Every page links
  its other-language version. Arabic text is written by Antigravity (`tools/translate.py`,
  owner's choice) in Essam's own Egyptian Arabic voice; when a post changes, update only the
  changed parts and keep the rest word for word. Use logical CSS properties (inline-start/end).
- Posts: keep Essam's writing style as is. Never invent a post or put words in his mouth.
- Animated pictures (```` ```animation ```` blocks) are plain ASCII frames the page flips with CSS:
  no SVG, no script, escaped like code. `tools/visual.py` asks Antigravity for one and checks it;
  one picture serves both languages (labels in English, caption translated).
  He writes and publishes from write.egouda.xyz (home-server `docs/egouda-write.md`), which
  commits straight to `main` and deploys it; pull before you change anything.
- Design direction: retro, futuristic, nature and ASCII art. Day is a field almanac, night
  is a moonlit meadow; both are drawn in letters by `tools/scenes.py`. Keep it simple and
  almost instant: one request a page, text instead of images, tiny fonts. Before changing the
  look, use the frontend-design skill and Google's modern-web-guidance skill, then review
  screenshots at 375 px and 1280 px in light and dark, in both languages.
- Only public facts. Do not add home-server URLs, the home layout, family members, the café,
  client or acquisition work.
- `main` is production. Deploy only merged `main` and hash-check the live files.
