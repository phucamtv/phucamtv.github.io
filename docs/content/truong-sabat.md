# Trường Sa-bát — `content/truong-sabat/`

Bài Học Trường Sa-bát (Sabbath School lessons), organized by year and quarter.

## Layout

- Path: `content/truong-sabat/<year>/<quarter>/<lesson>/`
  - `<year>` — e.g. `2026`
  - `<quarter>` — `q1` … `q4`
  - `<lesson>` — e.g. `bai-1`

## Front page (`/truong-sabat/`)

The wine banner shows this week's lesson by the reader's date (`ss.js`). Below it every quarter links to its own page, grouped by year, newest first.

## Quarter page (`/truong-sabat/2027/q1/`)

Everything comes from front matter, so a new quarter needs no extra files:

- **Banner** — quarter, number of lessons and theme (split from `title` at "–"). The button opens this week's lesson, or lesson 1 outside the quarter.
- **Lịch học** — the lessons by month, with a filter. A week belongs to the month in which it ends, so a first lesson of 26 December – 1 January is under "Tháng 1".

The year page (`/truong-sabat/2026/`) lists the lessons of each of its quarters.

## Authoring

Sabbath School content has its own format, source-attribution rules, and fetch pipeline. **Do not author these files freehand.** Use the dedicated skills:

- `sabat-school` — structure, front matter, file organization
- `fetch-sabat-school-lesson` — fetching and populating from Adventech sources

Defer to those skills for any creation, editing, or restructuring of files under `content/truong-sabat/`.
