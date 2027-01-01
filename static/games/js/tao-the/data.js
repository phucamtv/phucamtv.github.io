/* Tạo Thế 2048 — the chain of tiles (Genesis 1–2) and every word on screen.
   Vietnamese verses are the 1925 text the site uses (data/bible/vi1934.json);
   English verses are the King James Version. */

const VI_GEN = 'Sáng-thế Ký';
const ref = (c, v) => ({
  vi: `${VI_GEN} ${c}:${v}`,
  en: `Genesis ${c}:${v}`,
  url: `/kt/ot01/${c}/#c${c}-${v}`,
});

/* day: 0 = before the first day, 1–7 = the week, 8 = after it (endless mode) */
export const LEVELS = [
  {
    key: 'deep', day: 0, color: '#6F86C9', ref: ref(1, 2),
    name: { vi: 'Vực sâu', en: 'The Deep' },
    verse: {
      vi: 'Vả, đất là vô hình và trống không, sự mờ tối ở trên mặt vực; Thần Đức Chúa Trời vận hành trên mặt nước.',
      en: 'And the earth was without form, and void; and darkness was upon the face of the deep. And the Spirit of God moved upon the face of the waters.',
    },
  },
  {
    key: 'light', day: 1, color: '#FFE27A', ref: ref(1, 3),
    name: { vi: 'Sự sáng', en: 'Light' },
    verse: {
      vi: 'Đức Chúa Trời phán rằng: Phải có sự sáng; thì có sự sáng.',
      en: 'And God said, Let there be light: and there was light.',
    },
  },
  {
    key: 'sky', day: 2, color: '#86D0FF', ref: ref(1, 6),
    name: { vi: 'Bầu trời', en: 'Sky' },
    verse: {
      vi: 'Đức Chúa Trời lại phán rằng: Phải có một khoảng không ở giữa nước đặng phân rẽ nước cách với nước.',
      en: 'And God said, Let there be a firmament in the midst of the waters, and let it divide the waters from the waters.',
    },
  },
  {
    key: 'land', day: 3, color: '#3FC7B4', ref: ref(1, 9),
    name: { vi: 'Đất và biển', en: 'Land and Seas' },
    short: { vi: 'Đất, biển', en: 'Land, Seas' },
    verse: {
      vi: 'Đức Chúa Trời lại phán rằng: Những nước ở dưới trời phải tụ lại một nơi, và phải có chỗ khô cạn bày ra; thì có như vậy.',
      en: 'And God said, Let the waters under the heaven be gathered together unto one place, and let the dry land appear: and it was so.',
    },
  },
  {
    key: 'plants', day: 3, color: '#7FD65A', ref: ref(1, 11),
    name: { vi: 'Cây cỏ', en: 'Plants' },
    verse: {
      vi: 'Đức Chúa Trời lại phán rằng: Đất phải sanh cây cỏ; cỏ kết hột giống, cây trái kết quả, tùy theo loại mà có hột giống trong mình trên đất; thì có như vậy.',
      en: 'And God said, Let the earth bring forth grass, the herb yielding seed, and the fruit tree yielding fruit after his kind, whose seed is in itself, upon the earth: and it was so.',
    },
  },
  {
    key: 'lights', day: 4, color: '#FFB443', ref: ref(1, 16),
    name: { vi: 'Mặt trời, trăng, sao', en: 'Sun, Moon and Stars' },
    short: { vi: 'Trời, trăng', en: 'Sun, Moon' },
    verse: {
      vi: 'Đức Chúa Trời làm nên hai vì sáng lớn; vì lớn hơn để cai trị ban ngày, vì nhỏ hơn để cai trị ban đêm; Ngài cũng làm các ngôi sao.',
      en: 'And God made two great lights; the greater light to rule the day, and the lesser light to rule the night: he made the stars also.',
    },
  },
  {
    key: 'fish', day: 5, color: '#4FA8FF', ref: ref(1, 20),
    name: { vi: 'Loài cá', en: 'Fish' },
    verse: {
      vi: 'Đức Chúa Trời lại phán rằng: Nước phải sanh các vật sống cho nhiều, và các loài chim phải bay trên mặt đất trong khoảng không trên trời.',
      en: 'And God said, Let the waters bring forth abundantly the moving creature that hath life, and fowl that may fly above the earth in the open firmament of heaven.',
    },
  },
  {
    key: 'birds', day: 5, color: '#C9A6FF', ref: ref(1, 22),
    name: { vi: 'Loài chim', en: 'Birds' },
    verse: {
      vi: 'Đức Chúa Trời ban phước cho các loài đó mà phán rằng: Hãy sanh sản, thêm nhiều, làm cho đầy dẫy dưới biển; còn các loài chim hãy sanh sản trên đất cho nhiều.',
      en: 'And God blessed them, saying, Be fruitful, and multiply, and fill the waters in the seas, and let fowl multiply in the earth.',
    },
  },
  {
    key: 'animals', day: 6, color: '#F08A55', ref: ref(1, 24),
    name: { vi: 'Loài thú', en: 'Animals' },
    verse: {
      vi: 'Đức Chúa Trời lại phán rằng: Đất phải sanh các vật sống tùy theo loại, tức súc vật, côn trùng, và thú rừng, đều tùy theo loại; thì có như vậy.',
      en: 'And God said, Let the earth bring forth the living creature after his kind, cattle, and creeping thing, and beast of the earth after his kind: and it was so.',
    },
  },
  {
    key: 'humans', day: 6, color: '#FF8FA8', ref: ref(1, 27),
    name: { vi: 'Loài người', en: 'Humankind' },
    short: { vi: 'Con người', en: 'Humans' },
    verse: {
      vi: 'Đức Chúa Trời dựng nên loài người như hình Ngài; Ngài dựng nên loài người giống như hình Đức Chúa Trời; Ngài dựng nên người nam cùng người nữ.',
      en: 'So God created man in his own image, in the image of God created he him; male and female created he them.',
    },
  },
  {
    key: 'sabbath', day: 7, color: '#FFD35C', ref: ref(2, 3),
    name: { vi: 'Ngày Sa-bát', en: 'The Sabbath' },
    short: { vi: 'Sa-bát', en: 'Sabbath' },
    verse: {
      vi: 'Rồi, Ngài ban phước cho ngày thứ bảy, đặt là ngày thánh; vì trong ngày đó, Ngài nghỉ các công việc đã dựng nên và đã làm xong rồi.',
      en: 'And God blessed the seventh day, and sanctified it: because that in it he had rested from all his work which God created and made.',
    },
  },
  {
    key: 'eden', day: 8, color: '#6FE39A', ref: ref(2, 8),
    name: { vi: 'Vườn Ê-đen', en: 'Garden of Eden' },
    short: { vi: 'Ê-đen', en: 'Eden' },
    verse: {
      vi: 'Đoạn, Giê-hô-va Đức Chúa Trời lập một cảnh vườn tại Ê-đen, ở về hướng Đông, và đặt người mà Ngài vừa dựng nên ở đó.',
      en: 'And the LORD God planted a garden eastward in Eden; and there he put the man whom he had formed.',
    },
  },
  {
    key: 'tree', day: 8, color: '#FF9E6B', ref: ref(2, 9),
    name: { vi: 'Cây sự sống', en: 'Tree of Life' },
    short: { vi: 'Sự sống', en: 'Life' },
    verse: {
      vi: 'Giê-hô-va Đức Chúa Trời khiến đất mọc lên các thứ cây đẹp mắt, và trái thì ăn ngon; giữa vườn lại có cây sự sống cùng cây biết điều thiện và điều ác.',
      en: 'And out of the ground made the LORD God to grow every tree that is pleasant to the sight, and good for food; the tree of life also in the midst of the garden, and the tree of knowledge of good and evil.',
    },
  },
  {
    key: 'newearth', day: 8, color: '#9FF0FF',
    ref: { vi: 'Khải-huyền 21:1', en: 'Revelation 21:1', url: '/kt/nt27/21/#c21-1' },
    name: { vi: 'Trời mới đất mới', en: 'New Heaven and Earth' },
    short: { vi: 'Đất mới', en: 'New Earth' },
    verse: {
      vi: 'Đoạn, tôi thấy trời mới và đất mới; vì trời thứ nhất và đất thứ nhất đã biến đi mất, và biển cũng không còn nữa.',
      en: 'And I saw a new heaven and a new earth: for the first heaven and the first earth were passed away; and there was no more sea.',
    },
  },
].map((l, i) => ({ short: l.name, ...l, tier: i + 1, value: 2 ** (i + 1) }));

