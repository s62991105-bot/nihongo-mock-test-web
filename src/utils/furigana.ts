/**
 * Furigana markup parser.
 *
 * Supported syntax (can be typed directly in any question text field):
 *   1. Explicit:  {漢字|かんじ}      -> ruby base "漢字", reading "かんじ"
 *   2. Bracket:   漢字[かんじ]        -> the trailing run of kanji before "[" becomes the base
 *   3. Parenthesis: 漢字(かんじ) / 漢字（かんじ） -> reading in kana right after the kanji
 *   4. Escape:    \{  \[  \(  （  \\   -> literal {  [  (  （  \
 *
 * The parenthesis form is the one used by the built-in NAT exam data and the
 * CSV templates, e.g. 女(おんな)の人(ひと)は何(なに)を飲(の)みますか。
 * Only kana inside the parentheses is treated as a reading, so ordinary text
 * such as 問題1(7問) or （文章の文法） is left untouched.
 */

export type FuriganaSegment =
  | { kind: 'text'; text: string }
  | { kind: 'ruby'; base: string; reading: string };

const KANJI_RUN = /([\p{Script=Han}々〆ヵヶ]+)$/u;
const WORD_RUN = /([\p{Script=Han}々〆ヵヶ\u3041-\u3096\u30A1-\u30FA\u30FC]+)$/u;
const HAS_KANJI = /[\p{Script=Han}々〆ヵヶ]/u;
/** Reading must be kana only (hiragana, katakana, long vowel / iteration marks). */
const KANA_ONLY = /^[\p{Script=Hiragana}\p{Script=Katakana}ー・ヽヾゝゞ]+$/u;
const CLOSE_PARENS: Record<string, string[]> = {
  '(': [')', '）'],
  '（': ['）', ')'],
};

function isKana(ch: string | undefined): boolean {
  return !!ch && /[\u3041-\u3096\u30A1-\u30FA\u30FC]/.test(ch);
}

/**
 * Finds the base word that ends at the current position and aligns the reading.
 * A pure kanji run is preferred (親友 -> 親友). When the word ends in okurigana
 * (友だち, 読み) the shared trailing kana stays outside the ruby and only the
 * kanji gets the reading: 友(とも)だち, 読(よ)み. Words that start with kana
 * (お知らせ) are left alone because their reading cannot be aligned reliably.
 */
function matchRubyBase(
  buffer: string,
  reading: string
): { base: string; reading: string; consume: number; suffix: string } | null {
  const kanji = buffer.match(KANJI_RUN);
  if (kanji) return { base: kanji[1], reading, consume: kanji[1].length, suffix: '' };

  const word = buffer.match(WORD_RUN);
  if (!word) return null;
  let base = word[1];
  if (base.length > 8 || !HAS_KANJI.test(base)) return null;
  if (!HAS_KANJI.test(base[0])) return null;

  let trim = 0;
  while (
    trim < base.length &&
    trim < reading.length &&
    isKana(base[base.length - 1 - trim]) &&
    base[base.length - 1 - trim] === reading[reading.length - 1 - trim]
  ) {
    trim += 1;
  }
  const consume = base.length;
  const suffix = trim > 0 ? base.slice(base.length - trim) : '';
  base = base.slice(0, base.length - trim);
  const alignedReading = reading.slice(0, reading.length - trim);
  if (
    !base ||
    !alignedReading ||
    !HAS_KANJI.test(base) ||
    !KANA_ONLY.test(alignedReading)
  ) {
    return null;
  }
  return { base, reading: alignedReading, consume, suffix };
}

export function parseFurigana(input: string | undefined | null): FuriganaSegment[] {
  const text = input ?? '';
  if (!text) return [];

  const segments: FuriganaSegment[] = [];
  let buffer = '';

  const flushText = () => {
    if (buffer) {
      segments.push({ kind: 'text', text: buffer });
      buffer = '';
    }
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    // Escape sequences
    if (ch === '\\' && i + 1 < text.length) {
      const next = text[i + 1];
      if (
        next === '{' ||
        next === '}' ||
        next === '[' ||
        next === ']' ||
        next === '(' ||
        next === '（' ||
        next === '\\'
      ) {
        buffer += next;
        i += 1;
        continue;
      }
    }

    // Explicit form: {base|reading}
    if (ch === '{') {
      const end = text.indexOf('}', i + 1);
      if (end !== -1) {
        const inside = text.slice(i + 1, end);
        const bar = inside.indexOf('|');
        if (bar > 0) {
          const base = inside.slice(0, bar).trim();
          const reading = inside.slice(bar + 1).trim();
          if (base && reading && !base.includes('\n') && !reading.includes('\n')) {
            flushText();
            segments.push({ kind: 'ruby', base, reading });
            i = end;
            continue;
          }
        }
      }
      buffer += ch;
      continue;
    }

    // Shortcut form: kanji-run[reading]
    if (ch === '[') {
      const close = text.indexOf(']', i + 1);
      const reading = close !== -1 ? text.slice(i + 1, close) : '';
      const matched =
        reading &&
        !reading.includes('\n') &&
        !reading.includes('[') &&
        !reading.includes(']')
          ? matchRubyBase(buffer, reading)
          : null;
      if (matched) {
        buffer = buffer.slice(0, buffer.length - matched.consume);
        flushText();
        segments.push({
          kind: 'ruby',
          base: matched.base,
          reading: matched.reading,
        });
        // Keep okurigana that follows the kanji (友[とも]だち -> 友 + だち).
        buffer = matched.suffix;
        i = close;
        continue;
      }
      buffer += ch;
      continue;
    }

    // Parenthesis form: kanji(かんじ) or kanji（かんじ）
    if (ch === '(' || ch === '（') {
      let close = -1;
      for (const closer of CLOSE_PARENS[ch]) {
        const at = text.indexOf(closer, i + 1);
        if (at !== -1 && (close === -1 || at < close)) close = at;
      }
      if (close !== -1) {
        const reading = text.slice(i + 1, close);
        const matched = KANA_ONLY.test(reading)
          ? matchRubyBase(buffer, reading)
          : null;
        if (matched) {
          buffer = buffer.slice(0, buffer.length - matched.consume);
          flushText();
          segments.push({
            kind: 'ruby',
            base: matched.base,
            reading: matched.reading,
          });
          // Keep okurigana that follows the kanji (友(とも)だち -> 友 + だち).
          buffer = matched.suffix;
          i = close;
          continue;
        }
      }
      buffer += ch;
      continue;
    }

    buffer += ch;
  }

  flushText();
  return segments;
}

/** Plain-text version (used for previews / exports). */
export function stripFurigana(input: string | undefined | null): string {
  return parseFurigana(input)
    .map((seg) => (seg.kind === 'ruby' ? seg.base : seg.text))
    .join('');
}
