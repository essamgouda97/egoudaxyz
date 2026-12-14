"""A small Markdown reader for the blog: the parts a post needs, nothing else.

Supported:
  front matter     --- / key: value / ---   (quotes optional; [a, b] lists)
  headings         # to ####                (# is the post title; use ## and below in a post)
  paragraphs       lines separated by a blank line
  lists            "- " / "* " and "1. " items; indented lines continue the item
  quotes           "> " lines (may contain any of the above)
  code             ``` fences; ```ascii Caption  draws ASCII art with Caption as its alt text
  animations       ```animation Caption  plays ASCII frames like a flipbook (see animation())
  tables           | a | b | rows with a |---| line under the header
  rules            --- on its own line
  images           ![alt](src) on its own line becomes a figure, with alt as the caption
  inline           `code`, **bold**, *italic* / _italic_, [text](url), <https://...>
  raw HTML         a block starting with "<" is kept as written

Text is escaped before inline marks are applied, so a post can't inject markup by accident.
"""
import html
import re

_FENCE = re.compile(r'^```\s*(\S*)\s*(.*)$')
_HEADING = re.compile(r'^(#{1,4})\s+(.*?)\s*#*\s*$')
_UL = re.compile(r'^\s*[-*]\s+(.*)$')
_OL = re.compile(r'^\s*\d+[.)]\s+(.*)$')
_IMAGE_LINE = re.compile(r'^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$')
_TABLE_RULE = re.compile(r'^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$')


def front_matter(text):
    """Split '---' front matter from the body. Returns (meta dict, body text)."""
    meta = {}
    if text.startswith('---'):
        end = text.find('\n---', 3)
        if end != -1:
            for line in text[3:end].strip().splitlines():
                if ':' not in line:
                    continue
                key, value = line.split(':', 1)
                value = value.strip()
                if value.startswith('[') and value.endswith(']'):
                    value = [v.strip().strip('\'"') for v in value[1:-1].split(',') if v.strip()]
                elif len(value) >= 2 and value[0] == value[-1] and value[0] in '\'"':
                    value = value[1:-1]
                elif value.lower() in ('true', 'false'):
                    value = value.lower() == 'true'
                meta[key.strip()] = value
            text = text[end + 4:].lstrip('\n')
    return meta, text


def inline(text):
    """Escape text, then apply inline marks."""
    codes = []

    def keep_code(m):
        codes.append(f'<code>{html.escape(m.group(1), quote=False)}</code>')
        return f'\x00{len(codes) - 1}\x00'

    text = re.sub(r'`([^`]+)`', keep_code, text)
    text = html.escape(text, quote=False)
    text = re.sub(r'!\[([^\]]*)\]\(([^)\s]+)\)',
                  lambda m: f'<img src="{_attr(m.group(2))}" alt="{_attr(m.group(1))}" loading="lazy">', text)
    text = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', lambda m: f'<a href="{_attr(m.group(2))}">{m.group(1)}</a>', text)
    text = re.sub(r'&lt;(https?://[^\s&]+)&gt;', lambda m: f'<a href="{m.group(1)}">{m.group(1)}</a>', text)
    text = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)
    text = re.sub(r'(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])', r'<em>\1</em>', text)
    text = re.sub(r'(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?![\w_])', r'<em>\1</em>', text)
    return re.sub(r'\x00(\d+)\x00', lambda m: codes[int(m.group(1))], text)


def _attr(value):
    return html.unescape(value).replace('&', '&amp;').replace('"', '&quot;').replace('<', '&lt;')


def slug(text, taken):
    """An id for a heading: ASCII words joined by '-', or s1, s2... for text with none."""
    base = re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-') or f's{len(taken) + 1}'
    name, n = base, 2
    while name in taken:
        name, n = f'{base}-{n}', n + 1
    taken.add(name)
    return name


def to_html(text, starts=None):
    """Render a Markdown body. Returns (html, list of (level, id, heading text)).

    Pass a list as starts to have it filled with the line number (from 0) where each top-level
    block begins, one per top-level element of the html. The editor at write.egouda.xyz uses it
    to scroll its preview along with the text; the site's pages never carry it."""
    lines = text.replace('\r\n', '\n').split('\n')
    outline, ids = [], set()
    return _blocks(lines, outline, ids, starts), outline


