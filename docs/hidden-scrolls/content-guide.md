# Hidden Scrolls — writing questions and answers

All text follows the site's rules in `CLAUDE.md` ("Đức Chúa Giê-su", "Sa-bát",
"Cơ-đốc", "ban phước" for God and "chúc phước" for people, "…").

## Add an entity

One line in `data/hidden-scrolls/entities/<type>.txt`:

```
id | Tên | Name | Book 1:2 | Mô tả ngắn. | Short description. | alt=a; b | amb=c | kw=d e | ev=text | status=draft
```

- `id`: lowercase ASCII and hyphens. Never change or reuse one: players' Kho Tàng
  and published days refer to it.
- `Tên`: as the 1934 translation spells it. Put familiar spellings in `alt=`.
- Reference: English book name, `chapter:verse`. The verse must contain `Tên`, an
  `alt`, or one of the `ev=` words. Use `ev=` when a verse you cite refers to the
  subject some other way; it adds to the names, it does not replace them.
- The English verse (World English Bible British Edition) must show it too: the
  English name, an `alt`, or one of the `een=` words. Where that translation
  words the verse differently and no other verse serves both languages, add
  `endiff=Book 1:2`.
- The build tells you when a reference is in a chapter the English Bible numbers
  differently: add `vi reference = English reference` to `en-verses.txt`.
- `amb=`: a name this entity shares with another ("Gia-cơ"). Typing it alone asks
  the player to be more specific when both are answers.
- `kw=`: for events and parables, words that identify it however it is phrased
  (all of them must be typed).
- `status=draft`: left out of the game. `approved`: a person has reviewed it.

## Add a question

In `data/hidden-scrolls/questions/<category>.txt`:

```
[stable-id] diff=2 ver=1
vi: Hãy kể tên một …
en: Name a …
1: most-obvious, another
2: …
6: the-hidden-treasure@Judges 4:4
```

- Lines `1:`–`6:` are rarity tiers. At least six answers, with a tier 1 and a tier 6.
- `@Book 1:2` gives this question its own verse. **The verse should show why the
  answer fits this question**, not merely mention the name. The validator cannot
  check that: read it.
- Ask for things Scripture states plainly. Avoid contested doctrine and open-ended
  categories ("a good person"). Think of every answer a reader might give and
  list them all; a missing one is marked wrong.
- Rank by how readily it comes to mind, not by how often it is mentioned.
- Raise `ver` when the accepted answers change.

## Build and check

```bash
node scripts/hidden-scrolls/build.mjs --warnings
```

```bash
node --test tests/hidden-scrolls/*.test.mjs
```

```bash
node tests/hidden-scrolls/e2e.mjs
```

The build writes `static/games/hidden-scrolls/data/`; commit it with your change.
Days already in the schedule do not change by themselves. To apply a correction
to coming days, run `build.mjs --refresh YYYY-MM-DD` with a date after your
change will be live (at least four days ahead). To also pick the questions again
(after adding many), use `--reshuffle YYYY-MM-DD`. To withdraw a question, add
`status=retired` to its first line. The last command needs `hugo` (or
`HUGO_BIN`) and Playwright.

## Handling "my answer is also correct"

The email names the question id and the words typed. Check the answer against
Scripture, add the entity or an `alt=` spelling, and build.
