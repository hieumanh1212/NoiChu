import { phraseKey, splitPhrase } from '../../shared/text';
import { DICT_DATA } from './dict-data';
import { EXTRA_WORDS } from './extra-words';

let keys: Set<string> | null = null;

function load(): Set<string> {
  const set = new Set<string>();
  const add = (w: string) => {
    const syls = splitPhrase(w);
    if (syls.length === 2) set.add(phraseKey(syls, true));
  };
  DICT_DATA.split('\n').forEach(add);
  EXTRA_WORDS.split(',').forEach(add);
  return set;
}

/** Cụm 2 tiếng có trong từ điển không. Không phân biệt kiểu bỏ dấu ("hoà" = "hòa"). */
export function inDictionary(syllables: string[]): boolean {
  keys ??= load();
  return keys.has(phraseKey(syllables, true));
}
