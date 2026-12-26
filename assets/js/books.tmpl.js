{{- $books := partialCached "data/books.html" "all" -}}
{{- $list := slice -}}
{{- range $books.list }}{{ $list = $list | append (jsonify (cond (gt (len .perChapter) 0) (slice .slug .name .en .chapters .testament .url .perChapter) (slice .slug .name .en .chapters .testament .url))) }}{{ end -}}
/* Built from content/kt: [slug, name, English name, chapters, testament, url, chapter-by-chapter recordings?] and name → slug. */
window.PA_BOOKS=[{{ delimit $list "," | safeJS }}];
window.PA_ALIAS={{ $books.alias | jsonify | safeJS }};
