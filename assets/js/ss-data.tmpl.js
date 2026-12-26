{{- $out := slice -}}
{{- range first 3 (partialCached "data/quarters.html" "all") -}}
  {{- $lessons := slice -}}
  {{- range .lessons -}}
    {{- $days := slice -}}
    {{- range .days }}{{ $days = $days | append .title }}{{ end -}}
    {{- $lessons = $lessons | append (jsonify (slice .n .title .url .date $days)) -}}
  {{- end -}}
  {{- $head := jsonify (dict "short" .short "y" .y "q" .q "url" .url "start" .start "weeks" .weeks) -}}
  {{- $out = $out | append (printf `%s,"l":[%s]}` (strings.TrimSuffix "}" $head) (delimit $lessons ",")) -}}
{{- end -}}
/* The latest Sabbath School quarters, built from content/truong-sabat. */
window.PA_SS=[{{ delimit $out "," | safeJS }}];
