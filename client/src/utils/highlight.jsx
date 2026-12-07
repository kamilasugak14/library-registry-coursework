/**
 * Підсвічування слів пошукового запиту в тексті результатів.
 * @module utils/highlight
 */

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Розбиває текст на фрагменти, позначаючи збіги з термінами запиту.
 * @param {string} text
 * @param {string} query
 * @returns {{text: string, match: boolean}[]}
 */
export function splitByQuery(text, query) {
  const terms = (query ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!text || !terms.length) return [{ text: text ?? '', match: false }];
  const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'giu');
  return text
    .split(pattern)
    .filter(Boolean)
    .map((part) => ({ text: part, match: terms.includes(part.toLowerCase()) }));
}

/**
 * Компонент, що виділяє терміни запиту тегом mark.
 * @param {{text: string, query?: string}} props
 */
export function Highlight({ text, query }) {
  return splitByQuery(text, query).map((part, index) =>
    part.match ? (
      // eslint-disable-next-line react/no-array-index-key
      <mark key={index}>{part.text}</mark>
    ) : (
      // eslint-disable-next-line react/no-array-index-key
      <span key={index}>{part.text}</span>
    ),
  );
}
