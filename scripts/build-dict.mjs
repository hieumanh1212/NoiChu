// Tạo server/src/dict-data.ts từ danh sách từ Viet74K (chỉ lấy từ đúng 2 tiếng)
// Nguồn: https://github.com/duyet/vietnamese-wordlist (Hồ Ngọc Đức), giấy phép GPL-2.0
// Dùng: node scripts/build-dict.mjs <đường-dẫn-tới-Viet74K.txt>
import { readFileSync, writeFileSync } from 'node:fs';
import { isValidSyllable, splitPhrase } from '../shared/text.ts';

const src = process.argv[2];
if (!src) {
  console.error('Thiếu đường dẫn tới Viet74K.txt');
  process.exit(1);
}

const words = new Set();
for (const line of readFileSync(src, 'utf8').split(/\r?\n/)) {
  const syls = splitPhrase(line);
  if (line.trim().split(/\s+/).length === 2 && syls.length === 2 && syls.every(isValidSyllable)) {
    words.add(syls.join(' '));
  }
}

const sorted = [...words].sort((a, b) => a.localeCompare(b, 'vi'));
const out = `// File sinh tự động bởi scripts/build-dict.mjs — đừng sửa tay. Thêm từ ở server/src/extra-words.ts
// Nguồn: Viet74K — https://github.com/duyet/vietnamese-wordlist (Hồ Ngọc Đức), giấy phép GPL-2.0
// ${sorted.length} từ 2 tiếng, mỗi từ một dòng
export const DICT_DATA = ${JSON.stringify(sorted.join('\n'))};
`;
writeFileSync(new URL('../server/src/dict-data.ts', import.meta.url), out);
console.log(`Đã ghi ${sorted.length} từ vào server/src/dict-data.ts`);
