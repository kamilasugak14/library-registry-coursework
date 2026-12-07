/**
 * Порівняння поточної та запропонованої версій запису бібліотеки.
 *
 * Для модерації змін адміністратору потрібно бачити, що саме змінив автор.
 * Порівняння виконується у два рівні:
 *  1) на рівні полів – які атрибути змінено (compareFields);
 *  2) на рівні слів для текстових полів – які фрагменти тексту додано чи видалено (diffWords).
 *
 * diffWords реалізує класичний алгоритм найдовшої спільної підпослідовності (LCS)
 * методом динамічного програмування. Для опису до 1000 символів (≈150–200 слів)
 * таблиця має порядку 4·10^4 клітинок, тож квадратична складність тут прийнятна.
 * @module shared/diff
 */
import { MODERATED_FIELDS } from './constants.js';

/**
 * Розбиває текст на токени: слова та пробільні проміжки зберігаються окремо,
 * щоб після об'єднання сегментів текст відновлювався без втрат.
 * @param {string} text
 * @returns {string[]}
 */
export function tokenize(text) {
  return (text ?? '').match(/\s+|[^\s]+/g) ?? [];
}

/**
 * Обчислює пословну різницю між двома текстами.
 * @param {string} before попередня версія тексту
 * @param {string} after нова версія тексту
 * @returns {{type: 'equal'|'added'|'removed', value: string}[]} список сегментів
 */
export function diffWords(before, after) {
  const a = tokenize(before);
  const b = tokenize(after);
  const n = a.length;
  const m = b.length;

  // lcs[i][j] – довжина LCS для суфіксів a[i..] та b[j..]
  const lcs = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const segments = [];
  const push = (type, value) => {
    const last = segments[segments.length - 1];
    // Сусідні сегменти одного типу зливаються, щоб зменшити кількість елементів у розмітці
    if (last && last.type === type) last.value += value;
    else segments.push({ type, value });
  };

  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push('equal', a[i]);
      i += 1;
      j += 1;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      push('removed', a[i]);
      i += 1;
    } else {
      push('added', b[j]);
      j += 1;
    }
  }
  while (i < n) {
    push('removed', a[i]);
    i += 1;
  }
  while (j < m) {
    push('added', b[j]);
    j += 1;
  }
  return segments;
}

/**
 * Нормалізує значення поля для порівняння (масиви тегів порівнюються як множини).
 * @param {unknown} value
 * @returns {string}
 */
function normalizeValue(value) {
  if (Array.isArray(value)) return [...value].map(String).sort().join(', ');
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

/**
 * Визначає перелік змінених полів між поточним записом і запропонованими змінами.
 * Поля, відсутні у proposed, вважаються незмінними.
 * @param {Record<string, unknown>} current поточні значення
 * @param {Record<string, unknown>} proposed запропоновані значення
 * @param {string[]} [fields] поля для порівняння
 * @returns {{field: string, before: unknown, after: unknown}[]}
 */
export function compareFields(current, proposed, fields = MODERATED_FIELDS) {
  return fields
    .filter((field) => Object.prototype.hasOwnProperty.call(proposed, field))
    .filter((field) => normalizeValue(current[field]) !== normalizeValue(proposed[field]))
    .map((field) => ({ field, before: current[field] ?? null, after: proposed[field] }));
}
