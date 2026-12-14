#!/usr/bin/env python3
"""Build every page of egouda.xyz, in English and Arabic, from src/ and posts/ into site/.

    python3 tools/build.py        # run from anywhere; then commit site/ together with the sources

Sources (edit these, never the generated pages):
  src/site.json            the home page's words, each with "en" and "ar"
  src/page.css             the one stylesheet
  posts/<slug>/en.md       a post (Markdown, see tools/markdown.py); ar.md is its Arabic version.
                           Other files in the folder (pictures) are published next to the post.
  tools/scenes.py          the drawings in letters
  WORDS below              the small words around the pages (menu, dates, share...)

Front matter of a post: title, date (YYYY-MM-DD), description, and optionally updated,
tags, unlisted: true (published at its address but left out of lists, feeds and search) or
draft: true (not published at all).

Writes:
  site/index.html, site/ar/index.html                    home page
  site/blog/index.html, site/ar/blog/index.html          all posts
  site/blog/<slug>/index.html, site/ar/blog/<slug>/...   one page per post, with card.png: the
                                                         picture chat apps show when the link is shared
  site/blog/feed.xml, site/ar/blog/feed.xml              Atom feeds
  site/sitemap.xml

Every page is one request: the stylesheet is inlined and the fonts embedded, so the first
layout already has them. Pages need no script; sky.js (the day/night scene) and share.js (the
[share] button) only add to them. Generated files left over from a removed post are deleted.
Needs Pillow for the share pictures (pip install pillow); everything else is the standard library.
"""
import base64
import hashlib
import html
import json
import math
import re
import shutil
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import markdown  # noqa: E402
import scenes    # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
SITE, SRC, POSTS = ROOT / 'site', ROOT / 'src', ROOT / 'posts'
ORIGIN = 'https://egouda.xyz'
EMAIL = 'egouda@bokralabs.com'
GITHUB = 'https://github.com/essamgouda97'
SLUG = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')

MONTHS = {
    'en': 'January February March April May June July August September October November December'.split(),
    'ar': 'يناير فبراير مارس أبريل مايو يونيو يوليو أغسطس سبتمبر أكتوبر نوفمبر ديسمبر'.split(),
}

WORDS = {
    'en': {
        'dir': 'ltr', 'name': 'Essam Gouda', 'other_name': 'عصام جودة',
        'description': 'Essam Gouda is an ML engineer in Canada who builds whole systems, from the server in '
                       'his house to the app on your phone. Everything he has built, and what he writes about it.',
        'og_description': "ML engineer. Everything I've built, grown from one machine in my house.",
        'menu': 'Main', 'home': '[home]', 'writing': '[blogs]', 'resume': '[resume]',
        'switch': '[عربي]', 'look': '[look]', 'look_label': 'How the site looks',
        'look_rows': [('look', 'Light', [('auto', 'like device'), ('day', 'day'), ('night', 'night')]),
                      ('letters', 'Letters', [('auto', 'with the light'), ('almanac', 'notebook'), ('terminal', 'terminal'), ('plain', 'plain')]),
                      ('size', 'Size', [('s', 'smaller'), ('m', 'usual'), ('l', 'larger')]),
                      ('motion', 'Motion', [('gentle', 'gentle'), ('still', 'still')])],
        'day_art': 'Drawing in letters: the sun over three ridges of pine forest, with a small hut on the nearest hill.',
        'night_art': 'Drawing in letters: a crescent moon over a meadow, pine trees, fireflies and a small cabin with a lit window.',
        'writing_title': 'Blogs', 'writing_note': 'Notes on what I build and why.',
        'all_writing': '[all blogs]', 'back': '← all blogs',
        'blog_title': 'Blogs', 'blog_intro': 'Notes on what I build and why, in English and Arabic.',
        'feed': 'Follow with any feed reader: [feed]', 'no_posts': 'Nothing here yet.',
        'only_other': 'in Arabic', 'updated': 'updated', 'minutes': '{} min read',
        'share': '[share]', 'copied': '[link copied]', 'read_other': '[اقرأها بالعربي]',
        'talk': 'Want to talk about any of these?', 'talk_post': 'Thoughts on this? Write to me at',
        'elsewhere': 'Code on', 'wpm': 220,
    },
    'ar': {
        'dir': 'rtl', 'name': 'عصام جودة', 'other_name': 'Essam Gouda',
        'description': 'عصام جودة مهندس ML في كندا، بيبني أنظمة كاملة، من الـserver اللي في بيته لحد الـapp '
                       'اللي على موبايلك. كل حاجة بناها، واللي بيكتبه عنها.',
        'og_description': 'مهندس ML. كل حاجة بنيتها، طالعة من جهاز واحد في بيتي.',
        'menu': 'الرئيسية', 'home': '[الرئيسية]', 'writing': '[تدوينات]', 'resume': '[السيرة]',
        'switch': '[english]', 'look': '[الشكل]', 'look_label': 'شكل الموقع',
        'look_rows': [('look', 'الإضاءة', [('auto', 'زي الجهاز'), ('day', 'نهار'), ('night', 'ليل')]),
                      ('letters', 'الخط', [('auto', 'مع الإضاءة'), ('almanac', 'كراسة'), ('terminal', 'تيرمينال'), ('plain', 'عادي')]),
                      ('size', 'الحجم', [('s', 'أصغر'), ('m', 'عادي'), ('l', 'أكبر')]),
                      ('motion', 'الحركة', [('gentle', 'هادية'), ('still', 'ثابتة')])],
        'day_art': 'رسمة بالحروف: الشمس فوق تلات صفوف من غابات الصنوبر، وكوخ صغير على أقرب تل.',
        'night_art': 'رسمة بالحروف: هلال فوق مرج، شجر صنوبر، يراعات، وكوخ صغير شباكه منور.',
        'writing_title': 'تدوينات', 'writing_note': 'عن الحاجات اللي ببنيها وليه.',
        'all_writing': '[كل التدوينات]', 'back': '→ كل التدوينات',
        'blog_title': 'تدوينات', 'blog_intro': 'عن الحاجات اللي ببنيها وليه، بالعربي والإنجليزي.',
        'feed': 'تابع من أي feed reader: [feed]', 'no_posts': 'لسه مفيش حاجة هنا.',
        'only_other': 'بالإنجليزي', 'updated': 'اتحدثت', 'minutes': '{} دقايق قراءة',
        'share': '[شارك]', 'copied': '[اتنسخ اللينك]', 'read_other': '[read it in English]',
        'talk': 'عايز تتكلم عن أي حاجة فيهم؟', 'talk_post': 'عندك رأي؟ ابعتلي على',
        'elsewhere': 'الكود على', 'wpm': 180,
    },
}
OTHER = {'en': 'ar', 'ar': 'en'}


