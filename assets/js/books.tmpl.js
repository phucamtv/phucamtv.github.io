{{- $books := partialCached "data/books.html" "all" -}}
{{- $list := slice -}}
{{- range $books.list }}{{ $list = $list | append (jsonify (slice .slug .name .en .chapters .testament .url)) }}{{ end -}}
/* Built from content/kt: [slug, name, English name, chapters, testament, url] and name → slug. */
window.PA_BOOKS=[{{ delimit $list "," | safeJS }}];
window.PA_ALIAS={{ $books.alias | jsonify | safeJS }};
