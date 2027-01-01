# Trường Sa-bát — `content/truong-sabat/`

Bài Học Trường Sa-bát (Sabbath School lessons), organized by year and quarter.

## Layout

- Path: `content/truong-sabat/<year>/<quarter>/<lesson>/`
  - `<year>` — e.g. `2026`
  - `<quarter>` — `q1` … `q4`
  - `<lesson>` — e.g. `bai-1`

## Front page (`/truong-sabat/`)

The board shows this week's lesson by the reader's date (`ss.js`). Below it every quarter is an exercise-book cover linking to its page, one row per year. Covers take their colour from the quarter number (`--color-q1 … q4`).

## Quarter page (`/truong-sabat/2027/q1/`)

Everything comes from the lessons' front matter, so a new quarter needs no extra files:

- **Board** — quarter and theme (split from `title` at "–"), dates, and a bunch of grapes with one grape per week. Weeks gone by are filled, this week is gold, and the button opens today's reading.
- **Các bài học** — one notebook sheet per month (the month in which the lesson week starts), with `memoryVerseRef` under each title.
- **Thẻ câu gốc** — one card per lesson: `memoryVerseRef` outside, `memoryVerse` inside.
- The quarters before and after, as covers.

The year page (`/truong-sabat/2026/`) puts each cover beside its lessons.

## Authoring

Sabbath School content has its own format, source-attribution rules, and fetch pipeline. **Do not author these files freehand.** Use the dedicated skills:

- `sabat-school` — structure, front matter, file organization
- `fetch-sabat-school-lesson` — fetching and populating from Adventech sources

Defer to those skills for any creation, editing, or restructuring of files under `content/truong-sabat/`.
