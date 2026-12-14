#!/usr/bin/env python3
"""Embed the two smallest fonts (Doto and Departure Mono, about 3 KB each) in site/index.html.

A font in its own file arrives after the first paint, and the browser then lays out and draws
every line again; on a slow phone that second pass blocked the page for about 120 ms. Embedded,
the fonts are there for the first layout. Each embedded source is followed by a comment naming
its file in site/fonts, which this script reads:

    src: url(data:font/woff2;base64,...) format("woff2"); /* site/fonts/doto.woff2 */

Run from the repository root after changing a font: python3 tools/inline_fonts.py
"""
import base64, re, sys

PATTERN = re.compile(r'url\(data:font/woff2;base64,[A-Za-z0-9+/=]*\)( format\("woff2"\);\s*/\* (site/fonts/[\w.-]+) \*/)')


def embed(match):
    data = base64.b64encode(open(match.group(2), 'rb').read()).decode()
    return f'url(data:font/woff2;base64,{data}){match.group(1)}'


def main(path='site/index.html'):
    page = open(path, encoding='utf-8').read()
    page, count = PATTERN.subn(embed, page)
    if not count:
        sys.exit(f'{path}: no embedded font sources found')
    open(path, 'w', encoding='utf-8').write(page)
    print(f'embedded {count} fonts')


if __name__ == '__main__':
    main(*sys.argv[1:])