# ---------------------------------------------------------------- addresses

def prefix(lang):
    return '' if lang == 'en' else '/ar'


def home_path(lang):
    return f'{prefix(lang)}/'


def blog_path(lang):
    return f'{prefix(lang)}/blog/'


def post_path(lang, slug):
    return f'{prefix(lang)}/blog/{slug}/'


def out_file(path):
    """/ar/blog/x/ -> site/ar/blog/x/index.html"""
    return SITE / path.strip('/') / 'index.html' if path != '/' else SITE / 'index.html'


def esc(text):
    return html.escape(str(text), quote=True)


def nice_date(iso, lang):
    d = date.fromisoformat(str(iso))
    return f'{d.day} {MONTHS[lang][d.month - 1]} {d.year}'


# ---------------------------------------------------------------- fonts and style

def font_data(name):
    data = (SITE / 'fonts' / name).read_bytes()
    return f'url(data:font/woff2;base64,{base64.b64encode(data).decode()})'


def stylesheet(lang):
    css = (SRC / 'page.css').read_text(encoding='utf-8')
    css = re.sub(r'url\("/fonts/((?:doto|plex-mono-400|departure-mono)\.woff2)"\)', lambda m: font_data(m.group(1)), css)
    if lang == 'ar':
        kufi = f'@font-face {{ font-family: "Reem Kufi"; font-weight: 400 700; font-display: swap; src: {font_data("reem-kufi-arabic.woff2")} format("woff2"); }}'
    else:
        kufi = '@font-face { font-family: "Reem Kufi"; font-weight: 400 700; font-display: swap; src: url("/fonts/reem-kufi-name.woff2") format("woff2"); }'
    return css + kufi + '\n'


# ---------------------------------------------------------------- the frame of every page

# Remembers the visitor's own choices on this device (localStorage, nothing sent anywhere):
# - language: picking the other language with its switch link makes later visits open pages in
#   that language when a version exists;
# - the [look] panel: light (day/night), letters, size and motion. A choice other than the
#   default is kept on every page; picking the default again forgets it. Until the
#   panel's radios exist, the choices sit on <html> as classes (look-night, size-l, ...).
# It also closes the panel on a tap outside it or Escape. It runs in <head> so the right page and
# look show from the first paint. The served CSP allows exactly this script by its hash: change
# it here and the hash in home-server's services/egouda-site/nginx.conf together (build.py checks
# PREFS_SHA256 and prints the new one).
PREFS = ("(()=>{try{const s=localStorage,d=document.documentElement,l=s.getItem('lang'),"
         "a=l&&l!==d.lang&&document.querySelector('link[rel=alternate][hreflang=\"'+l+'\"]');"
         "if(a){location.replace(new URL(a.href).pathname);return}"
         "const K=['look','letters','size','motion'],v={};"
         "for(const k of K){const x=s.getItem(k);if(x){v[k]=x;d.classList.add(k+'-'+x)}}"
         "document.addEventListener('readystatechange',()=>{for(const k in v){const i=document.getElementById(k+'-'+v[k]);"
         "if(i)i.checked=true;d.classList.remove(k+'-'+v[k])}},{once:true});"
         "const open=()=>document.querySelector('details.look[open]');"
         "document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('a[data-lang]');"
         "if(t)s.setItem('lang',t.dataset.lang);const o=open();if(o&&!o.contains(e.target))o.open=false});"
         "document.addEventListener('keydown',e=>{const o=open();if(o&&e.key==='Escape'){o.open=false;o.querySelector('summary').focus()}});"
         "document.addEventListener('change',e=>{const i=e.target;if(!K.includes(i.name))return;"
         "i.defaultChecked?s.removeItem(i.name):s.setItem(i.name,i.value)})}catch(e){}})()")
