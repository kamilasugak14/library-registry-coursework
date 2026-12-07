import { describe, expect, it } from 'vitest';
import { normalizeError, toQuery } from '../src/api/http.js';
import { pageRange } from '../src/components/Pagination.jsx';
import { countLabel, formatDuration, formatRating, initials, plural } from '../src/utils/format.js';
import { splitByQuery } from '../src/utils/highlight.jsx';

describe('format', () => {
  it('підбирає українську форму множини', () => {
    const forms = ['відгук', 'відгуки', 'відгуків'];
    expect(plural(1, forms)).toBe('відгук');
    expect(plural(3, forms)).toBe('відгуки');
    expect(plural(5, forms)).toBe('відгуків');
    expect(plural(11, forms)).toBe('відгуків');
    expect(plural(21, forms)).toBe('відгук');
    expect(plural(112, forms)).toBe('відгуків');
    expect(countLabel(22, forms)).toBe('22 відгуки');
  });

  it('форматує рейтинг, тривалість та ініціали', () => {
    expect(formatRating(4.75)).toBe('4,8');
    expect(formatRating(undefined)).toBe('0,0');
    expect(formatDuration(90061)).toBe('1 д 1 год');
    expect(formatDuration(3720)).toBe('1 год 2 хв');
    expect(formatDuration(300)).toBe('5 хв');
    expect(initials('Олена Коваль')).toBe('ОК');
    expect(initials('')).toBe('');
  });
});

describe('splitByQuery', () => {
  it('позначає збіги з термінами запиту без урахування регістру', () => {
    expect(splitByQuery('HTTP-клієнт для Node.js', 'http клієнт')).toEqual([
      { text: 'HTTP', match: true },
      { text: '-', match: false },
      { text: 'клієнт', match: true },
      { text: ' для Node.js', match: false },
    ]);
  });

  it('повертає текст без змін, якщо запиту немає', () => {
    expect(splitByQuery('React', '')).toEqual([{ text: 'React', match: false }]);
  });
});

describe('api/http', () => {
  it('перетворює масиви на рядки та відкидає порожні значення', () => {
    expect(toQuery({ q: '', tags: ['web', 'http'], ecosystem: [], page: 2, sort: undefined })).toEqual({
      tags: 'web,http',
      page: 2,
    });
  });

  it('приводить помилку сервера до єдиного вигляду', () => {
    const error = normalizeError({
      response: {
        status: 400,
        data: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Дані не пройшли перевірку',
            details: [
              { field: 'email', message: 'Некоректний формат' },
              { field: 'email', message: 'Друга помилка' },
            ],
          },
        },
      },
    });
    expect(error).toEqual({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Дані не пройшли перевірку',
      fieldErrors: { email: 'Некоректний формат' },
    });
  });

  it('розпізнає відсутність з’єднання з сервером', () => {
    expect(normalizeError({}).code).toBe('NETWORK_ERROR');
  });
});

describe('pageRange', () => {
  it('показує першу, останню та сусідні сторінки з пропусками', () => {
    expect(pageRange(1, 3)).toEqual([1, 2, 3]);
    expect(pageRange(5, 10)).toEqual([1, '…', 4, 5, 6, '…', 10]);
    expect(pageRange(10, 10)).toEqual([1, '…', 9, 10]);
  });
});
