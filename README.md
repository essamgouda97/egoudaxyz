# egouda.xyz

Essam Gouda's profile site. Hand-written HTML and CSS in `site/`, no build step and no
JavaScript framework. The previous SvelteKit app (portfolio, blog, services) lives in Git
history before the December 2026 rewrite.

## Run it locally

```sh
python3 -m http.server 8765 --directory site
```

Then open http://127.0.0.1:8765/.

## Deploy

`main` is production. The home server serves `site/` from a checkout of this repository
through a Cloudflare Tunnel; see `docs/egouda-site.md` in the home-server repository for the
deploy and verify commands. Merge to `main`, then deploy that exact commit.

## Notes

- One page, two looks. By day (light system setting) it is a field almanac: a sun over pine
  ridges. By night (dark) it is a meadow under the moon with a lit cabin. The little house in
  both pictures is the home server. The `[ ] night` / `[ ] day` box in the top bar swaps to
  the other look for this visit: it is a plain checkbox read by CSS `:has()`, so the page has
  no JavaScript at all. Swapping redraws the picture row by row (one 0.9 s step-wipe) while the
  colours fade; with reduced motion the pictures crossfade instead. Fireflies blink three
  times once it is night, then nothing moves.
- The two pictures are plain text, drawn by `tools/scenes.py` (shading plus ordered dithering)
  and pasted into `site/index.html` between the `<!-- day picture -->` and
  `<!-- night picture -->` markers. Change a scene there, then run `python3 tools/scenes.py`.
- Fonts, self-hosted under the SIL Open Font License (`site/fonts/OFL-*.txt`) and cut down to
  the characters the page uses: Doto (day headings), IBM Plex Mono (day text), Departure Mono
  (night text and both pictures), Reem Kufi (the Arabic name, those letters only). The resume
  keeps Handjet and Geologica. No third-party requests.
- Keep private projects (home addresses, family, client or deal work) off this page.
- Resume: `site/resume/`. After editing it, regenerate the one-page PDF with headless
  Chrome against the local server:
  `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --no-pdf-header-footer --print-to-pdf=site/resume/Essam-Gouda-Resume.pdf http://127.0.0.1:8765/resume/`
  and check it is still one page.
- Contact: egouda@bokralabs.com (Bokra Labs).
- The three.js version (December 2026, PRs 1 to 13) is in Git history.

## Keep it instant

The owner wants the page fast and almost instant on a phone. Keep these:

- One HTML file with its CSS inline and no script. Every picture is text, not an image.
- Fonts are cut to the characters used (`pyftsubset --unicodes=U+0020-007E`). The two
  smallest (Doto, Departure Mono) are embedded in the page by `tools/inline_fonts.py`, so the
  first layout already has them; a font file arriving later makes the browser lay out and draw
  everything again (about 120 ms of blocking on a slow phone). That needs `font-src 'self' data:`
  in the site's CSP (home-server `services/egouda-site/nginx.conf`). Plex is preloaded for the
  day look only; the Arabic name's font loads on its own.
- Nothing animates at rest. Motion only on a theme swap, and never under reduced motion.
- Measure before and after on a 375×812 phone with 4× CPU slowdown and a slow network:
  bytes, requests, LCP, CLS and total blocking time. The 2026-12-13 rewrite: 31 KB in 4 requests
  instead of 527 KB in 21 (see the PR for the full numbers).
