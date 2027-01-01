# Design Principles — "Giàn Nho"

The whole site shares one design. Read this before building or restyling any page.

A vineyard trellis: warm paper, wine red, one touch of gold, and the vine as the
way lists and trails hang together. Readers are often older and on a phone, so
legibility and plain behaviour come before effect.

## Tokens

All tokens are CSS custom properties at the top of `assets/css/site.css`.

- **Colour:** use `--color-*` only; never hard-code a colour. Accent is wine red
  (`--color-accent`), eyebrows and verse numbers use `--color-highlight`.
  `--color-gold` is decoration only, never small text.
- **Type:** Alegreya (`--font-display`) for titles, scripture and long reading,
  with lining numerals; Be Vietnam Pro (`--font-ui`) for everything else.
- **Sizes:** `--f-xs … --f-3xl` for interface text (scaled by `--ui`); reading
  text is multiplied by `--scale`. The reader picks one of four sizes
  (`html[data-size=0..3]`), so never set text in bare pixels.
- **Theme:** light, dark, or follow the device (`html[data-theme]`). A colour
  added for one theme needs its value for the other.
- Space, radius, shadow and motion have tokens too (`--space-*`, `--radius-*`, …).
  Touch targets are `--hit` (48px); borders that mark a control use `--edge`.

## Page frame

Every page extends `layouts/_default/baseof.html`, which gives the header, the
footer menu, the settings and picker dialogs, and two widths of navigation:

| Width | Navigation |
| --- | --- |
| below 900px | bottom tabs (Khám Phá, Kinh Thánh, Trường Sa-bát, Trò Chơi, Mục lục); header shows the mark, a back link and the page's picker |
| 900px and up | top nav with the same five; a trail under the header |

To add a section: give it a kind in `partials/ui/kind.html`, a trail in
`partials/ui/trail.html`, and list it in `partials/ui/sections.html` (menu,
footer, home and 404 all read that list). A long parent title can carry a `short`
label for the phone back link.

## Layouts

- **List or landing page:** `.narrow.mid` with a `.phead` (optional `.eyebrow`,
  `h1`, one line), then rows. Card grids (`.cards`) are for things with a picture.
- **Long read:** `article.doc` = `header`, `aside` (contents), `.docbody`
  (`.prose`, then `.pager`). On a phone the contents are closed; from 900px they
  sit beside the text. The contents partial (`ui/toc.html`) is also the list the
  header picker opens, so it is sent once.

## Parts to reuse

`ui/row.html` (the one list row; `.rows`, `.cols`, `.vine`), `ui/finder.html`
(search), `ui/video.html` (a video that loads only when asked for), `ui/toc.html`,
`.btn` (`.fill`, `.quiet`), `.chips`/`.chip`, `.seg`, `.panel`, `.resume`,
`.memory`, `.quote`, `h3.stalk`, `.nums`.

Trường Sa-bát alone dresses as a classroom in the vineyard: `.board` (on
`.panel.deep`), `.sheet` (ruled lesson list, `ss/lessons.html`), `.flash` (memory
verse card) and `.vo` (quarter cover, `ss/cover.html`). Board and cover colours
are tokens: `--color-board*`, `--color-q1 … q4`.

## Behaviour

- **Server-render everything.** Links are real links and pages read without
  JavaScript; `.js-only` hides what cannot work without it.
- Plain CSS and vanilla JavaScript, no frameworks. Attach behaviour with
  `data-act="name"` and `PA.act.name` (see `assets/js/site.js`).
- Keep pages light: large lists go in a separate file loaded on demand.
- What the reader did (verse, paragraph, highlights, bookmarks, records) stays on
  their device in `localStorage`, keyed by book and chapter. Do not change a key's
  shape without reading the old one.
- One thing plays at a time; audio stops when the page changes and the next page
  offers "Nghe tiếp".
- Games have their own stylesheet (`assets/css/games.css`), loaded only there.
  Everything in a game must work by tap and by keyboard.
- Kho Báu Kinh Thánh (`/games/`, `assets/css/hidden-scrolls.css`) has its own
  art direction and `--hs-*` colour tokens (parchment, forest, gold, teal), one
  set per theme. Type, sizes, touch targets and the page frame stay the site's.
  While a question or its answer is open it hides the bottom tabs, so the answer
  box, the phone keyboard and the "next" button have room.

## Accessibility

Contrast 4.5:1 for text, a visible focus ring, one `h1`, controls at least
`--hit` tall, nothing that needs hover or drag, no sideways scrolling at 320px
with the largest text, motion only when the device allows it. Mark English text
with `lang="en"`.

## Verify before claiming done

Look at the served build at 320, 390, 1080 and 1280px, light and dark, and click
what you changed. `make verify-nav` checks the navigation at those widths.
Check the fingerprinted CSS actually rebuilt before trusting a screenshot.
