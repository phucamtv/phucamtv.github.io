/* Bible audio: MP3 per chapter or per book, YouTube video or playlist, source
   choice, speed, sleep timer, resume. A page change stops the sound; the next
   page offers "Nghe tiếp" from the saved time. */
(() => {
'use strict';
const dataEl = document.getElementById('audio-data');
if (!dataEl || !window.PA) return;
const { $, esc, raw, get, set, clock, act, openSheet, toast } = window.PA;
let data; try { data = JSON.parse(dataEl.textContent); } catch (e) { return; }
const entries = data.audio || [];
const player = $('#player'), listen = $('#listen');
if (!entries.length || !player || !listen) return;

const LANG = { vi: 'Tiếng Việt', en: 'English' }, GENDER = { male: 'Nam', female: 'Nữ' };
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const SLEEPS = [[0, 'Tắt'], [10, '10 phút'], [15, '15 phút'], [20, '20 phút'], [30, '30 phút'], [60, '60 phút'], [-1, 'Hết chương']];
const EXPIRY = 30 * 864e5;
const num = x => String(x).replace('.', ',');
const svg = p => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${p}</svg>`;
const ICON = {
  play: svg('<path d="M7 4.5v15l13-7.5z"/>'), pause: svg('<path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"/>'),
  prev: svg('<path d="M5 5h2.5v14H5zM20 5v14L9 12z"/>'), next: svg('<path d="M16.5 5H19v14h-2.5zM4 5l11 7-11 7z"/>')
};
const onChapterPage = !!data.isChapterPage, pageChapter = data.initialChapter || 1;

/* explicit chapter map, or baseUrl + pattern */
function chaptersOf(e) {
  if (e.scope !== 'chapter') return null;
  if (e.chapters) return Object.fromEntries(Object.entries(e.chapters).map(([k, v]) => [+k, v]));
  const total = e.totalChapters || data.totalChapters;
  if (e.type === 'mp3' && e.baseUrl && e.pattern && total) return Object.fromEntries(Array.from({ length: total }, (_, k) => [k + 1, e.baseUrl + e.pattern.replace('{chapter}', k + 1)]));
  if (e.type === 'youtube-playlist' && total) return Object.fromEntries(Array.from({ length: total }, (_, k) => [k + 1, k]));
  return null;
}
/* what tells the recordings apart comes first: a narrow phone cuts off the end */
const sourceLabel = e => [entries.length > 1 ? (e.scope === 'chapter' ? 'Từng chương' : 'Cả sách') : '', e.translation, LANG[e.lang] || e.lang, GENDER[e.voiceGender] ? `giọng ${GENDER[e.voiceGender].toLowerCase()}` : e.voiceGender].filter(Boolean).join(' · ');
const ytLink = e => e.type === 'youtube-playlist' ? `https://www.youtube.com/playlist?list=${e.id}` : `https://www.youtube.com/watch?v=${e.id}`;

/* ---------- saved choices (same keys as before) ---------- */
const storedSource = () => { const v = parseInt(raw(`ap-source:${data.slug}`), 10); return v >= 0 && v < entries.length ? v : null; };
const resumeKey = i => `audio-resume:${data.slug}:${i}`;
function resumeOf(i) {
  const d = get(resumeKey(i), null);
  if (!d) return null;
  if (Date.now() - d.timestamp > EXPIRY) { raw(resumeKey(i), null); return null; }
  return d;
}
(() => { try { Object.keys(localStorage).filter(k => k.indexOf('audio-resume:') === 0).forEach(k => { const d = get(k, null); if (!d || Date.now() - d.timestamp > EXPIRY) raw(k, null); }); } catch (e) {} })();

let index = storedSource();
if (index === null) { const c = entries.findIndex(e => e.scope === 'chapter'); index = onChapterPage && c >= 0 ? c : 0; }
let chapter = pageChapter, backend = null, playing = false, ended = false, open = false;
let speed = +raw('ap-speed'); if (!SPEEDS.includes(speed)) speed = 1;
let sleep = 0, sleepEnd = 0;
let time = 0, duration = 0, pendingSeek = 0;
const entry = () => entries[index];

/* where "Nghe tiếp" would start */
function startPoint(i) {
  const e = entries[i], r = resumeOf(i);
  if (e.scope !== 'chapter') return { chapter: pageChapter, position: r && r.position > 5 ? r.position : 0 };
  const map = chaptersOf(e);
  if (onChapterPage) return { chapter: pageChapter, position: r && r.chapter === pageChapter && r.position > 5 ? r.position : 0 };
  const ch = r && map && map[r.chapter] !== undefined ? r.chapter : 1;
  return { chapter: ch, position: r && r.chapter === ch && r.position > 5 ? r.position : 0 };
}
function paintListen() {
  const p = startPoint(index), e = entry();
  const what = e.scope === 'chapter' ? (onChapterPage ? 'chương này' : `chương ${p.chapter}`) : `sách ${data.title}`;
  $('[data-act="listen"]', listen).innerHTML = `${ICON.play}<span>${p.position ? `Nghe tiếp ${what} từ ${clock(p.position)}` : `Nghe ${what}`}</span>`;
  $('[data-act="restart"]', listen).hidden = !p.position;
  listen.hidden = open;
}

/* ---------- backends ---------- */
function mp3Backend() {
  const a = new Audio(); a.preload = 'metadata';
  a.addEventListener('timeupdate', () => onTime(a.currentTime, a.duration));
  a.addEventListener('durationchange', () => onDuration(a.duration));
  a.addEventListener('loadedmetadata', () => { if (pendingSeek) { a.currentTime = pendingSeek; pendingSeek = 0; } onDuration(a.duration); });
  a.addEventListener('play', () => setPlaying(true));
  a.addEventListener('pause', () => { if (!a.ended) setPlaying(false); });
  a.addEventListener('ended', onEnded);
  a.addEventListener('error', () => { if (a.getAttribute('src')) { setPlaying(false); toast('Không tải được tiếng. Kiểm tra mạng rồi thử lại.'); } });
  return {
    kind: 'mp3',
    load(url) { a.src = url; a.load(); a.playbackRate = speed; },
    play() { const p = a.play(); if (p) p.catch(() => setPlaying(false)); },
    pause() { a.pause(); },
    seek(t) { if (a.readyState) a.currentTime = t; else pendingSeek = t; },
    rate(r) { a.playbackRate = r; a.defaultPlaybackRate = r; },
    index() {},
    destroy() { a.pause(); a.removeAttribute('src'); a.load(); }
  };
}

let ytReady = null;
function ytApi() {
  return ytReady || (ytReady = new Promise((ok, no) => {
    if (window.YT && window.YT.Player) return ok();
    window.onYouTubeIframeAPIReady = ok;
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytReady = null; no(); };
    document.head.append(s);
  }));
}
function ytBackend(e, start) {
  const box = document.createElement('div'); box.className = 'ytbox';
  box.innerHTML = '<p role="status">Đang tải video…</p>';
  $('#ytslot').replaceChildren(box);
  let yt = null, ready = false, wantPlay = false, poll = 0, check = 0, dead = false;
  const host = document.createElement('div');
  ytApi().then(() => {
    if (dead) return;
    box.replaceChildren(host);
    const vars = { playsinline: 1, rel: 0 };
    if (e.type === 'youtube-playlist') Object.assign(vars, { listType: 'playlist', list: e.id });
    else if (start) vars.start = Math.floor(start);
    yt = new window.YT.Player(host, {
      videoId: e.type === 'youtube-video' ? e.id : undefined, playerVars: vars, host: 'https://www.youtube.com',
      events: {
        onReady() {
          ready = true; yt.setPlaybackRate(speed);
          const f = yt.getIframe(); f.title = `Video đọc ${data.title}`;
          onDuration(yt.getDuration());
          if (wantPlay) { wantPlay = false; api.play(); }
        },
        onStateChange(ev) {
          const S = window.YT.PlayerState;
          if (ev.data === S.PLAYING) { onDuration(yt.getDuration()); setPlaying(true); }
          if (ev.data === S.PAUSED) setPlaying(false);
          if (ev.data === S.ENDED) onEnded();
        },
        onError() { setPlaying(false); toast('YouTube không phát được video này.'); }
      }
    });
    poll = setInterval(() => { if (ready && yt.getPlayerState() === window.YT.PlayerState.PLAYING) onTime(yt.getCurrentTime(), yt.getDuration()); }, 500);
  }).catch(() => {
    if (dead) return;
    box.innerHTML = `<p>Không tải được khung video. <a href="${esc(ytLink(e))}" target="_blank" rel="noopener">Mở trên YouTube</a></p>`;
    setPlaying(false);
  });
  const api = {
    kind: 'yt',
    load() {},
    play() {
      if (!ready) { wantPlay = true; return; }
      yt.playVideo();
      /* some phones only start from a tap inside the video itself */
      clearTimeout(check);
      check = setTimeout(() => { const s = ready && !dead ? yt.getPlayerState() : 1; if (s === -1 || s === 5) { setPlaying(false); toast('Bấm vào khung video để bắt đầu nghe.'); } }, 3000);
    },
    pause() { wantPlay = false; clearTimeout(check); if (ready) yt.pauseVideo(); },
    seek(t) { if (ready) yt.seekTo(t, true); },
    rate(r) { if (ready) yt.setPlaybackRate(r); },
    index(n) { if (ready) yt.playVideoAt(n); },
    destroy() { dead = true; clearInterval(poll); clearTimeout(check); if (yt && yt.destroy) yt.destroy(); $('#ytslot').replaceChildren(); }
  };
  return api;
}

/* ---------- controller ---------- */
const sel = $('#pSel'), sourceSel = $('#pSource'), chapterSel = $('#pChapter'), follow = $('#pFollow'), seek = $('#pSeek');
let seeking = false;
function load(i, ch, position) {
  if (backend) { backend.destroy(); backend = null; }
  index = i; chapter = ch; ended = false; playing = false; time = position || 0; duration = 0; pendingSeek = 0;
  const e = entry(), map = chaptersOf(e);
  if (e.type === 'mp3') {
    backend = mp3Backend(); pendingSeek = position || 0;
    backend.load(map ? map[chapter] : e.url);
  } else backend = ytBackend(e, position);
  paint(); mediaSession();
}
function setPlaying(on) {
  if (playing === on) return;
  playing = on; if (on) ended = false; else save();
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
  paint();
}
function play() {
  if (!backend) return;
  if (ended || (duration && time >= duration - 1)) { ended = false; time = 0; backend.seek(0); }   // finished: start again
  backend.play();
  playing = true; paint();
}
function pause() { if (!backend) return; backend.pause(); playing = false; save(); paint(); }
function onTime(t, d) {
  if (!backend) return;
  if (pendingSeek) return;
  time = t; if (d > 0 && isFinite(d)) duration = d;
  if (!seeking) paintTime();
  position();
}
function onDuration(d) { if (d > 0 && isFinite(d)) { duration = d; paintTime(); } }
function onEnded() {
  if (sleep < 0) { sleep = 0; finish(); toast('Đã dừng khi hết chương'); return; }
  const map = chaptersOf(entry());
  if (map && map[chapter + 1] !== undefined) { setChapter(chapter + 1, true); return; }
  finish();
}
function finish() {
  playing = false; ended = true; if (duration) time = duration;
  const map = chaptersOf(entry());
  if (!map || map[chapter + 1] === undefined) raw(resumeKey(index), null);
  else markStart(chapter + 1);
  paint();
}
/* a chapter that has only just begun; save() takes over after five seconds */
const markStart = ch => set(resumeKey(index), { chapter: ch, position: 0, timestamp: Date.now(), scope: entry().scope, next: true });
function setChapter(ch, start) {
  const map = chaptersOf(entry());
  if (!map || map[ch] === undefined) return;
  const was = playing || start;
  if (!start) save();
  chapter = ch; time = 0; duration = 0; ended = false; pendingSeek = 0;
  if (was) markStart(ch);                           // leaving in the first seconds still comes back here
  if (entry().type === 'youtube-playlist') backend.index(ch - 1);
  else backend.load(map[ch]);                       // same <audio>: phones keep allowing playback
  if (was) play(); else paint();
  mediaSession();
}
function seekTo(t) {
  t = Math.max(0, duration ? Math.min(t, duration) : t);
  time = t; if (!duration || t < duration - 1) ended = false;
  backend.seek(t); paintTime(); save();
}
function save() {
  if (!backend || pendingSeek || ended || !(time > 5)) return;
  if (duration && time >= duration - 3) { if (!chaptersOf(entry())) raw(resumeKey(index), null); return; }
  set(resumeKey(index), { chapter, position: time, timestamp: Date.now(), scope: entry().scope });
}
setInterval(() => { if (playing) save(); }, 5000);
addEventListener('pagehide', () => { if (backend) pause(); });

setInterval(() => {
  if (sleep <= 0) return;
  if (Date.now() >= sleepEnd) { sleep = 0; pause(); toast('Đã dừng theo hẹn giờ'); }
  else paintSleep();
}, 500);

function paintTime() {
  $('#pNow').textContent = clock(time); $('#pDur').textContent = clock(duration);
  seek.max = Math.floor(duration) || 0; seek.value = Math.floor(time); seek.disabled = !duration;
  seek.style.setProperty('--p', (duration ? time / duration * 100 : 0) + '%');
  seek.setAttribute('aria-valuetext', `${clock(time)} trên ${clock(duration)}`);
}
function paintSleep() {
  const b = $('#pSleep');
  b.classList.toggle('on', !!sleep);
  b.innerHTML = `<b aria-hidden="true">☾</b>${sleep > 0 ? `Tắt sau ${clock(Math.ceil((sleepEnd - Date.now()) / 1000))}` : sleep < 0 ? 'Hết chương thì tắt' : 'Hẹn giờ'}`;
}
function paint() {
  player.hidden = !open;
  if (!open) return;
  const e = entry(), map = chaptersOf(e), name = map ? `${data.title} ${chapter}` : `Cả sách ${data.title}`;
  player.setAttribute('aria-label', `Trình nghe ${name}`);
  $('#pLabel').textContent = name;
  const b = $('#pPlay');
  b.innerHTML = playing ? ICON.pause : ICON.play;
  b.setAttribute('aria-label', playing ? 'Tạm dừng' : 'Nghe');
  const back = $('#pBack'), fwd = $('#pFwd');
  if (back.dataset.k !== String(!!map)) {
    back.dataset.k = String(!!map);
    back.innerHTML = map ? `${ICON.prev}Chương trước` : '<b aria-hidden="true">↺</b>Lùi 30 giây';
    fwd.innerHTML = map ? `${ICON.next}Chương sau` : '<b aria-hidden="true">↻</b>Tới 30 giây';
  }
  back.disabled = !!map && map[chapter - 1] === undefined; fwd.disabled = !!map && map[chapter + 1] === undefined;
  $('#pSpeed').innerHTML = `<b>${num(speed)}×</b>Tốc độ`;
  /* source and chapter choices */
  sourceSel.hidden = entries.length < 2;
  if (!sourceSel.hidden) {
    if (!sourceSel.options.length) entries.forEach((x, i) => sourceSel.add(new Option(sourceLabel(x), i)));
    sourceSel.value = index;
  }
  chapterSel.hidden = !map;
  if (map) {
    if (chapterSel.dataset.k !== String(index)) {
      chapterSel.dataset.k = String(index); chapterSel.options.length = 0;
      Object.keys(map).map(Number).sort((x, y) => x - y).forEach(n => chapterSel.add(new Option(`Chương ${n}`, n)));
    }
    chapterSel.value = chapter;
  }
  /* the sound moved on to another chapter than the text on screen */
  follow.hidden = !(map && onChapterPage && chapter !== pageChapter);
  if (!follow.hidden) { follow.href = `${data.url}${chapter}/`; follow.textContent = `Xem chữ chương ${chapter}`; }
  sel.hidden = sourceSel.hidden && chapterSel.hidden && follow.hidden;
  $('#pl').classList.toggle('has-sel', !sel.hidden);
  paintTime(); paintSleep();
}

function mediaSession() {
  if (!('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession, e = entry(), map = chaptersOf(e);
  ms.metadata = new MediaMetadata({ title: map ? `${data.title} - Chương ${chapter}` : data.title, artist: sourceLabel(e), album: 'Kinh Thánh' });
  const on = (a, f) => { try { ms.setActionHandler(a, f); } catch (x) {} };
  on('play', play); on('pause', pause);
  on('seekbackward', () => seekTo(time - 10)); on('seekforward', () => seekTo(time + 30));
  on('previoustrack', map ? () => setChapter(chapter - 1) : null);
  on('nexttrack', map ? () => setChapter(chapter + 1) : null);
}
function position() {
  const ms = navigator.mediaSession;
  if (!ms || !ms.setPositionState || !(duration > 0)) return;
  try { ms.setPositionState({ duration, playbackRate: speed, position: Math.min(time, duration) }); } catch (e) {}
}

/* ---------- controls ---------- */
function start(fromStart) {
  const p = startPoint(index);
  open = true; load(index, p.chapter, fromStart ? 0 : p.position); play(); paintListen();
  $('#pPlay').focus({ preventScroll: true });
}
act.listen = () => start(false);
act.restart = () => { raw(resumeKey(index), null); start(true); };
$('#pPlay').addEventListener('click', () => playing ? pause() : play());
$('#pBack').addEventListener('click', () => chaptersOf(entry()) ? setChapter(chapter - 1) : seekTo(time - 30));
$('#pFwd').addEventListener('click', () => chaptersOf(entry()) ? setChapter(chapter + 1) : seekTo(time + 30));
$('#pClose').addEventListener('click', () => {
  if (backend) { pause(); backend.destroy(); backend = null; }
  open = false; sleep = 0; paint(); paintListen();
  $('[data-act="listen"]', listen).focus();
});
seek.addEventListener('input', () => { seeking = true; time = +seek.value; paintTime(); });
seek.addEventListener('change', () => { seeking = false; seekTo(+seek.value); });
chapterSel.addEventListener('change', () => setChapter(+chapterSel.value, true));
sourceSel.addEventListener('change', () => {
  save(); const i = +sourceSel.value; raw(`ap-source:${data.slug}`, String(i));
  index = i; const p = startPoint(i); load(i, p.chapter, p.position); play();
});

const choice = (a, val, on, label) => `<button class="chip" data-act="${a}" data-val="${val}" aria-pressed="${on}">${label}</button>`;
const speedSheet = () => openSheet('Tốc độ đọc', `<div class="choice">${SPEEDS.map(x => choice('setspeed', x, x === speed, num(x) + '×')).join('')}</div>`);
function sleepSheet() {
  const per = !!chaptersOf(entry());
  openSheet('Hẹn giờ tắt', `<div class="choice">${SLEEPS.filter(([m]) => m >= 0 || per).map(([m, n]) => choice('sleep', m, m === sleep, n)).join('')}</div>
    ${per ? '<p class="note">Nếu không chọn “Hết chương”, nghe xong chương này sẽ tự sang chương kế.</p>' : ''}
    <p class="note">Sang trang khác thì tiếng dừng. Máy nhớ chỗ đang nghe để lần sau nghe tiếp.</p>`);
}
const refocus = v => { const b = $(`#sheet [data-val="${v}"]`); if (b) b.focus(); };
act.speed = speedSheet;
act.popt = sleepSheet;
act.setspeed = el => { speed = +el.dataset.val; raw('ap-speed', String(speed)); if (backend) backend.rate(speed); paint(); speedSheet(); refocus(el.dataset.val); };
act.sleep = el => { sleep = +el.dataset.val; sleepEnd = sleep > 0 ? Date.now() + sleep * 60000 : 0; paint(); sleepSheet(); refocus(el.dataset.val); };

paintListen();
addEventListener('pageshow', e => { if (e.persisted) paintListen(); });
})();
