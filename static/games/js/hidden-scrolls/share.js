/* The text a player shares. Marks and totals only: never an answer. */
import { MISS_MARK, TIERS } from './rarity.js';
import { scoreOf } from './state.js';

export const MAX_SCORE = 7 * TIERS.at(-1).points;
export const PAGE = 'phucam.tv/games/';

const LABELS = {
  vi: { title: 'Kho Báu Kinh Thánh', locale: 'vi-VN', points: 'điểm', streak: n => `🔥 ${n} ngày liên tiếp` },
  en: { title: 'Hidden Scrolls', locale: 'en-US', points: 'points', streak: n => `🔥 ${n}-day streak` },
};

export const formatNumber = (n, lang) => n.toLocaleString(LABELS[lang].locale);

export function shareText({ run, number, streak, lang = 'vi' }) {
  const l = LABELS[lang];
  return [
    `📜 ${l.title} #${number}`,
    run.answers.map(a => a.outcome === 'correct' ? TIERS[a.tier - 1].mark : MISS_MARK).join(' '),
    `${formatNumber(scoreOf(run), lang)} / ${formatNumber(run.q.length * TIERS.at(-1).points, lang)} ${l.points}`,
    streak > 0 ? l.streak(streak) : null,
    PAGE,
  ].filter(Boolean).join('\n');
}
