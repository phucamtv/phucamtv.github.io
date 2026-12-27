#!/usr/bin/env python3
"""Keeps the 66 books of the World English Bible British Edition (public domain)
for the game's English verses.

  Download https://ebible.org/Scriptures/eng-webbe_vpl.zip, unzip it, then:
  python3 scripts/hidden-scrolls/import-webbe.py path/to/eng-webbe_vpl.txt
"""
import gzip
import pathlib
import sys

CODES = ('GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SOL ISA JER LAM EZE DAN '
         'HOS JOE AMO OBA JON MIC NAH HAB ZEP HAG ZEC MAL MAT MAR LUK JOH ACT ROM 1CO 2CO GAL EPH PHI COL 1TH 2TH 1TI '
         '2TI TIT PHM HEB JAM 1PE 2PE 1JO 2JO 3JO JUD REV').split()

NAMES = [
    'Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy', 'Joshua', 'Judges', 'Ruth', '1 Samuel', '2 Samuel',
    '1 Kings', '2 Kings', '1 Chronicles', '2 Chronicles', 'Ezra', 'Nehemiah', 'Esther', 'Job', 'Psalms', 'Proverbs',
    'Ecclesiastes', 'Song of Solomon', 'Isaiah', 'Jeremiah', 'Lamentations', 'Ezekiel', 'Daniel', 'Hosea', 'Joel',
    'Amos', 'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk', 'Zephaniah', 'Haggai', 'Zechariah', 'Malachi', 'Matthew',
    'Mark', 'Luke', 'John', 'Acts', 'Romans', '1 Corinthians', '2 Corinthians', 'Galatians', 'Ephesians', 'Philippians',
    'Colossians', '1 Thessalonians', '2 Thessalonians', '1 Timothy', '2 Timothy', 'Titus', 'Philemon', 'Hebrews',
    'James', '1 Peter', '2 Peter', '1 John', '2 John', '3 John', 'Jude', 'Revelation',
]

books = dict(zip(CODES, NAMES))
assert len(CODES) == len(NAMES) == 66

out = []
for line in open(sys.argv[1], encoding='utf-8-sig'):
    code, ref, text = line.rstrip('\r\n').split(' ', 2)
    if code in books:
        out.append(f'{books[code]} {ref}\t{" ".join(text.replace(chr(182), " ").split())}\n')

target = pathlib.Path(__file__).resolve().parents[2] / 'data' / 'hidden-scrolls' / 'webbe.txt.gz'
target.write_bytes(gzip.compress(''.join(out).encode(), 9, mtime=0))
print(f'{len(out)} verses, {target.stat().st_size} bytes')
