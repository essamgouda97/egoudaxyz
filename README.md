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

- Fonts: Handjet (display, Latin and Arabic) and Geologica (text), self-hosted under the SIL Open Font
  License (`site/fonts/OFL-*.txt`). No third-party requests.
- Dark only (the Foxfire concept). Motion is slow and calm; reduced motion shows the grown result.
- Keep private projects (home addresses, family, client or deal work) off this page.
- `site/app.js` draws the hero mycelium (space colonisation), the scroll thread and one
  canvas specimen per project, only while visible.
- Resume: `site/resume/`. After editing it, regenerate the one-page PDF with headless
  Chrome against the local server:
  `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --no-pdf-header-footer --print-to-pdf=site/resume/Essam-Gouda-Resume.pdf http://127.0.0.1:8765/resume/`
  and check it is still one page.
- Contact: egouda@bokralabs.com (Bokra Labs).
