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

- Font: Schibsted Grotesk (variable, latin subset), self-hosted under the SIL Open Font
  License (`site/fonts/OFL.txt`). No third-party requests.
- Light and dark follow the visitor's system setting through `light-dark()`.
- Keep private projects (home addresses, family, client or deal work) off this page.
