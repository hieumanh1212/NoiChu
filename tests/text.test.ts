import { describe, expect, it } from 'vitest';
import { checkPlay, composePlay, isValidSyllable, lastSyllable, splitPhrase, syllableKey } from '../shared/text';
import { STARTERS } from '../shared/starters';

describe('xử lý tiếng', () => {
  it('tách cụm, bỏ dấu câu, chữ thường', () => {
    expect(splitPhrase('  Trời   Mưa! ')).toEqual(['trời', 'mưa']);
    expect(lastSyllable('mưa rào')).toBe('rào');
  });

  it('nhận ra tiếng hợp lệ', () => {
    expect(isValidSyllable('nghiêng')).toBe(true);
    expect(isValidSyllable('đường')).toBe(true);
    expect(isValidSyllable('abc1')).toBe(false);
    expect(isValidSyllable('quáaaaaaa')).toBe(false);
  });

  it('không phụ thuộc vị trí đặt dấu', () => {
    expect(syllableKey('hoà', true)).toBe(syllableKey('hòa', true));
    expect(syllableKey('thuỷ', true)).toBe(syllableKey('thủy', true));
  });

  it('chế độ khớp dấu / không khớp dấu', () => {
    expect(syllableKey('mưa', true)).not.toBe(syllableKey('múa', true));
    expect(syllableKey('mưa', false)).toBe(syllableKey('múa', false));
    expect(syllableKey('đá', false)).toBe('da');
  });

  it('ghép tiếng đầu khi chỉ gõ 1 tiếng', () => {
    expect(composePlay('mưa', 'rào')).toBe('mưa rào');
    expect(composePlay('mưa', 'mưa rào')).toBe('mưa rào');
    expect(composePlay(null, 'trời mưa')).toBe('trời mưa');
  });

  it('cụm mở đầu ngẫu nhiên đều hợp lệ và không trùng', () => {
    for (const s of STARTERS) expect(checkPlay(s, null, new Set(), true), s).toMatchObject({ ok: true });
    expect(new Set(STARTERS).size).toBe(STARTERS.length);
  });
});

describe('checkPlay', () => {
  const used = new Set<string>();

  it('chữ đầu tiên chỉ cần đúng 2 tiếng', () => {
    expect(checkPlay('Trời mưa', null, used, true)).toEqual({ ok: true, phrase: 'trời mưa', key: 'trơi:f mưa' });
    expect(checkPlay('mưa', null, used, true).ok).toBe(false);
    expect(checkPlay('mưa rào to', null, used, true).ok).toBe(false);
  });

  it('phải bắt đầu bằng tiếng cuối của cụm trước', () => {
    expect(checkPlay('mưa rào', 'trời mưa', used, true).ok).toBe(true);
    const bad = checkPlay('rào chắn', 'trời mưa', used, true);
    expect(bad).toEqual({ ok: false, reason: 'Phải bắt đầu bằng "mưa".' });
  });

  it('khớp dấu nghiêm ngặt hoặc nới lỏng', () => {
    expect(checkPlay('múa lân', 'trời mưa', used, true).ok).toBe(false);
    expect(checkPlay('múa lân', 'trời mưa', used, false).ok).toBe(true);
  });

  it('kiểm tra nghĩa: không có trong từ điển thì được nhờ duyệt', () => {
    const isWord = (syls: string[]) => syls.join(' ') === 'mưa rào';
    expect(checkPlay('mưa rào', 'trời mưa', used, true, isWord).ok).toBe(true);
    expect(checkPlay('mưa phùn', 'trời mưa', used, true, isWord)).toEqual({
      ok: false, reason: '"mưa phùn" không có trong từ điển.', appeal: { phrase: 'mưa phùn', key: 'mưa phun:f' },
    });
    // Sai luật thì báo lỗi luật, không cho nhờ duyệt
    expect(checkPlay('rào phùn', 'trời mưa', used, true, isWord)).not.toHaveProperty('appeal');
  });

  it('không cho dùng lại cụm đã có', () => {
    const r = checkPlay('mưa rào', 'trời mưa', new Set(['mưa rao:f']), true);
    expect(r).toEqual({ ok: false, reason: '"mưa rào" đã được dùng trong ván này.' });
  });
});
