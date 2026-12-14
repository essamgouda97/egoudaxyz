#!/usr/bin/env python3
"""Draw an animated ASCII picture for a post with the Antigravity CLI (agy): the /visual command.

    python3 tools/visual.py request.json > block.md

request.json holds what the owner asked for and where the picture goes:
    {"ask": "what it should show", "lang": "en" or "ar",
     "post_en": "...", "post_ar": "...",            the whole post, both languages if present
     "before": "...", "after": "...",              the paragraphs around the cursor
     "previous": "...", "notes": "..."}            optional: an earlier drawing and what to change

It prints one ```animation block (see animation() in tools/markdown.py), already checked:
plain ASCII only, at most MAX_FRAMES frames of MAX_ROWS lines and MAX_COLS columns. If agy's
answer breaks a rule it is asked once more, with the reason. The drawing is plain text that the
site escapes, so nothing in it can run on egouda.xyz. agy runs in an empty folder, without tools.
Set AGY to another command (for example "ssh home-server agy") when agy is not installed here.
"""
import json
import os
import re
import shlex
import subprocess
import sys
import tempfile

MAX_FRAMES, MAX_ROWS, MAX_COLS = 16, 18, 64
BREAK = '~~ next frame ~~'

RULES = f"""You draw small animated ASCII explainers for Essam Gouda's blog (egouda.xyz). The site looks like an
old terminal crossed with a field notebook: plain ASCII art in a monospace font, calm, a little playful.

The animation is a flipbook of ASCII frames. Rules:
- 2 to {MAX_FRAMES} frames. Every frame has the same number of lines (at most {MAX_ROWS}); no line is longer than {MAX_COLS} characters.
- Plain ASCII only: letters, digits, spaces and these marks: + - | / \\ _ = < > ^ v . , : ; ' " ` ~ * # @ ( ) [ ] {{ }} ! ? % & $.
  No box-drawing characters, no emoji, no tabs. The background is spaces.
- Keep the layout still between frames; only the moving parts change, so it reads as one picture coming alive.
- Labels inside the drawing are short English words or numbers: the same picture is used on the Arabic page.
- Wrap the one or two parts that matter most in a frame in [[double brackets]] to colour them. The brackets are
  not drawn, so leave room for them: lines must line up once the brackets are removed.
- To hold a frame longer, repeat it. The last frame must make sense on its own (it is shown still to people who
  turn motion off), so end on the finished picture.
- Never invent facts or numbers. Use only numbers the post gives; otherwise write x, n or a label instead.
- Do not use any tools, files or commands: write the answer directly as text.

Answer with exactly this and nothing else:
CAPTION: one short sentence shown under the picture, in Essam's plain voice{{caption_language}}
ALT: one or two sentences describing what the animation shows, for screen readers{{alt_language}}
FRAME
(frame 1)
FRAME
(frame 2)
..."""


def prompt(request, problem=None):
    arabic = request.get('lang') == 'ar'
    in_arabic = ', in Egyptian Arabic as Essam writes it (English tech terms stay in English letters)'
    text = RULES.replace('{caption_language}', in_arabic if arabic else '').replace('{alt_language}', ' (in Arabic)' if arabic else '')
    parts = [text, f"\nWhat Essam wants the picture to show:\n{request['ask'].strip()}"]
    parts.append(f"\nWhere it goes: right after\n<<<\n{request.get('before', '').strip() or '(the start of the post)'}\n>>>"
                 f"\nand right before\n<<<\n{request.get('after', '').strip() or '(the end of the post)'}\n>>>")
    if request.get('previous'):
        parts.append(f"\nYour earlier drawing:\n<<<\n{request['previous'].strip()}\n>>>\n"
                     f"Redraw it with these changes: {request.get('notes', '').strip() or 'make it clearer'}")
    if problem:
        parts.append(f'\nYour last answer could not be used: {problem}. Fix that and answer again in the same format.')
    parts.append(f"\nThe whole post, for context (English):\n<<<\n{request.get('post_en', '').strip()}\n>>>")
    if request.get('post_ar', '').strip():
        parts.append(f"\nThe same post in Arabic:\n<<<\n{request['post_ar'].strip()}\n>>>")
    return '\n'.join(parts)


def ask_agy(text):
    command = shlex.split(os.environ.get('AGY', 'agy'))
    with tempfile.TemporaryDirectory() as empty:
        done = subprocess.run(command + ['--print-timeout', '900s', '-p', text], cwd=empty,
                              capture_output=True, text=True, timeout=960)
    if done.returncode:
        raise SystemExit(f'agy failed ({done.returncode}): {done.stderr.strip()[-400:]}')
    return done.stdout


def parse(answer):
    """agy's answer as (caption, alt, frames). Raises ValueError with a reason it can act on."""
    lines = answer.strip().strip('`').strip().split('\n')
    caption = alt = None
    frames, current = [], None
    for line in lines:
        if current is None and line.startswith('CAPTION:'):
            caption = line[8:].strip()
        elif current is None and line.startswith('ALT:'):
            alt = line[4:].strip()
        elif line.strip() == 'FRAME':
            current = []
            frames.append(current)
        elif current is not None:
            current.append(line.rstrip())
    if not caption or not alt:
        raise ValueError('it needs a CAPTION: line and an ALT: line before the frames')
    for frame in frames:
        while frame and not frame[-1].strip():
            frame.pop()
    frames = [f for f in frames if f]
    if not 2 <= len(frames) <= MAX_FRAMES:
        raise ValueError(f'it has {len(frames)} frames; use 2 to {MAX_FRAMES}')
    for n, frame in enumerate(frames, 1):
        if len(frame) > MAX_ROWS:
            raise ValueError(f'frame {n} has {len(frame)} lines; use at most {MAX_ROWS}')
        for line in frame:
            drawn = re.sub(r'\[\[(.*?)\]\]', r'\1', line)
            if len(drawn) > MAX_COLS:
                raise ValueError(f'a line in frame {n} is {len(drawn)} characters long; use at most {MAX_COLS}')
            odd = sorted({c for c in drawn if not ' ' <= c <= '~'})
            if odd:
                raise ValueError(f'frame {n} uses characters that are not plain ASCII: {"".join(odd)[:20]}')
            if '```' in line or line.strip() == BREAK:
                raise ValueError(f'frame {n} contains ``` or "{BREAK}", which would break the post')
    for text in (caption, alt):
        if '\n' in text or '```' in text or len(text) > 400:
            raise ValueError('the caption and alt text must be one short line each')
    return caption, alt, frames


def block(caption, alt, frames):
    body = f'\n{BREAK}\n'.join('\n'.join(frame) for frame in frames)
    return f'```animation {caption}\nalt: {alt}\n{body}\n```\n'


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    with open(sys.argv[1], encoding='utf-8') as handle:
        request = json.load(handle)
    if not str(request.get('ask', '')).strip():
        raise SystemExit('Say what the picture should show')
    problem = None
    for _ in range(2):
        try:
            sys.stdout.write(block(*parse(ask_agy(prompt(request, problem)))))
            return
        except ValueError as error:
            problem = str(error)
    raise SystemExit(f'agy could not draw it within the rules: {problem}')


if __name__ == '__main__':
    main()
