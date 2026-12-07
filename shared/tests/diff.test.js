import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { diffWords, compareFields, tokenize } from '../src/diff.js';

/** Відновлює текст із сегментів заданих типів. */
const restore = (segments, types) =>
  segments
    .filter((s) => types.includes(s.type))
    .map((s) => s.value)
    .join('');

describe('tokenize', () => {
  it('зберігає пробіли окремими токенами', () => {
    assert.deepEqual(tokenize('a  b'), ['a', '  ', 'b']);
    assert.deepEqual(tokenize(''), []);
  });
});

describe('diffWords', () => {
  it('для однакових текстів повертає один сегмент equal', () => {
    assert.deepEqual(diffWords('швидкий HTTP клієнт', 'швидкий HTTP клієнт'), [
      { type: 'equal', value: 'швидкий HTTP клієнт' },
    ]);
  });

  it('виявляє додані та видалені слова', () => {
    const segments = diffWords('легкий HTTP клієнт', 'легкий і швидкий HTTP клієнт');
    assert.ok(segments.some((s) => s.type === 'added' && s.value.includes('швидкий')));
    assert.ok(!segments.some((s) => s.type === 'removed'));
  });

  it('дозволяє відновити обидві версії тексту без втрат', () => {
    const before = 'Бібліотека для роботи з датами у JavaScript';
    const after = 'Сучасна бібліотека для роботи з датами та часом у JavaScript і TypeScript';
    const segments = diffWords(before, after);
    assert.equal(restore(segments, ['equal', 'removed']), before);
    assert.equal(restore(segments, ['equal', 'added']), after);
  });

  it('коректно обробляє порожні рядки', () => {
    assert.deepEqual(diffWords('', 'новий текст'), [{ type: 'added', value: 'новий текст' }]);
    assert.deepEqual(diffWords('старий', ''), [{ type: 'removed', value: 'старий' }]);
  });
});

describe('compareFields', () => {
  it('повертає лише змінені поля', () => {
    const current = { name: 'axios', version: '1.6.0', tags: ['http', 'client'] };
    const proposed = { name: 'axios', version: '1.7.9', tags: ['client', 'http'] };
    assert.deepEqual(compareFields(current, proposed), [
      { field: 'version', before: '1.6.0', after: '1.7.9' },
    ]);
  });

  it('ігнорує поля, відсутні у запропонованих змінах', () => {
    assert.deepEqual(compareFields({ name: 'a', version: '1.0.0' }, {}), []);
  });
});
