# Hidden Scrolls — architecture

Kho Báu Kinh Thánh, the daily game at `/games/`. Static files on GitHub Pages:
no backend, accounts, tracking or model calls, and no build step beyond what the
site already had (Hugo). The generated data is committed.

## Where things are

| Path | What |
| --- | --- |
| `data/hidden-scrolls/entities/*.txt` | names, spellings, reference, description |
| `data/hidden-scrolls/questions/*.txt` | prompts, accepted answers, rarity tiers |
| `scripts/hidden-scrolls/build.mjs` | validates the above, writes the browser's data |
| `scripts/hidden-scrolls/content.mjs` | parser and validator |
| `scripts/hidden-scrolls/schedule.mjs` | picks each day's seven questions |
| `scripts/hidden-scrolls/art.py`, `og.mjs` | draw the landscape and the link preview |
| `scripts/hidden-scrolls/intro/` | the welcome film: Blood source for [Bloodshot](https://github.com/anomalyco/bloodshot); `render.sh <bloodshot checkout>` renders it again |
| `assets/games/intro/` | the rendered film and its still, published under fingerprinted names |
| `static/games/hidden-scrolls/data/` | generated: `index.json`, `schedule/`, `q/`, `entities.json`, `vocabulary.json` |
| `static/games/js/hidden-scrolls/` | ES modules; `app.js` draws, the rest is DOM-free and tested. Built pages load a fingerprinted bundle of them (`layouts/partials/ui/game-js.html`); `hugo server` loads the files themselves |
| `assets/css/hidden-scrolls.css` | game styles, loaded on `/games/` only |
| `layouts/games/list.html` | the page |
| `tests/hidden-scrolls/` | `node --test` unit tests and a Playwright run |
| `tests/games/smoke.mjs` | opens every game on a phone-sized screen; CI runs it and the above before a deploy |

## Decisions (milestone 0)

- **The game is the top of `/games/`**, with the older games listed below it, so
  the URL asked for serves it without breaking the other pages.
- **No framework.** The site is Hugo with plain CSS and JavaScript, and the game
  follows it. `app.js` re-renders a screen from the stored state.
- **Scripture sources:** `data/bible/vi1934.json`, already in the repository (the
  1934 Vietnamese translation), and for English mode the World English Bible
  British Edition, public domain, from ebible.org (`data/hidden-scrolls/webbe.txt.gz`,
  made by `import-webbe.py`; Hugo does not read it). The build copies only the
  verses the game shows; the browser never loads a whole Bible.
- **The two number some verses differently.** `en-verses.txt` says which English
  verse answers each reference in such a chapter, and the build fails if one is
  missing. It also fails if the English verse does not show the answer (`een=`
  gives the words), unless the entry says the translations differ (`endiff=`),
  in which case English mode says so under the verse.
- **Artwork** is original, drawn in code (`art.py`, `art.js`, `intro/lamb.blood`).
  Fonts are the site's (Alegreya and Be Vietnam Pro, SIL OFL, from Google Fonts).
- **The welcome film** (a scroll rolls open by lamp light, a lamb peeks over it)
  sits in the welcome card's picture slot, so it pushes nothing down and is gone
  once a round starts. It plays muted, once a UTC day (`localStorage` key
  `hs-intro`), and rests on its last frame; `intro.js` does not fetch it for
  reduced motion, data saving or a second visit. No figure of God, no words and
  no sound in it.
- **Its own colour tokens** (`--hs-*`), as the art direction calls for parchment,
  forest, gold and teal. Type, sizes, targets and page frame are the site's.

## How a day works

A challenge is a UTC date; number 1 is `START` in `challenge.js`. The schedule is
generated ahead (seeded by date, so reproducible): seven categories per day, a
2-middling-hard difficulty shape, no question again within a week, and low answer
overlap inside a day.

Each scheduled day stores the question ids **and** each answer's tier, and a
day already in the schedule never changes on its own. To bring coming days up to
the current bank, `build.mjs --refresh YYYY-MM-DD` (answers and tiers) or
`--reshuffle YYYY-MM-DD` (questions too); neither reaches today or the next
three days. A question is withdrawn with `status=retired`: past days keep it,
new days never pick it. Removing one outright that the schedule needs is an
error.

Past the last scheduled day the schedule repeats; extend it with
`build.mjs --until YYYY-MM-DD` before then.

`/games/?preview=YYYY-MM-DD` plays any date and records into a separate key.

## Matching

`text.js` normalises (Unicode, case, punctuation, hyphens and spaces, old and new
tone placement, leading Roman numerals). `match.js` then tries, in order: exact
and without diacritics, with and without a leading title ("vua", "núi", "the");
keywords (for events and parables, diacritics respected when typed, "không biết"
refused); one typo, or two in long words. Text typed with accents only bends when
it is long, because short Vietnamese names are one letter apart. A correctly
spelled name from anywhere in the Bible is never corrected into an answer. A
name two answers share ("Phi-líp") counts as the more familiar one, and the
screen says so. Input that could be two different words ("bo": Bò or Bọ) is
"ambiguous": the player is asked to be more specific and keeps the attempt.

## State

One `localStorage` record (`hs-v1`): language, runs by date, the Treasury and
feedback notes. The deadline is stored when a question opens, so a reload or a
second tab cannot reset it, and every change re-reads the record first. If
storage fails the game runs in memory and says so. A run left open over midnight
UTC (07:00 in Việt Nam) can be finished for an hour.

## Rarity

Phase 1 is editorial: six tiers, ranked by how readily a churchgoer would think
of the answer — not by how often Scripture mentions it. No player percentages are
shown, because there are none.

Phase 2 is prepared but not wired: `empiricalTiers()` in `rarity.js` re-ranks a
question from answer counts with Bayesian smoothing toward the editorial tiers,
and keeps them below 200 answers. To use it, collect anonymous counts per
question **and language**, run it in `build.mjs` when generating future days, and
let the frozen schedule keep published scoring stable. That needs somewhere to
send counts, which is a decision about privacy as much as code.

## Feedback ("Đáp án của tôi cũng đúng")

Kept on the device and offered as a prefilled email to the site's address. There
is no server to receive it.

## Known limitations

- Questions, answers, descriptions and tiers were **written and checked with AI
  assistance, not by a human editor**: an automated check that each verse exists
  and names the answer, then a second AI pass over every question for wrong
  answers, weak proof verses and missing ones. That is not editorial approval.
  Entities carry `status=checked`, never `approved`.
- Open questions ("name a place", "a woman of the Old Testament") cannot list
  every correct answer. A player with a right but unlisted answer scores nothing
  and can report it.
- A few names are shared by two answers (Si-môn, Phi-líp, Thầy đội). The bare
  name scores the more familiar one.
- The on-screen phone keyboard was only simulated; try it on a real iPhone and
  Android phone.
- Answers are in public JSON files; a determined player can read ahead. Scores
  are local and not comparable proof of anything.
- The clock is the device's.
- Vietnamese verses are from the 1934 translation, so some names are spelled in
  its old way; familiar spellings are accepted as alternatives.
- In a few places the two translations name different things (a bird, a gem,
  "mulberry" or "sycamore"). Vietnamese wins; English mode shows a note.
- "Read the chapter" opens the site's Vietnamese page, also in English mode.
- Matching is not a Vietnamese language model: unusual phrasings of events and
  parables may be refused.
- Scores and streaks live in one browser and are not synced.

## Later

Human editorial pass and `status=approved`; anonymous statistics for rarity;
English chapter pages to link to; more questions and a longer schedule;
installable offline play; export and import of one's record.
