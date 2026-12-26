// Dữ liệu, tiện ích DOM và phần lưu tiến trình.

export const BOOKS = (window.GAME_DATA || []).slice().sort((a, b) => a.order - b.order);
export const book = (n) => BOOKS[n - 1];
export const range = (a, b) => BOOKS.slice(a - 1, b);

/* Kệ (phân nhóm) theo đúng dữ liệu; khoá gồm cả Cựu/Tân Ước vì tên có thể giống nhau. */
export const keyOf = (b) => b.testament + '|' + b.group;
export const SECTIONS = [];
for (const b of BOOKS) {
  if (!SECTIONS.some((s) => s.key === keyOf(b))) SECTIONS.push({ key: keyOf(b), name: b.group, testament: b.testament });
}
const COLORS = ['#7a2435', '#1d5266', '#59397c', '#2c5a33', '#8a4610', '#7c2f1f', '#24447f', '#55501a', '#6a1d58'];
SECTIONS.forEach((s, i) => { s.color = COLORS[i % COLORS.length]; });
export const sectionOf = (b) => SECTIONS.find((s) => s.key === keyOf(b));
export const testamentName = (t) => (t === 'OT' ? 'Cựu Ước' : 'Tân Ước');

export const STATIONS = [
  { id: 'ngu-kinh', name: 'Năm Sách Của Môi-se', from: 1, to: 5, note: 'Năm cuốn mở đầu Kinh Thánh.' },
  { id: 'lich-su-1', name: 'Từ đất hứa đến lưu đày', from: 6, to: 12, note: 'Từ lúc dân Y-sơ-ra-ên vào xứ Ca-na-an cho đến khi bị lưu đày.' },
  { id: 'lich-su-2', name: 'Lưu đày và hồi hương', from: 13, to: 17, note: 'Sử-ký nhắc lại lịch sử; E-xơ-ra và Nê-hê-mi kể việc hồi hương.' },
  { id: 'tho-van', name: 'Thơ-Văn', from: 18, to: 22, note: 'Thơ ca, lời cầu nguyện và sự khôn ngoan.' },
  { id: 'tien-tri-lon', name: 'Đại Tiên Tri', from: 23, to: 27, note: 'Ca-thương đứng ngay sau Giê-rê-mi.' },
  { id: 'tien-tri-nho-1', name: 'Tiểu Tiên Tri (phần 1)', from: 28, to: 33, note: 'Gọi là “tiểu” vì sách ngắn, không phải vì kém quan trọng.' },
  { id: 'tien-tri-nho-2', name: 'Tiểu Tiên Tri (phần 2)', from: 34, to: 39, note: 'Ma-la-chi là cuốn cuối cùng của Cựu Ước.' },
  { id: 'tin-lanh', name: 'Tin Lành và Công-vụ', from: 40, to: 44, note: 'Bốn sách Tin Lành kể về Đức Chúa Giê-su; Công-vụ kể tiếp về Hội Thánh đầu tiên.' },
  { id: 'phao-lo-1', name: 'Thư Phao-lô (phần 1)', from: 45, to: 51, note: 'Các thư gửi Hội Thánh, mở đầu bằng thư Rô-ma.' },
  { id: 'phao-lo-2', name: 'Thư Phao-lô (phần 2)', from: 52, to: 57, note: 'Hai thư Tê-sa-lô-ni-ca, rồi đến các thư gửi cho từng người.' },
  { id: 'thu-chung', name: 'Thư Tổng Quát và Khải-huyền', from: 58, to: 66, note: 'Khải-huyền khép lại Kinh Thánh.' },
];
export const stationTestament = (s) => book(s.from).testament;

export const LEVELS = [
  { id: 'gaps', name: 'Điền chỗ trống', desc: 'Kệ còn thiếu vài cuốn. Đặt chúng vào đúng chỗ.' },
  { id: 'order', name: 'Xếp cả kệ', desc: 'Kệ trống. Chọn lần lượt từ cuốn đầu đến cuốn cuối.' },
  { id: 'sort', name: 'Gỡ rối', desc: 'Sách bị xáo trộn. Đổi chỗ từng cặp rồi bấm kiểm tra.' },
];

/* ───── DOM ───── */
export function h(tag, props, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'style') node.style.cssText = v;
    else if (k === 'html') node.innerHTML = v; // chỉ dùng cho SVG viết sẵn trong mã
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

