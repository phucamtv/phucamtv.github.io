/* Hand-drawn SVG for the fourteen tiles, in a 100×100 box. Gradients are
   declared once (DEFS) and shared. `tt-a-*` classes are idle animations. */

const spark = (x, y, s, fill = '#fff', cls = '') => {
  const k = s * 0.16;
  return `<path class="${cls}" fill="${fill}" d="M${x} ${y - s}Q${x + k} ${y - k} ${x + s} ${y}Q${x + k} ${y + k} ${x} ${y + s}Q${x - k} ${y + k} ${x - s} ${y}Q${x - k} ${y - k} ${x} ${y - s}Z"/>`;
};

const rays = (cx, cy, r1, r2, n, width, color, opacity = 1) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const p = r => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
    return `<path d="M${p(r1)}L${p(i % 2 ? r2 * 0.78 : r2)}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" opacity="${opacity}"/>`;
  }).join('');

const grad = (id, stops, attrs = '') =>
  `<radialGradient id="tt-${id}" ${attrs}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`;
const line = (id, stops) =>
  `<linearGradient id="tt-${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;

export const DEFS = `<svg aria-hidden="true" focusable="false" width="0" height="0" style="position:absolute"><defs>
<clipPath id="tt-disc"><circle cx="50" cy="50" r="40"/></clipPath>
${grad('deep', [[0, '#2A3B78'], [1, '#04060F']], 'cx=".5" cy=".25" r=".8"')}
${grad('glow', [[0, '#FFFFFF'], [0.3, '#FFF3B0', 0.9], [1, '#FFD23F', 0]])}
${line('sky', [[0, '#2F7FE0'], [0.6, '#A8E1FF'], [1, '#DDF4FF']])}
${line('sea', [[0, '#37C6D8'], [1, '#0D4E8C']])}
${grad('sun', [[0, '#FFF9D6'], [0.55, '#FFCF3F'], [1, '#FF8A1F']])}
${line('night', [[0, '#1B2150'], [1, '#3A2C6B']])}
${line('water', [[0, '#3FA9F5'], [1, '#0B2F66']])}
${line('dawn', [[0, '#6C5BD4'], [0.55, '#F59AC0'], [1, '#FFD9A0']])}
${line('dusk', [[0, '#3B2A72'], [0.5, '#C2557A'], [0.78, '#FFA04D'], [1, '#FFD77A']])}
${line('garden', [[0, '#8FDcff'], [1, '#E9FBD8']])}
${line('gold', [[0, '#FFE9A8'], [1, '#F08A2C']])}
</defs></svg>`;

const scene = (bg, inner, ring) =>
  `<circle cx="50" cy="50" r="40" fill="${bg}"/><g clip-path="url(#tt-disc)">${inner}</g><circle cx="50" cy="50" r="40" fill="none" stroke="${ring}" stroke-width="2" opacity=".8"/>`;

const fish = (x, y, s, body, flip = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s * flip} ${s})"><path d="M-16 0C-8 -12 9 -12 17 0C9 12 -8 12 -16 0Z" fill="${body}"/><path d="M-14 0L-27 -10Q-22 0 -27 10Z" fill="${body}"/><path d="M-3 -8Q3 -16 9 -7Z" fill="${body}" opacity=".8"/><circle cx="9" cy="-2" r="2.6" fill="#fff"/><circle cx="9.6" cy="-2" r="1.4" fill="#10223F"/><path d="M1 -6Q-3 0 1 6" fill="none" stroke="#fff" stroke-width="1.2" opacity=".6"/></g>`;

const tree = (x, y, s, leaf, fruit) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-4 22Q-1 8 -3 -2L3 -2Q1 8 4 22Z" fill="#8A5A34"/><circle cx="-11" cy="-7" r="11" fill="${leaf}"/><circle cx="11" cy="-7" r="11" fill="${leaf}"/><circle cx="0" cy="-16" r="13" fill="${leaf}"/><circle cx="0" cy="-5" r="11" fill="${leaf}"/>${fruit ? [[-12, -8], [9, -12], [2, -2], [-3, -20], [14, -3]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="3" fill="${fruit}"/>`).join('') : ''}</g>`;

const dove = (x, y, s, fill = '#fff') =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 4Q-8 2 -4 -2Q-10 -18 -20 -22Q4 -22 8 -5Q12 -13 19 -11Q24 -10 27 -6L20 -5Q18 8 4 11Q-8 13 -12 8L-24 13Z" fill="${fill}"/><circle cx="19" cy="-7" r="1.3" fill="#23304F"/></g>`;