export const MAIN_COUNT = 11;

export const level = value => LEVELS[Math.min(Math.max(Math.round(Math.log2(value)), 1), LEVELS.length) - 1];

export const dayLabel = (day, lang) => {
  if (day === 0) return lang === 'vi' ? 'Ban đầu' : 'The beginning';
  if (day === 7) return lang === 'vi' ? 'Ngày thứ bảy' : 'Day 7';
  if (day === 8) return lang === 'vi' ? 'Sau tuần lễ' : 'After the week';
  return lang === 'vi' ? `Ngày ${day}` : `Day ${day}`;
};

export const TEXT = {
  vi: {
    score: 'Điểm', best: 'Kỷ lục', rest: 'Nhịp nghỉ',
    restLeft: n => (n === 1 ? 'Nước tới: nghỉ' : `Còn ${n} nước`),
    restNow: 'Nghỉ: không có ô mới',
    undo: 'Hoàn tác', restart: 'Chơi lại', sound: 'Âm thanh', music: 'Nhạc nền', numbers: 'Hiện số',
    on: 'bật', off: 'tắt',
    hint: 'Gợi ý', hintFailed: 'Chưa tải được gợi ý. Hãy bấm Gợi ý lần nữa.',
    dir: { left: 'Sang trái', right: 'Sang phải', up: 'Lên trên', down: 'Xuống dưới' },
    hintSay: dir => `Gợi ý: ${dir.toLowerCase()}.`,
    week: 'Tuần lễ tạo thế', journal: 'Sổ ghi công cuộc sáng tạo', unknown: 'Chưa mở',
    newest: 'Vừa mở', reading: 'Đang đọc', readVerse: 'Đọc trong Kinh Thánh',
    how: 'Cách chơi',
    how1: 'Vuốt trên bàn cờ, hoặc dùng phím mũi tên / W A S D, để dồn các ô.',
    how2: 'Hai ô giống nhau chạm nhau sẽ mở ra công việc sáng tạo kế tiếp, từ Vực sâu cho tới Ngày Sa-bát.',
    how3: 'Cứ nước đi thứ bảy là nhịp nghỉ: không có ô mới xuất hiện.',
    how4: 'Phím Z: hoàn tác (3 lượt). R: chơi lại. M: bật hoặc tắt âm thanh.',
    board: 'Bàn cờ 4 nhân 4', row: 'hàng', col: 'cột',
    newGameQ: 'Bắt đầu lại từ ban đầu?', newGameBody: 'Ván hiện tại sẽ mất. Kỷ lục vẫn được giữ.',
    cancel: 'Hủy', newGame: 'Ván mới',
    wonEyebrow: 'Ngày thứ bảy', wonTitle: 'Bạn đã đến Ngày Sa-bát!',
    wonBody: 'Công cuộc sáng tạo đã trọn. Chơi tiếp để đến vườn Ê-đen và xa hơn nữa.',
    keep: 'Chơi tiếp',
    overEyebrow: 'Hết nước đi', overTitle: 'Bàn cờ đã đầy',
    overBody: (name, score) => `Bạn đã đến “${name}” với ${score} điểm.`,
    made: (name, pts) => `Mở ra ${name}, cộng ${pts} điểm.`,
    undone: 'Đã hoàn tác một nước.', restarted: 'Bắt đầu ván mới.',
  },
  en: {
    score: 'Score', best: 'Best', rest: 'Rest rhythm',
    restLeft: n => (n === 1 ? 'Next move rests' : `${n} moves left`),
    restNow: 'Rest: no new tile',
    undo: 'Undo', restart: 'Restart', sound: 'Sound', music: 'Music', numbers: 'Numbers',
    on: 'on', off: 'off',
    hint: 'Hint', hintFailed: 'The hint did not load. Tap Hint again.',
    dir: { left: 'Left', right: 'Right', up: 'Up', down: 'Down' },
    hintSay: dir => `Hint: slide ${dir.toLowerCase()}.`,
    week: 'Creation week', journal: 'Creation journal', unknown: 'Not yet revealed',
    newest: 'Just revealed', reading: 'Reading', readVerse: 'Read in the Bible (Vietnamese)',
    how: 'How to play',
    how1: 'Swipe on the board, or use the arrow keys / W A S D, to slide the tiles.',
    how2: 'Two matching tiles reveal the next work of creation, from the Deep to the Sabbath.',
    how3: 'Every seventh move is a rest: no new tile appears.',
    how4: 'Z: undo (3 per game). R: restart. M: sound on or off.',
    board: '4 by 4 board', row: 'row', col: 'column',
    newGameQ: 'Start again from the beginning?', newGameBody: 'This game will be lost. Your best score is kept.',
    cancel: 'Cancel', newGame: 'New game',
    wonEyebrow: 'The seventh day', wonTitle: 'You reached the Sabbath!',
    wonBody: 'Creation is complete. Keep playing to reach the Garden of Eden and beyond.',
    keep: 'Keep playing',
    overEyebrow: 'No moves left', overTitle: 'The board is full',
    overBody: (name, score) => `You reached “${name}” with ${score} points.`,
    made: (name, pts) => `${name} revealed, plus ${pts} points.`,
    undone: 'One move undone.', restarted: 'New game.',
  },
};