export function shuffle(list, rand = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const pick = (list, rand = Math.random) => list[Math.floor(rand() * list.length)];

export function seeded(text) {
  let a = 2166136261;
  for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dayKey(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const clock = (ms) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/* ───── Lưu trên máy ───── */
const PREFIX = 'bq:books-builder:v2:';
export function readKey(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}
export function writeKey(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* máy không cho lưu: vẫn chơi bình thường */ }
}
export const prefs = {
  get muted() { return readKey('bq:muted', false) === true; },
  set muted(v) { writeKey('bq:muted', !!v); },
  get music() { return readKey(PREFIX + 'music', false) === true; },
  set music(v) { writeKey(PREFIX + 'music', !!v); },
  get english() { return readKey(PREFIX + 'english', false) === true; },
  set english(v) { writeKey(PREFIX + 'english', !!v); },
};

const blank = () => ({
  stations: {}, books: {}, badges: {}, points: 0,
  daily: { last: null, streak: 0, score: 0, marks: [] },
  lamp: { fire: 0, calm: 0 },
  all: { time: 0, mistakes: null },
});
function load() {
  const base = blank();
  const got = readKey(PREFIX + 'save', null);
  if (!got || typeof got !== 'object') return base;
  for (const k of Object.keys(base)) {
    if (got[k] === undefined || got[k] === null) continue;
    base[k] = typeof base[k] === 'object' ? { ...base[k], ...got[k] } : got[k];
  }
  return base;
}
export const save = load();
export const persist = () => writeKey(PREFIX + 'save', save);

export function resetAll() {
  Object.assign(save, blank());
  persist();
}

/* Độ thuộc của từng cuốn: 0..3, đúng thì tăng, sai thì tụt. */
export const mastery = (n) => Math.min(3, (save.books[n] && save.books[n].s) || 0);
export const knownCount = () => BOOKS.filter((b) => mastery(b.order) >= 3).length;
export function record(n, ok) {
  const e = save.books[n] || (save.books[n] = { s: 0, r: 0, w: 0 });
  if (ok) { e.r++; e.s = Math.min(3, e.s + 1); }
  else { e.w++; e.s = Math.max(0, e.s - 2); }
  persist();
  if (ok) {
    award('first');
    const known = knownCount();
    if (known >= 33) award('half');
    if (known >= 66) award('full');
  }
}
export const weakBooks = () => BOOKS
  .filter((b) => save.books[b.order] && save.books[b.order].w > 0 && mastery(b.order) < 3)
  .sort((a, b) => save.books[b.order].w - save.books[a.order].w);

export const starsOf = (id) => LEVELS.filter((l) => save.stations[id] && save.stations[id][l.id]).length;
export const totalStars = () => STATIONS.reduce((n, s) => n + starsOf(s.id), 0);
export const unlocked = (i) => {
  const s = STATIONS[i];
  if (i === 0 || stationTestament(STATIONS[i - 1]) !== stationTestament(s)) return true;
  return starsOf(STATIONS[i - 1].id) > 0 || starsOf(s.id) > 0;
};
export const nextStationIndex = () => {
  const fresh = STATIONS.findIndex((s, i) => unlocked(i) && starsOf(s.id) === 0);
  if (fresh >= 0) return fresh;
  const some = STATIONS.findIndex((s) => starsOf(s.id) < 3);
  return some >= 0 ? some : 0;
};

export const RANKS = [
  [0, 'Bạn đọc mới'], [3, 'Người xếp sách'], [9, 'Thủ thư tập sự'], [18, 'Thủ thư'], [33, 'Thủ thư trưởng'],
];
export function rank() {
  const stars = totalStars();
  let i = 0;
  while (i + 1 < RANKS.length && stars >= RANKS[i + 1][0]) i++;
  return { name: RANKS[i][1], next: RANKS[i + 1] || null, stars };
}

export const BADGES = [
  { id: 'first', icon: '📖', name: 'Cuốn đầu tiên', desc: 'Đặt đúng một cuốn sách.' },
  { id: 'perfect', icon: '💎', name: 'Không sai một cuốn', desc: 'Hoàn hảo một màn xếp kệ.' },
  { id: 'combo', icon: '🔥', name: 'Mười cuốn liền tay', desc: 'Đúng 10 lần liên tiếp.' },
  { id: 'station', icon: '⭐', name: 'Trọn ba sao', desc: 'Đạt 3 sao ở một chặng.' },
  { id: 'ot', icon: '📜', name: 'Vững Cựu Ước', desc: 'Có sao ở mọi chặng Cựu Ước.' },
  { id: 'nt', icon: '🕊️', name: 'Vững Tân Ước', desc: 'Có sao ở mọi chặng Tân Ước.' },
  { id: 'sorter', icon: '🗂️', name: 'Đúng kệ đúng sách', desc: 'Phân kệ không sai lần nào.' },
  { id: 'lamp', icon: '🪔', name: 'Đèn không tắt', desc: 'Đúng 20 câu trong một lượt Đèn Dầu.' },
  { id: 'day3', icon: '🌱', name: 'Ba ngày chuyên cần', desc: 'Chơi thử thách 3 ngày liền.' },
  { id: 'day7', icon: '🍇', name: 'Trọn một tuần', desc: 'Chơi thử thách 7 ngày liền.' },
  { id: 'half', icon: '📚', name: 'Nửa tủ sách', desc: 'Thuộc 33 cuốn.' },
  { id: 'full', icon: '👑', name: 'Trọn tủ sách', desc: 'Thuộc cả 66 cuốn.' },
  { id: 'marathon', icon: '🏆', name: 'Một mạch 66', desc: 'Xếp liền cả 66 cuốn.' },
];
const fresh = [];
let onAward = () => {};
export const setAwardListener = (fn) => { onAward = fn; };
export function award(id) {
  if (save.badges[id]) return false;
  save.badges[id] = dayKey();
  persist();
  const badge = BADGES.find((b) => b.id === id);
  fresh.push(badge);
  onAward(badge);
  return true;
}
export const takeFreshBadges = () => fresh.splice(0);