export const ICONS = {
  deep: scene('url(#tt-deep)', `
    <ellipse class="tt-a-pulse" cx="50" cy="34" rx="22" ry="7" fill="#AFC4FF" opacity=".35"/>
    <path d="M6 56q11-9 22 0t22 0t22 0t22 0v44H6z" fill="#22336B" opacity=".9"/>
    <path d="M6 69q11-8 22 0t22 0t22 0t22 0v30H6z" fill="#15224C"/>
    <path d="M14 57q8-5 14 0M50 56q8-6 16 0M30 71q8-5 14 0M62 70q8-5 14 0" stroke="#8FA8F0" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".7"/>`, '#6F86C9'),

  light: `<circle class="tt-a-pulse" cx="50" cy="50" r="46" fill="url(#tt-glow)"/>
    <g class="tt-a-spin">${rays(50, 50, 18, 45, 16, 2.6, '#FFF1A8', 0.95)}</g>
    <circle cx="50" cy="50" r="15" fill="#FFFDF0"/>${spark(50, 50, 30, '#fff', 'tt-a-twinkle')}`,

  sky: scene('url(#tt-sky)', `
    <path d="M8 76q11-7 21 0t21 0t21 0t21 0v30H8z" fill="url(#tt-sea)"/>
    <path d="M8 22q11 7 21 0t21 0t21 0t21 0V0H8z" fill="#1E5FB8" opacity=".85"/>
    <g class="tt-a-drift" fill="#fff"><path d="M24 50a8 8 0 0 1 9-9a11 11 0 0 1 20-1a9 9 0 0 1 9 10z"/><path d="M52 64a6 6 0 0 1 7-6a8 8 0 0 1 14 0a6 6 0 0 1 5 6z" opacity=".85"/></g>`, '#86D0FF'),

  land: scene('url(#tt-sky)', `
    <path d="M10 66L36 32L50 50L62 40L90 66Z" fill="#5E8F4A"/>
    <path d="M36 32L30 40l5-2l4 4l3-4l3 3Z" fill="#F2F7F0"/>
    <path d="M16 68Q40 54 62 62T88 66Z" fill="#C9A45C"/>
    <rect x="0" y="65" width="100" height="40" fill="url(#tt-sea)"/>
    <path d="M18 74q6-4 12 0t12 0M50 82q6-4 12 0t12 0M28 87q6-4 12 0" stroke="#CFF6FF" stroke-width="1.8" fill="none" stroke-linecap="round"/>`, '#3FC7B4'),

  plants: scene('url(#tt-garden)', `
    <path d="M0 68Q30 56 56 68T100 66V100H0Z" fill="#4FA83D"/>
    ${tree(38, 50, 1.05, '#2F9E45', '#FF5A4E')}
    <path d="M68 76V58M68 68q-9-1-10-9q9 0 10 9M68 64q9-1 10-9q-9 0-10 9" stroke="#1F7A34" stroke-width="2.4" fill="#57C84D"/>
    ${[[68, 56, '#FF7BB0'], [22, 79, '#FFD23F'], [80, 77, '#B78CFF']].map(([x, y, c]) => `<g fill="${c}"><circle cx="${x - 3.5}" cy="${y}" r="3.2"/><circle cx="${x + 3.5}" cy="${y}" r="3.2"/><circle cx="${x}" cy="${y - 3.5}" r="3.2"/><circle cx="${x}" cy="${y + 3.5}" r="3.2"/><circle cx="${x}" cy="${y}" r="2" fill="#fff"/></g>`).join('')}`, '#7FD65A'),

  lights: scene('url(#tt-night)', `
    <g class="tt-a-spin">${rays(38, 56, 21, 31, 12, 2.6, '#FFC94A')}</g>
    <circle cx="38" cy="56" r="18" fill="url(#tt-sun)"/>
    <path d="M70 18a16 16 0 1 0 12 26a13 13 0 0 1-12-26z" fill="#EEF2FF"/>
    ${spark(58, 22, 5, '#fff', 'tt-a-twinkle')}${spark(78, 64, 6, '#FFF3C0', 'tt-a-twinkle tt-a-late')}${spark(64, 80, 3.6)}${spark(26, 24, 4, '#fff', 'tt-a-twinkle tt-a-late')}`, '#FFB443'),

  fish: scene('url(#tt-water)', `
    <path d="M24 92q-6-16 2-26q6-8 1-18M74 94q8-14 0-24q-5-7 1-14" stroke="#2FBF8F" stroke-width="4" fill="none" stroke-linecap="round" opacity=".85"/>
    <g class="tt-a-drift">${fish(52, 42, 1.15, '#FFB23F')}${fish(44, 70, 0.72, '#FF6F91', -1)}</g>
    <g class="tt-a-rise" fill="none" stroke="#DFF6FF" stroke-width="1.5"><circle cx="77" cy="34" r="4"/><circle cx="71" cy="22" r="2.6"/><circle cx="22" cy="38" r="3"/></g>`, '#4FA8FF'),

  birds: scene('url(#tt-dawn)', `
    <circle cx="50" cy="86" r="24" fill="#FFF0BF" opacity=".75"/>
    <g class="tt-a-drift">${dove(48, 50, 1.25)}${dove(70, 28, 0.55, '#FFF3FA')}${dove(30, 72, 0.45, '#5B3E8E')}</g>`, '#C9A6FF'),

  animals: `<circle cx="50" cy="52" r="42" fill="#C4622D"/>
    ${rays(50, 52, 28, 44, 20, 7, '#A94A1E')}
    <circle cx="28" cy="28" r="9" fill="#F0A64A"/><circle cx="72" cy="28" r="9" fill="#F0A64A"/><circle cx="28" cy="29" r="4" fill="#8A3F22"/><circle cx="72" cy="29" r="4" fill="#8A3F22"/>
    <circle cx="50" cy="52" r="29" fill="#FFC060"/>
    <ellipse cx="50" cy="65" rx="15" ry="11" fill="#FFF0D2"/>
    <g class="tt-a-blink" fill="#3A1F14"><circle cx="39" cy="47" r="3.8"/><circle cx="61" cy="47" r="3.8"/></g>
    <circle cx="40.4" cy="45.6" r="1.2" fill="#fff"/><circle cx="62.4" cy="45.6" r="1.2" fill="#fff"/>
    <path d="M44 58h12l-6 7z" fill="#5A2C1C"/><path d="M50 65q-1 6-8 5M50 65q1 6 8 5" stroke="#5A2C1C" stroke-width="2" fill="none" stroke-linecap="round"/>`,

  humans: scene('url(#tt-dawn)', `
    <circle cx="50" cy="52" r="24" fill="url(#tt-glow)"/>
    <path d="M0 76Q28 64 52 74T100 72V100H0Z" fill="#3E7B45"/>
    <g fill="#3A2048"><circle cx="39" cy="42" r="7.5"/><path d="M29 80q-1-28 10-28t10 28z"/>
    <circle cx="61" cy="45" r="7"/><path d="M50 80q1-26 11-26q11 0 11 26z"/><path d="M58 40q12-4 9 16l-5-7z"/></g>
    <path d="M46 62q4 5 9 1" stroke="#3A2048" stroke-width="4" fill="none" stroke-linecap="round"/>`, '#FF8FA8'),

  sabbath: `<circle class="tt-a-pulse" cx="50" cy="50" r="48" fill="url(#tt-glow)"/>
    ${scene('url(#tt-dusk)', `
      <g class="tt-a-spin-7">${rays(50, 64, 20, 40, 14, 2, '#FFE9A8', 0.8)}</g>
      <circle cx="50" cy="64" r="17" fill="url(#tt-sun)"/>
      <path d="M0 68Q24 58 50 68T100 66V100H0Z" fill="#2B1B4E"/>
      ${tree(24, 62, 0.55, '#1B1038')}
      ${dove(63, 32, 0.55)}
      <text x="38" y="38" text-anchor="middle" font-family="Alegreya,Georgia,serif" font-weight="800" font-size="28" fill="#FFF3C9">7</text>`, '#FFD35C')}`,

  eden: scene('url(#tt-garden)', `
    <path d="M0 62Q30 50 56 62T100 60V100H0Z" fill="#3FA34D"/>
    <path d="M56 62q-16 10 2 18q16 8-8 22h22q20-16 0-24q-16-6-6-16z" fill="#4FC3F7"/>
    ${tree(27, 50, 0.95, '#1F8A43', '#FF6B4A')}${tree(76, 46, 0.8, '#2FA356', '#FFD23F')}
    ${spark(50, 24, 6, '#fff', 'tt-a-twinkle')}`, '#6FE39A'),

  tree: `<circle class="tt-a-pulse" cx="50" cy="46" r="46" fill="url(#tt-glow)"/>
    <path d="M22 88q28-12 56 0" stroke="#6FD08C" stroke-width="5" fill="none" stroke-linecap="round"/>
    ${tree(50, 56, 1.55, '#2E9D5B', 'url(#tt-gold)')}
    ${spark(18, 28, 6, '#fff', 'tt-a-twinkle')}${spark(84, 34, 5, '#fff', 'tt-a-twinkle tt-a-late')}`,

  newearth: scene('url(#tt-sky)', `
    <g fill="none" stroke-width="3.4" opacity=".95">${['#FF6B6B', '#FFA94D', '#FFE066', '#69DB7C', '#4DABF7', '#B197FC'].map((c, i) => `<path d="M${14 + i * 3.4} 70a${36 - i * 3.4} ${36 - i * 3.4} 0 0 1 ${72 - i * 6.8} 0" stroke="${c}"/>`).join('')}</g>
    <path d="M34 66V52l6-6l6 6V44l5-9l5 9v10l6-5l6 6v11Z" fill="url(#tt-gold)"/>
    <path d="M0 66Q26 56 50 66T100 64V100H0Z" fill="#48B560"/>
    <path d="M50 66q-10 12 2 20t-4 18h14q8-14-2-20t-4-18z" fill="#BFF2FF"/>
    ${spark(24, 24, 7, '#fff', 'tt-a-twinkle')}${spark(78, 28, 5, '#fff', 'tt-a-twinkle tt-a-late')}`, '#9FF0FF'),
};

export const icon = (key, cls = '') =>
  `<svg class="${cls}" viewBox="0 0 100 100" overflow="visible" aria-hidden="true" focusable="false">${ICONS[key]}</svg>`;
