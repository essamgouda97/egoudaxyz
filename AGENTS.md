# Working on egouda.xyz

- The site is `site/index.html` plus fonts and a favicon. Keep it hand-written: no
  framework, no build step, no third-party scripts, fonts or analytics.
- Design direction: retro, futuristic, nature and ASCII art. Day is a field almanac, night
  is a moonlit meadow; both are drawn in letters by `tools/scenes.py`. Keep it simple, a list
  of everything built, and almost instant: no script, no images, tiny fonts. Before changing the look, use the frontend-design
  skill and Google's modern-web-guidance
  skill, then review screenshots at 375 px and 1280 px in light and dark.
- Only public facts. Do not add home-server URLs, the home layout, family members, the café,
  client or acquisition work.
- `main` is production. Deploy only merged `main` and hash-check the live file.