PREFS_SHA256 = '8gtwRq+3hT0y2sTB9SxOdYUmXJX2NWGKQbmWi4QP0Wc='


GLYPH = {'look': lambda v: f'<i class="chip c-{v}" aria-hidden="true">Aa</i>',
         'letters': lambda v: f'<i class="face {v}" aria-hidden="true">Essam</i>',
         'size': lambda v: f'<i class="size" style="font-size:{ {"s": 0.8, "m": 1, "l": 1.3}[v] }rem" aria-hidden="true">A</i>',
         'motion': lambda v: f'<i class="glyph {v}" aria-hidden="true">{"*.*" if v == "gentle" else ". ."}</i>'}


DEFAULT = {'look': 'auto', 'letters': 'auto', 'size': 'm', 'motion': 'gentle'}


def look_panel(w):
    """The [look] panel: one row of radio buttons per choice, the default one checked."""
    rows = []
    for name, legend, options in w['look_rows']:
        opts = ''.join(f'<label><input type="radio" name="{name}" id="{name}-{value}" value="{value}"{" checked" if value == DEFAULT[name] else ""}>'
                       f'{GLYPH[name](value)}{esc(label)}</label>' for value, label in options)
        rows.append(f'<fieldset><legend>{esc(legend)}</legend><div class="opts">{opts}</div></fieldset>')
    return (f'    <details class="look"><summary>{esc(w["look"])}</summary>'
            f'<div class="dial" role="group" aria-label="{esc(w["look_label"])}">{"".join(rows)}</div></details>')


