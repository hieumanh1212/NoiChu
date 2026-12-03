// Xử lý chữ tiếng Việt cho game Nối Chữ

/** Dấu thanh (dạng tổ hợp sau NFD) → ký hiệu kiểu Telex */
const TONE_MARKS: Record<string, string> = {
  '̀': 'f', // huyền
  '́': 's', // sắc
  '̃': 'x', // ngã
  '̉': 'r', // hỏi
  '̣': 'j', // nặng
};

/** Chữ cái tiếng Việt sau khi đã bỏ dấu thanh */
const BASE_RE = /^[a-zđâăêôơư]{1,7}$/;

interface Syllable {
  /** Phần chữ (giữ dấu mũ/móc, bỏ dấu thanh), dạng NFC */
  base: string;
  tone: string;
  toneCount: number;
}

function parseSyllable(syl: string): Syllable {
  let base = '';
  let tone = '';
  let toneCount = 0;
  for (const ch of syl.normalize('NFD').toLowerCase()) {
    const mark = TONE_MARKS[ch];
    if (mark) {
      tone = mark;
      toneCount++;
    } else {
      base += ch;
    }
  }
  return { base: base.normalize('NFC'), tone, toneCount };
}

export function isValidSyllable(syl: string): boolean {
  const s = parseSyllable(syl);
  return s.toneCount <= 1 && BASE_RE.test(s.base);
}

/** Bỏ hết dấu: "mưa" → "mua" */
function stripAll(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
}

/**
 * Khóa so sánh một tiếng. Không phụ thuộc vị trí đặt dấu ("hoà" = "hòa").
 * strict = false → bỏ cả dấu mũ/móc ("mưa" = "mua" = "múa").
 */
export function syllableKey(syl: string, strict: boolean): string {
  const s = parseSyllable(syl);
  if (!strict) return stripAll(s.base);
  return s.tone ? `${s.base}:${s.tone}` : s.base;
}

/** Tách cụm từ thành các tiếng, chuẩn hóa NFC + chữ thường, bỏ dấu câu */
export function splitPhrase(text: string): string[] {
  return String(text ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[.,!?;:"'“”‘’…()\-_]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

export function lastSyllable(phrase: string): string {
  const parts = splitPhrase(phrase);
  return parts[parts.length - 1] ?? '';
}

export function phraseKey(syllables: string[], strict: boolean): string {
  return syllables.map((s) => syllableKey(s, strict)).join(' ');
}

export const PHRASE_SIZE = 2;

export type PlayCheck =
  | { ok: true; phrase: string; key: string }
  /** appeal: chữ đúng luật nhưng không có trong từ điển → có thể nhờ đối thủ duyệt */
  | { ok: false; reason: string; appeal?: { phrase: string; key: string } };

/**
 * Kiểm tra một lượt nối.
 * @param prev cụm từ trước đó (null nếu đây là chữ mở đầu)
 * @param used khóa các cụm đã dùng trong ván (theo phraseKey)
 * @param isWord kiểm tra cụm có nghĩa (từ điển); bỏ trống = không kiểm tra
 */
export function checkPlay(
  text: string,
  prev: string | null,
  used: Set<string>,
  strict: boolean,
  isWord?: (syllables: string[]) => boolean,
): PlayCheck {
  const r = checkRules(text, prev, used, strict);
  if (!r.ok || !isWord || isWord(splitPhrase(r.phrase))) return r;
  return { ok: false, reason: `"${r.phrase}" không có trong từ điển.`, appeal: { phrase: r.phrase, key: r.key } };
}

/** Kiểm tra luật nối (số tiếng, chữ cái, tiếng nối, trùng lặp) — chưa xét nghĩa */
function checkRules(text: string, prev: string | null, used: Set<string>, strict: boolean): PlayCheck {
  const syls = splitPhrase(text);
  if (syls.length !== PHRASE_SIZE) return { ok: false, reason: 'Phải gồm đúng 2 tiếng, ví dụ "mưa rào".' };
  if (!syls.every(isValidSyllable)) return { ok: false, reason: 'Chữ không hợp lệ, chỉ dùng chữ cái tiếng Việt.' };
  const need = prev ? lastSyllable(prev) : null;
  if (need && syllableKey(syls[0], strict) !== syllableKey(need, strict)) {
    return { ok: false, reason: `Phải bắt đầu bằng "${need}".` };
  }
  const phrase = syls.join(' ');
  const key = phraseKey(syls, strict);
  if (used.has(key)) return { ok: false, reason: `"${phrase}" đã được dùng trong ván này.` };
  return { ok: true, phrase, key };
}

/**
 * Ghép chữ người chơi gõ với tiếng bắt buộc ở đầu.
 * Gõ 1 tiếng ("rào") → "mưa rào"; gõ đủ cụm ("mưa rào") → giữ nguyên.
 */
export function composePlay(prefix: string | null, input: string): string {
  const words = splitPhrase(input);
  if (!prefix || words.length !== 1) return input.trim();
  return `${prefix} ${words[0]}`;
}
