import { describe, expect, it } from 'vitest';
import { inDictionary } from '../server/src/dictionary';
import { splitPhrase } from '../shared/text';
import { STARTERS } from '../shared/starters';

const has = (w: string) => inDictionary(splitPhrase(w));

describe('từ điển', () => {
  it('có các từ thông dụng, cả kiểu bỏ dấu cũ và mới', () => {
    for (const w of ['trời mưa', 'mưa rào', 'rào chắn', 'chắn gió', 'hoà bình', 'hòa bình', 'Thủy Thủ', 'trà sữa', 'máy bay']) {
      expect(has(w), w).toBe(true);
    }
  });

  it('không có chữ vô nghĩa', () => {
    for (const w of ['mưa xyz', 'trời bàn', 'gió ghế', 'abc def']) expect(has(w), w).toBe(false);
  });

  it('mọi cụm mở đầu ngẫu nhiên đều có trong từ điển', () => {
    expect(STARTERS.filter((s) => !has(s))).toEqual([]);
  });
});