def page(lang, *, path, title, description, body, alternate=None, og_type='website', image=None,
         image_alt='', og_description=None, noindex=False, scripts=(), jsonld=None, published=None, modified=None):
    w = WORDS[lang]
    other = OTHER[lang]
    switch_to = alternate or home_path(other)
    head = [
        '<!doctype html>',
        f'<html lang="{lang}" dir="{w["dir"]}">',
        '<head>',
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        '<meta name="color-scheme" content="light dark">',
        '<meta name="theme-color" content="#ecefe3" media="(prefers-color-scheme: light)">',
        '<meta name="theme-color" content="#121a33" media="(prefers-color-scheme: dark)">',
        '<meta name="text-scale" content="scale">',
        f'<title>{esc(title)}</title>',
        f'<meta name="description" content="{esc(description)}">',
        f'<link rel="canonical" href="{ORIGIN}{path}">',
    ]
    if noindex:
        head.append('<meta name="robots" content="noindex">')
    if alternate:
        head += [f'<link rel="alternate" hreflang="{lang}" href="{ORIGIN}{path}">',
                 f'<link rel="alternate" hreflang="{other}" href="{ORIGIN}{alternate}">']
    head += [
        f'<link rel="alternate" type="application/atom+xml" title="{esc(w["blog_title"])} · {esc(w["name"])}" href="{blog_path(lang)}feed.xml">',
        f'<meta property="og:type" content="{og_type}">',
        f'<meta property="og:title" content="{esc(title)}">',
        f'<meta property="og:description" content="{esc(og_description or description)}">',
        f'<meta property="og:url" content="{ORIGIN}{path}">',
        f'<meta property="og:locale" content="{"en_CA" if lang == "en" else "ar_EG"}">',
        f'<meta property="og:site_name" content="{esc(w["name"])}">',
    ]
    if image:
        head += [f'<meta property="og:image" content="{ORIGIN}{image}">',
                 '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
                 f'<meta property="og:image:alt" content="{esc(image_alt)}">',
                 '<meta name="twitter:card" content="summary_large_image">']
    if published:
        head.append(f'<meta property="article:published_time" content="{published}">')
    if modified:
        head.append(f'<meta property="article:modified_time" content="{modified}">')
    if jsonld:
        head.append('<script type="application/ld+json">\n'
                    + json.dumps(jsonld, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') + '\n</script>')
    head += ['<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
             f'<script>{PREFS}</script>', f'<style>\n{stylesheet(lang)}</style>', '</head>', '<body>', '<div class="wrap">']
    is_home = path == home_path(lang)
    links = ([('writing', blog_path(lang)), ('resume', '/resume/')] if is_home
             else [('home', home_path(lang)), ('writing', blog_path(lang))])
    nav = [f'<nav aria-label="{esc(w["menu"])}">', '  <ul>']
    nav += [f'    <li><a href="{href}"{" aria-current=\"page\"" if href == path else ""}>{esc(w[key])}</a></li>'
            for key, href in links]
    nav += ['  </ul>', '  <div class="end">',
            f'    <a href="{switch_to}" hreflang="{other}" lang="{other}" data-lang="{other}">{esc(w["switch"])}</a>',
            look_panel(w),
            '  </div>', '</nav>']
    foot = ['<footer>',
            f'  <p>{esc(w["talk"] if is_home else w["talk_post"])} <a href="mailto:{EMAIL}">{EMAIL}</a></p>',
            f'  <p>{esc(w["elsewhere"])} <a href="{GITHUB}">github</a></p>',
            '  <div class="meadow">', '<!-- meadow -->', f'<pre aria-hidden="true">{MEADOW}</pre>', '  </div>',
            '</footer>', '</div>']
    foot += [f'<script type="module" src="{src}"></script>' for src in scripts]
    foot += ['</body>', '</html>', '']
    return '\n'.join(head + nav + [''] + [body] + [''] + foot)


# ---------------------------------------------------------------- home page

def project_html(p, lang):
    pick = lambda field: (p.get(field) or {}).get(lang) or (p.get(field) or {}).get('en', '')
    link = f' <a href="{esc(p["href"])}">{esc(pick("link"))}</a>' if p.get('href') else ''
    made = f'<small>{esc(pick("made"))}</small>' if p.get('made') else ''
    return (f'  <li><pre aria-hidden="true">{esc(p["icon"])}</pre><div><h3>{esc(pick("name"))}</h3>{link}\n'
            f'    <p>{esc(pick("text"))}</p>{made}</div></li>')


def post_list(lang, posts, limit=None):
    """The newest listed posts: this language's version where there is one, else the other's."""
    items = []
    for post in posts[:limit]:
        version = post['versions'].get(lang)
        shown_lang = lang if version else OTHER[lang]
        version = version or post['versions'][shown_lang]
        note = '' if shown_lang == lang else f' <span class="lang">({esc(WORDS[lang]["only_other"])})</span>'
        items.append(
            f'  <li><time datetime="{version["date"]}">{nice_date(version["date"], lang)}</time>'
            f'<a href="{post_path(shown_lang, post["slug"])}" hreflang="{shown_lang}" lang="{shown_lang}">{esc(version["title"])}</a>{note}\n'
            f'    <p lang="{shown_lang}">{esc(version["description"])}</p></li>')
    return '<ul class="posts">\n' + '\n'.join(items) + '\n</ul>'


def home(lang, site, posts):
    w = WORDS[lang]
    pick = lambda field: field.get(lang) or field['en']
    other = OTHER[lang]
    parts = ['<div class="art">',
             '<!-- day picture -->',
             f'<pre class="day" role="img" aria-label="{esc(w["day_art"])}">{DAY}</pre>',
             '<!-- night picture -->',
             f'<pre class="night" role="img" aria-label="{esc(w["night_art"])}">{NIGHT}</pre>',
             '</div>', '', '<main>',
             f'<h1>{esc(w["name"])} <span class="other" lang="{other}">{esc(w["other_name"])}</span></h1>',
             f'<p class="intro">{esc(pick(site["intro"]))}</p>']
    for group in site['groups']:
        parts += ['', f'<h2>{esc(pick(group["title"]))}</h2>', f'<p class="note">{esc(pick(group["note"]))}</p>',
                  '<ul class="projects">'] + [project_html(p, lang) for p in group['projects']] + ['</ul>']
    listed = [p for p in posts if p['listed']]
    if listed:
        parts += ['', f'<h2 id="blogs">{esc(w["writing_title"])}</h2>', f'<p class="note">{esc(w["writing_note"])}</p>',
                  post_list(lang, listed, 5),
                  f'<p class="feed"><a href="{blog_path(lang)}">{esc(w["all_writing"])}</a></p>']
    parts.append('</main>')
    person = {'@context': 'https://schema.org', '@type': 'Person', 'name': 'Essam Gouda',
              'alternateName': 'عصام جودة', 'url': f'{ORIGIN}/', 'email': f'mailto:{EMAIL}',
              'jobTitle': 'Senior ML Engineer', 'sameAs': [GITHUB],
              'alumniOf': ['University of Alberta', 'University of Nottingham']}
    return page(lang, path=home_path(lang), title=w['name'], description=w['description'], body='\n'.join(parts),
                alternate=home_path(other), og_type='profile', og_description=w['og_description'], scripts=('/sky.js',), jsonld=person,
                image=f'{home_path(lang)}card.png', image_alt=w['night_art'])


# ---------------------------------------------------------------- posts

def read_posts():
    posts = []
    for folder in sorted(p for p in POSTS.iterdir() if p.is_dir()) if POSTS.exists() else []:
        if not SLUG.match(folder.name):
            sys.exit(f'{folder}: a post folder name must be lowercase words joined by "-"')
        versions = {}
        for lang in WORDS:
            source = folder / f'{lang}.md'
            if not source.exists():
                continue
            meta, text = markdown.front_matter(source.read_text(encoding='utf-8'))
            if meta.get('draft') is True:
                continue
            for key in ('title', 'date', 'description'):
                if not meta.get(key):
                    sys.exit(f'{source}: front matter needs "{key}"')
            date.fromisoformat(str(meta['date']))
            if meta.get('updated'):
                date.fromisoformat(str(meta['updated']))
            versions[lang] = dict(meta, text=text, source=source)
        if versions:
            first = versions.get('en') or versions['ar']
            listed = not any(v.get('unlisted') is True for v in versions.values())
            posts.append({'slug': folder.name, 'folder': folder, 'versions': versions, 'listed': listed,
                          'date': str(first['date'])})
    posts.sort(key=lambda p: (p['date'], p['slug']), reverse=True)
    return posts


ARABIC = re.compile(r'[؀-ۿ]')


def mark_directions(body, lang):
    """A paragraph or quote line written mostly in the other script gets its own direction."""
    def fix(m):
        tag, inner = m.group(1), m.group(2)
        letters = re.sub(r'<[^>]+>|[^\w]', '', inner)
        share = len(ARABIC.findall(letters)) / max(1, len(letters))
        if lang == 'en' and share > 0.6:
            return f'<{tag} lang="ar" dir="rtl">{inner}</{tag}>'
        if lang == 'ar' and share < 0.2 and len(letters) > 20:
            return f'<{tag} lang="en" dir="ltr">{inner}</{tag}>'
        return m.group(0)
    return re.sub(r'<(p|li|h2|h3)>(.*?)</\1>', fix, body, flags=re.S)


def absolute_assets(body, slug):
    """Pictures written as a bare file name live next to the post: /blog/<slug>/<file>."""
    return re.sub(r'(<img src=")(?![a-z]+:|/|#)([^"]+)"', lambda m: f'{m.group(1)}/blog/{slug}/{m.group(2)}"', body)


def minutes(text, lang):
    words = len(re.findall(r'\w+', re.sub(r'```.*?```', '', text, flags=re.S)))
    return max(1, math.ceil(words / WORDS[lang]['wpm']))


def post_page(post, lang):
    w = WORDS[lang]
    v = post['versions'][lang]
    slug = post['slug']
    other = OTHER[lang]
    body, _ = markdown.to_html(v['text'])
    body = mark_directions(absolute_assets(body, slug), lang)
    path = post_path(lang, slug)
    url = f'{ORIGIN}{path}'
    alternate = post_path(other, slug) if other in post['versions'] else None
    byline = [f'<time datetime="{v["date"]}">{nice_date(v["date"], lang)}</time>']
    if v.get('updated') and str(v['updated']) != str(v['date']):
        byline.append(f'<span>{esc(w["updated"])} <time datetime="{v["updated"]}">{nice_date(v["updated"], lang)}</time></span>')
    byline.append(f'<span>{esc(w["minutes"].format(minutes(v["text"], lang)))}</span>')
    mail = f'mailto:?subject={html.escape(_q(v["title"]))}&amp;body={html.escape(_q(url))}'
    byline.append(f'<a class="share" href="{mail}" data-url="{url}" data-title="{esc(v["title"])}" '
                  f'data-copied="{esc(w["copied"])}">{esc(w["share"])}</a>')
    if alternate:
        byline.append(f'<a href="{alternate}" hreflang="{other}" lang="{other}" data-lang="{other}">{esc(w["read_other"])}</a>')
    article = '\n'.join([
        '<main class="post">',
        f'<a class="back" href="{blog_path(lang)}">{esc(w["back"])}</a>',
        '<article>',
        f'<h1>{markdown.inline(v["title"])}</h1>',
        f'<p class="byline">{" ".join(byline)}</p>',
        f'<div class="body">\n{body}\n</div>',
        '</article>',
        '</main>'])
    card = f'{path}card.png'
    data = {'@context': 'https://schema.org', '@type': 'BlogPosting', 'headline': v['title'],
            'description': v['description'], 'inLanguage': lang, 'url': url, 'image': f'{ORIGIN}{card}',
            'datePublished': str(v['date']), 'dateModified': str(v.get('updated') or v['date']),
            'author': {'@type': 'Person', 'name': 'Essam Gouda', 'url': f'{ORIGIN}/'}}
    return page(lang, path=path, title=v['title'], description=v['description'], body=article,
                alternate=alternate, og_type='article', image=card, image_alt=v['title'],
                noindex=not post['listed'], scripts=('/share.js',), jsonld=data,
                published=str(v['date']), modified=str(v.get('updated') or v['date']))


def _q(text):
    from urllib.parse import quote
    return quote(str(text), safe='')


def blog_index(lang, posts):
    w = WORDS[lang]
    listed = [p for p in posts if p['listed']]
    feed = esc(w['feed']).replace('[feed]', f'<a href="{blog_path(lang)}feed.xml">[feed]</a>')
    body = '\n'.join(['<main>', f'<h1>{esc(w["blog_title"])}</h1>', f'<p class="intro">{esc(w["blog_intro"])}</p>',
                      post_list(lang, listed) if listed else f'<p>{esc(w["no_posts"])}</p>',
                      f'<p class="feed">{feed}</p>', '</main>'])
    return page(lang, path=blog_path(lang), title=f'{w["blog_title"]} · {w["name"]}', description=w['blog_intro'],
                body=body, alternate=blog_path(OTHER[lang]))


def atom(lang, posts):
    w = WORDS[lang]
    entries = []
    listed = [p for p in posts if p['listed'] and lang in p['versions']]
    newest = max((str(p['versions'][lang].get('updated') or p['versions'][lang]['date']) for p in listed), default='2026-12-13')
    for post in listed:
        v = post['versions'][lang]
        url = f'{ORIGIN}{post_path(lang, post["slug"])}'
        body, _ = markdown.to_html(v['text'])
        body = mark_directions(absolute_assets(body, post['slug']), lang).replace('src="/', f'src="{ORIGIN}/')
        entries.append('\n'.join([
            '  <entry>',
            f'    <title>{html.escape(v["title"], quote=False)}</title>',
            f'    <link rel="alternate" href="{url}"/>',
            f'    <id>{url}</id>',
            f'    <published>{v["date"]}T12:00:00Z</published>',
            f'    <updated>{v.get("updated") or v["date"]}T12:00:00Z</updated>',
            f'    <summary>{html.escape(v["description"], quote=False)}</summary>',
            f'    <content type="html">{html.escape(body, quote=False)}</content>',
            '  </entry>']))
    return '\n'.join([
        '<?xml version="1.0" encoding="utf-8"?>',
        f'<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="{lang}">',
        f'  <title>{html.escape(w["blog_title"])} · {html.escape(w["name"])}</title>',
        f'  <subtitle>{html.escape(w["blog_intro"])}</subtitle>',
        f'  <link rel="alternate" href="{ORIGIN}{blog_path(lang)}"/>',
        f'  <link rel="self" href="{ORIGIN}{blog_path(lang)}feed.xml"/>',
        f'  <id>{ORIGIN}{blog_path(lang)}</id>',
        f'  <updated>{newest}T12:00:00Z</updated>',
        '  <author><name>Essam Gouda</name></author>'] + entries + ['</feed>', ''])


def sitemap(posts):
    rows = []

    def url(paths, modified=None):
        for lang, path in paths.items():
            alts = ''.join(f'<xhtml:link rel="alternate" hreflang="{l}" href="{ORIGIN}{p}"/>' for l, p in paths.items()) if len(paths) > 1 else ''
            last = f'<lastmod>{modified}</lastmod>' if modified else ''
            rows.append(f'  <url><loc>{ORIGIN}{path}</loc>{last}{alts}</url>')

    url({l: home_path(l) for l in WORDS})
    url({l: blog_path(l) for l in WORDS})
    for post in posts:
        if post['listed']:
            newest = max(str(v.get('updated') or v['date']) for v in post['versions'].values())
            url({l: post_path(l, post['slug']) for l in post['versions']}, newest)
    return '\n'.join(['<?xml version="1.0" encoding="utf-8"?>',
                      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
                     + rows + ['</urlset>', ''])


# ---------------------------------------------------------------- share pictures

CARD_W, CARD_H = 1200, 630
CARD_COLOURS = {'bg': (18, 26, 51), 'title': (236, 231, 207), 'soft': (154, 161, 194), 'q': (134, 179, 148),
                'k': (242, 193, 78), 'u': (184, 166, 220), '': (140, 147, 180)}


NIGHT_COLOURS = {'o': (236, 231, 207), 't': (170, 177, 214), 'w': (38, 50, 90), 'g': (52, 68, 110), 'r': (79, 122, 104),
                 'c': (217, 220, 232), 'l': (242, 193, 78), 'y': (242, 193, 78), '': (140, 147, 180)}


def home_card(lang, out):
    """1200x630 picture for links to the home page: the night picture from the top of the page,
    the moon over the meadow and the lit cabin, with the name in the sky."""
    from PIL import Image, ImageDraw, ImageFont
    img = Image.new('RGB', (CARD_W, CARD_H), CARD_COLOURS['bg'])
    d = ImageDraw.Draw(img)
    cell_w, cell_h = 12, 21                      # 100 columns across, the page's own proportions
    mono = ImageFont.truetype(str(SITE / 'fonts/departure-mono.woff2'), 19)
    rows = NIGHT.count('\n') + 1
    x0, y0 = 0, CARD_H - cell_h * rows
    rtl = lang == 'ar'
    if rtl:
        face = ImageFont.truetype(str(SITE / 'fonts/reem-kufi-arabic.woff2'), 96, layout_engine=ImageFont.Layout.RAQM)
        face.set_variation_by_axes([700])
        name, opts, tag = WORDS['ar']['name'], {'direction': 'rtl', 'language': 'ar'}, 'egouda.xyz/ar'
    else:
        face = ImageFont.truetype(str(SITE / 'fonts/doto.woff2'), 96)
        face.set_variation_by_axes([900])
        name, opts, tag = 'Essam Gouda', {}, 'egouda.xyz'
    small = ImageFont.truetype(str(SITE / 'fonts/departure-mono.woff2'), 30)
    left = 300
    name_box = d.textbbox((left, 70), name, font=face, **opts) if not rtl else d.textbbox((CARD_W - 60, 70), name, font=face, anchor='ra', **opts)
    clear = (name_box[0] - 30, 0, name_box[2] + 30, name_box[3] + 24)
    col, row = 0, 0
    for cls, inner, plain in re.findall(r'<i class=(\w+)>(.*?)</i>|([^<]+)', NIGHT, re.S):
        text = html.unescape(inner if cls else plain)
        colour = NIGHT_COLOURS.get(cls[:1] if cls else '', NIGHT_COLOURS[''])
        for ch in text:
            if ch == '\n':
                row, col = row + 1, 0
                continue
            x, y = x0 + col * cell_w, y0 + row * cell_h
            inside = clear[0] <= x <= clear[2] and clear[1] <= y <= clear[3]
            if ch != ' ' and not inside:
                d.text((x, y), ch, font=mono, fill=colour)
            col += 1
    if rtl:
        d.text((CARD_W - 60, 34), tag, font=small, fill=CARD_COLOURS['soft'], anchor='ra')
        d.text((CARD_W - 60, 70), name, font=face, fill=CARD_COLOURS['title'], anchor='ra', **opts)
    else:
        d.text((left, 34), tag, font=small, fill=CARD_COLOURS['soft'])
        d.text((left, 70), name, font=face, fill=CARD_COLOURS['title'])
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, optimize=True)


def card(lang, title, out):
    """1200x630 picture for link previews: the title over the meadow, in the night look."""
    from PIL import Image, ImageDraw, ImageFont
    img = Image.new('RGB', (CARD_W, CARD_H), CARD_COLOURS['bg'])
    d = ImageDraw.Draw(img)
    mono = ImageFont.truetype(str(SITE / 'fonts/departure-mono.woff2'), 22)
    # the meadow strip, coloured like the footer
    cell_w, cell_h = mono.getlength('M'), 26
    rows = re.sub(r'</?i[^>]*>', '\x00', MEADOW_RAW).split('\n')
    spans = re.findall(r'<i class=(\w)>(.*?)</i>|([^<]+)', MEADOW_RAW, re.S)
    x0, y0 = (CARD_W - cell_w * 100) / 2, CARD_H - cell_h * len(rows) - 18
    col, row = 0, 0
    for cls, inner, plain in spans:
        text, colour = (html.unescape(inner), CARD_COLOURS.get(cls, CARD_COLOURS[''])) if cls else (html.unescape(plain), CARD_COLOURS[''])
        for ch in text:
            if ch == '\n':
                row, col = row + 1, 0
                continue
            if ch != ' ':
                d.text((x0 + col * cell_w, y0 + row * cell_h), ch, font=mono, fill=colour)
            col += 1
    rtl = lang == 'ar'
    if rtl:
        face = ImageFont.truetype(str(SITE / 'fonts/reem-kufi-arabic.woff2'), 78, layout_engine=ImageFont.Layout.RAQM)
        face.set_variation_by_axes([700])
        # the embedded Reem Kufi has only Arabic letters and digits: use Arabic punctuation and digits
        clean = title.translate(str.maketrans({':': '،', ',': '،', ';': '؛', '?': '؟', **{str(i): chr(0x660 + i) for i in range(10)}}))
        clean = ''.join(ch for ch in clean if ch == ' ' or '\u0600' <= ch <= '\u06ff')
        opts = {'direction': 'rtl', 'language': 'ar'}
    else:
        face = ImageFont.truetype(str(SITE / 'fonts/doto.woff2'), 84)
        face.set_variation_by_axes([900])
        clean = title.translate(str.maketrans({'’': "'", '‘': "'", '“': '"', '”': '"', '—': '-', '–': '-', '…': '...'}))
        clean = clean.encode('ascii', 'ignore').decode()
        opts = {}
    lines, line = [], ''
    for word in clean.split():
        trial = f'{line} {word}'.strip()
        if face.getlength(trial, **opts) > CARD_W - 160 and line:
            lines.append(line)
            line = word
        else:
            line = trial
    lines.append(line)
    lines = lines[:3]
    step = 98 if rtl else 92
    y = 70
    small = ImageFont.truetype(str(SITE / 'fonts/departure-mono.woff2'), 30)
    tag = 'egouda.xyz/ar' if rtl else 'egouda.xyz'
    if rtl:
        d.text((CARD_W - 80, y), tag, font=small, fill=CARD_COLOURS['soft'], anchor='ra')
    else:
        d.text((80, y), tag, font=small, fill=CARD_COLOURS['soft'])
    y += 70
    for text in lines:
        if rtl:
            d.text((CARD_W - 80, y), text, font=face, fill=CARD_COLOURS['title'], anchor='ra', **opts)
        else:
            d.text((80, y), text, font=face, fill=CARD_COLOURS['title'])
        y += step
    # a moon in the corner opposite the title start
    moon_x = 80 if rtl else CARD_W - 150
    for i, row_text in enumerate([' .-.', '(  (', " '-'"]):
        d.text((moon_x, 64 + i * 26), row_text, font=mono, fill=CARD_COLOURS['title'])
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, optimize=True)


# ---------------------------------------------------------------- write everything

def write(path, text, written):
    path.parent.mkdir(parents=True, exist_ok=True)
    data = text.encode('utf-8') if isinstance(text, str) else text
    if not path.exists() or path.read_bytes() != data:
        path.write_bytes(data)
    written.add(path)


def main():
    global DAY, NIGHT, MEADOW, MEADOW_RAW
    served = base64.b64encode(hashlib.sha256(PREFS.encode()).digest()).decode()
    if served != PREFS_SHA256:
        raise SystemExit(f"PREFS changed: set PREFS_SHA256 = '8gtwRq+3hT0y2sTB9SxOdYUmXJX2NWGKQbmWi4QP0Wc=' here and 'sha256-{served}' in "
                         "the script-src of home-server's services/egouda-site/nginx.conf")
    DAY, NIGHT, MEADOW_RAW = scenes.day(), scenes.night(), scenes.meadow()
    MEADOW = MEADOW_RAW
    site = json.loads((SRC / 'site.json').read_text(encoding='utf-8'))
    posts = read_posts()
    written = set()
    for lang in WORDS:
        write(out_file(home_path(lang)), home(lang, site, posts), written)
        png = out_file(home_path(lang)).parent / 'card.png'
        stamp = hashlib.sha256(f'{lang}|{WORDS[lang]["name"]}|{NIGHT}'.encode()).hexdigest()[:16]
        mark = png.parent / '.card'
        if not png.exists() or not mark.exists() or mark.read_text() != stamp:
            home_card(lang, png)
            mark.write_text(stamp)
        write(out_file(blog_path(lang)), blog_index(lang, posts), written)
        write(SITE / blog_path(lang).strip('/') / 'feed.xml', atom(lang, posts), written)
    for post in posts:
        slug = post['slug']
        for lang in post['versions']:
            target = out_file(post_path(lang, slug))
            write(target, post_page(post, lang), written)
            png = target.parent / 'card.png'
            stamp = hashlib.sha256(f'{lang}|{post["versions"][lang]["title"]}|{MEADOW_RAW}'.encode()).hexdigest()[:16]
            mark = target.parent / '.card'
            if not png.exists() or not mark.exists() or mark.read_text() != stamp:
                card(lang, post['versions'][lang]['title'], png)
                mark.write_text(stamp)
            written.update({png, mark})
        for asset in post['folder'].iterdir():
            if asset.is_file() and asset.suffix.lower() != '.md' and not asset.name.startswith('.'):
                write(SITE / 'blog' / slug / asset.name, asset.read_bytes(), written)
    write(SITE / 'sitemap.xml', sitemap(posts), written)
    # remove pages of posts that were deleted or turned into drafts
    for base in (SITE / 'blog', SITE / 'ar' / 'blog'):
        for old in base.rglob('*') if base.exists() else []:
            if old.is_file() and old not in written:
                old.unlink()
        for folder in sorted(base.rglob('*'), reverse=True) if base.exists() else []:
            if folder.is_dir() and not any(folder.iterdir()):
                folder.rmdir()
    print(f'built {len(written)} files: {len(posts)} posts, {sum(len(p["versions"]) for p in posts)} pages of them')


DAY = NIGHT = MEADOW = MEADOW_RAW = ''

if __name__ == '__main__':
    main()
