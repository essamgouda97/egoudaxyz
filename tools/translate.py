#!/usr/bin/env python3
"""Translate a post into Arabic in Essam's own voice, with the Antigravity CLI (agy).

    python3 tools/translate.py posts/<slug>/en.md [--old-en OLD.md --old-ar OLD_AR.md] > ar.md
    python3 tools/translate.py --site src/site.json      # fill in every missing Arabic line

With --old-en and --old-ar it updates an existing translation: Arabic paragraphs whose English
did not change are kept word for word, and only new or changed parts are translated. Without
them it translates the whole post. agy is the owner's choice for Arabic (it writes the best
Egyptian Arabic of the CLIs we tried). It runs in an empty folder and is given no tools.
Set AGY to another command (for example "ssh home-server agy") when agy is not installed here.
"""
import argparse
import os
import shlex
import subprocess
import sys
import tempfile
from pathlib import Path

VOICE = """You translate Essam Gouda's blog posts into Arabic. Write in his Arabic voice:
- Egyptian Arabic (عامية مصرية) as he writes it, short punchy sentences, the same jokes and rhythm as the English.
- Technical terms stay in English letters, joined with الـ where Arabic needs it (الـagent، الـdata، الـAPI).
- Names of products and people stay as they are. Numbers stay as digits.
Rules for the file:
- Keep the Markdown exactly: headings, lists, tables, block quotes, links (never change a URL), code blocks and ```ascii drawings (never translate inside a code block or a drawing).
- In a ```animation block, translate only the caption after ```animation and the text after `alt:` on the next line; copy every frame and every `~~ next frame ~~` line exactly.
- Keep the front matter between the --- lines with the same keys. Translate title and description, keep date, updated and tags as they are, and add `lang: ar`.
- If the post opens with an Arabic quote followed by its English translation, keep the Arabic quote and drop the English translation.
- Output only the finished Markdown file. No notes, no explanations, no code fence around it."""

UPDATE = """Below are the previous English version, the new English version, and the previous Arabic version.
Write the new Arabic version. Keep every Arabic paragraph, list item, table row and heading whose English did not change, word for word.
Translate only what is new or changed, matching the voice of the previous Arabic version. Remove Arabic parts whose English was removed."""


def ask_agy(prompt, expect='---'):
    command = shlex.split(os.environ.get('AGY', 'agy'))
    with tempfile.TemporaryDirectory() as empty:
        done = subprocess.run(command + ['--print-timeout', '900s', '-p', prompt], cwd=empty,
                              capture_output=True, text=True, timeout=960)
    if done.returncode:
        raise SystemExit(f'agy failed ({done.returncode}): {done.stderr.strip()[-400:]}')
    text = done.stdout.strip()
    if text.startswith('```'):
        text = text.split('\n', 1)[1].rsplit('```', 1)[0].strip()
    if not text.startswith(expect):
        raise SystemExit(f'agy did not return what was asked (it should start with {expect})')
    return text + '\n'


SITE = """Below is the JSON file that holds the words of Essam's home page. Every text is an object with "en"
and sometimes "ar". Return the same JSON, unchanged, with an "ar" added next to every "en" that has none.
Keep every existing "ar" as it is. Product names stay in English letters, except Mizan, which is ميزان.
Keep the square brackets around link labels, like "[try it]". Do not touch "icon", "href", "id" or "_about".
Output only the JSON."""


def fill_site(path):
    """Ask agy for the missing Arabic lines of src/site.json and check nothing else moved."""
    import json
    before = json.loads(path.read_text(encoding='utf-8'))
    text = ask_agy(f'{VOICE.split("Rules for the file:")[0]}\n{SITE}\n\n{json.dumps(before, ensure_ascii=False, indent=1)}', expect='{')
    after = json.loads(text)

    def same(a, b, where='site'):
        if isinstance(a, dict):
            if 'en' in a and isinstance(a['en'], str):
                if b.get('en') != a['en'] or not str(b.get('ar', '')).strip():
                    raise SystemExit(f'{where}: English changed or Arabic missing')
                if 'ar' in a and b['ar'] != a['ar']:
                    raise SystemExit(f'{where}: an existing Arabic line was changed')
                return
            if set(a) != set(b):
                raise SystemExit(f'{where}: keys changed')
            for key in a:
                same(a[key], b[key], f'{where}.{key}')
        elif isinstance(a, list):
            if len(a) != len(b):
                raise SystemExit(f'{where}: list length changed')
            for i, (x, y) in enumerate(zip(a, b)):
                same(x, y, f'{where}[{i}]')
        elif a != b:
            raise SystemExit(f'{where}: value changed')

    same(before, after)
    path.write_text(json.dumps(after, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


def prompt_for(new_en, old_en=None, old_ar=None):
    if old_en and old_ar:
        return (f'{VOICE}\n\n{UPDATE}\n\n<previous-english>\n{old_en}\n</previous-english>\n\n'
                f'<new-english>\n{new_en}\n</new-english>\n\n<previous-arabic>\n{old_ar}\n</previous-arabic>')
    return f'{VOICE}\n\nTranslate this post.\n\n<english>\n{new_en}\n</english>'


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('new_en', type=Path, nargs='?')
    parser.add_argument('--site', type=Path, help='fill in the missing Arabic lines of src/site.json')
    parser.add_argument('--old-en', type=Path)
    parser.add_argument('--old-ar', type=Path)
    args = parser.parse_args()
    if args.site:
        return fill_site(args.site)
    if not args.new_en:
        parser.error('give a post (posts/<slug>/en.md) or --site src/site.json')
    read = lambda p: p.read_text(encoding='utf-8') if p else None
    sys.stdout.write(ask_agy(prompt_for(read(args.new_en), read(args.old_en), read(args.old_ar))))


if __name__ == '__main__':
    main()