def _blocks(lines, outline, ids, starts=None):
    out, i = [], 0
    while i < len(lines):
        line = lines[i]
        if not line.strip():
            i += 1
            continue
        if starts is not None:
            starts.append(i)
        fence = _FENCE.match(line)
        if fence:
            lang, caption = fence.group(1), fence.group(2)
            body, i = [], i + 1
            while i < len(lines) and not lines[i].startswith('```'):
                body.append(lines[i])
                i += 1
            i += 1
            code = html.escape('\n'.join(body), quote=False)
            if lang == 'animation':
                out.append(animation(body, caption))
            elif lang == 'ascii':
                label = f' role="img" aria-label="{_attr(caption)}"' if caption else ' aria-hidden="true"'
                out.append(f'<figure class="ascii"><pre dir="ltr"{label}>{code}</pre>'
                           + (f'<figcaption>{inline(caption)}</figcaption>' if caption else '') + '</figure>')
            else:
                cls = f' class="language-{_attr(lang)}"' if lang else ''
                out.append(f'<pre dir="ltr"><code{cls}>{code}</code></pre>')
            continue
        heading = _HEADING.match(line)
        if heading:
            level, words = len(heading.group(1)), heading.group(2)
            hid = slug(words, ids)
            outline.append((level, hid, words))
            out.append(f'<h{level} id="{hid}">{inline(words)}</h{level}>')
            i += 1
            continue
        if re.match(r'^\s*(---|\*\*\*|___)\s*$', line):
            out.append('<hr>')
            i += 1
            continue
        if line.startswith('>'):
            quoted = []
            while i < len(lines) and lines[i].startswith('>'):
                quoted.append(re.sub(r'^> ?', '', lines[i]))
                i += 1
            out.append(f'<blockquote>{_blocks(quoted, outline, ids)}</blockquote>')
            continue
        if _UL.match(line) or _OL.match(line):
            ordered = bool(_OL.match(line)) and not _UL.match(line)
            pattern = _OL if ordered else _UL
            items = []
            while i < len(lines):
                m = pattern.match(lines[i])
                if m:
                    items.append([m.group(1)])
                elif lines[i].startswith(('  ', '\t')) and lines[i].strip() and items:
                    items[-1].append(lines[i].strip())
                else:
                    break
                i += 1
            tag = 'ol' if ordered else 'ul'
            out.append(f'<{tag}>' + ''.join(f'<li>{inline(" ".join(item))}</li>' for item in items) + f'</{tag}>')
            continue
        if '|' in line and i + 1 < len(lines) and _TABLE_RULE.match(lines[i + 1]):
            cells = lambda row: [c.strip() for c in row.strip().strip('|').split('|')]
            head = cells(line)
            i += 2
            rows = []
            while i < len(lines) and '|' in lines[i] and lines[i].strip():
                rows.append(cells(lines[i]))
                i += 1
            table = '<thead><tr>' + ''.join(f'<th>{inline(c)}</th>' for c in head) + '</tr></thead><tbody>'
            table += ''.join('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in row) + '</tr>' for row in rows)
            out.append(f'<div class="table"><table>{table}</tbody></table></div>')
            continue
        image = _IMAGE_LINE.match(line)
        if image:
            alt, src = image.group(1), image.group(2)
            out.append(f'<figure><img src="{_attr(src)}" alt="{_attr(alt)}" loading="lazy">'
                       + (f'<figcaption>{inline(alt)}</figcaption>' if alt else '') + '</figure>')
            i += 1
            continue
        if line.lstrip().startswith('<'):
            raw = []
            while i < len(lines) and lines[i].strip():
                raw.append(lines[i])
                i += 1
            out.append('\n'.join(raw))
            continue
        para = []
        while i < len(lines) and lines[i].strip() and not _starts_block(lines, i):
            para.append(lines[i].strip())
            i += 1
        out.append(f'<p>{inline(" ".join(para))}</p>')
    return '\n'.join(out)


FRAME_BREAK = '~~ next frame ~~'


def animation(lines, caption):
    """An ASCII flipbook, as the /visual command at write.egouda.xyz writes it:

        ```animation The caption under the picture
        alt: What the animation shows, for screen readers   (optional; else the caption)
        frame 1
        ~~ next frame ~~
        frame 2
        ```

    [[text]] in a frame is coloured (the brackets are not drawn, so leave room for them when
    lining things up); repeat a frame to hold it. Every frame is shown at the height of the
    tallest. The page flips through them with CSS only: a strip of all frames moved up one frame
    at a time. It loops with a [pause] box, and with reduced motion it shows the last frame,
    still. The text is escaped like code, so nothing in a drawing can become markup."""
    alt = ''
    if lines and lines[0].lower().startswith('alt:'):
        alt, lines = lines[0][4:].strip(), lines[1:]
    frames, current = [], []
    for line in lines + [FRAME_BREAK]:
        if line.strip() == FRAME_BREAK:
            while current and not current[-1].strip():
                current.pop()
            while current and not current[0].strip():
                current.pop(0)
            if current:
                frames.append(current)
            current = []
        else:
            current.append(line.rstrip())
    frames = frames or [['']]
    rows = max(len(f) for f in frames)
    cols = max(len(re.sub(r'\[\[(.*?)\]\]', r'\1', l)) for f in frames for l in f) or 1
    draw = lambda l: re.sub(r'\[\[(.*?)\]\]', r'<b>\1</b>', html.escape(l, quote=False))
    strip = '\n'.join(draw(l) for f in frames for l in f + [''] * (rows - len(f)))
    label = _attr(alt or caption or 'Animated drawing')
    pause = ('<label class="pause"><input type="checkbox"><span>pause</span></label>' if len(frames) > 1 else '')
    words = f'<span>{inline(caption)}</span>' if caption else ''
    return (f'<figure class="anim" style="--n:{len(frames)};--rows:{rows};--cols:{cols}">'
            f'<div class="film" role="img" aria-label="{label}"><pre dir="ltr" aria-hidden="true">{strip}</pre></div>'
            + (f'<figcaption>{words}{pause}</figcaption>' if words or pause else '') + '</figure>')


def _starts_block(lines, i):
    line = lines[i]
    return bool(_FENCE.match(line) or _HEADING.match(line) or line.startswith('>') or _UL.match(line)
                or _OL.match(line) or re.match(r'^\s*(---|\*\*\*|___)\s*$', line)
                or ('|' in line and i + 1 < len(lines) and _TABLE_RULE.match(lines[i + 1])))
