import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateEmail,
  validatePassword,
  validateDisplayName,
  passwordStrength,
  validateRepositoryUrl,
  validateLibrary,
  validateReview,
  normalizeTag,
} from '../src/validation.js';

const validLibrary = {
  name: 'Express',
  packageName: 'express',
  version: '4.21.2',
  ecosystemId: 1,
  license: 'MIT',
  repositoryUrl: 'https://github.com/expressjs/express',
  description: 'Мінімалістичний веб-фреймворк для Node.js',
  tags: ['web', 'http'],
};

describe('validateEmail', () => {
  it('приймає коректну адресу', () => {
    assert.equal(validateEmail('user@example.com'), null);
  });

  it('відхиляє порожнє значення та адресу без домену', () => {
    assert.equal(validateEmail(''), 'Вкажіть електронну пошту');
    assert.match(validateEmail('user@localhost'), /формат/);
  });
});

describe('validatePassword', () => {
  it('вимагає літеру та цифру', () => {
    assert.match(validatePassword('onlyletters'), /літеру та одну цифру/);
    assert.match(validatePassword('12345678'), /літеру та одну цифру/);
    assert.equal(validatePassword('secret123'), null);
  });

  it('перевіряє межі довжини', () => {
    assert.match(validatePassword('a1'), /щонайменше 8/);
    assert.match(validatePassword(`a1${'x'.repeat(70)}`), /Не більше 64/);
  });
});

describe('validateDisplayName', () => {
  it('обмежує довжину імені', () => {
    assert.match(validateDisplayName('A'), /щонайменше 2/);
    assert.equal(validateDisplayName('Каміла'), null);
  });
});

describe('passwordStrength', () => {
  it('нараховує бали за кожен критерій', () => {
    assert.equal(passwordStrength(''), 0);
    assert.equal(passwordStrength('abcdefgh'), 1);
    assert.equal(passwordStrength('abcdefg1'), 2);
    assert.equal(passwordStrength('abcdef1!'), 3);
    assert.equal(passwordStrength('Abcdef1!'), 4);
  });
});

describe('validateRepositoryUrl', () => {
  it('вимагає протокол https', () => {
    assert.match(validateRepositoryUrl('github.com/a/b'), /https:\/\//);
    assert.equal(validateRepositoryUrl('https://github.com/a/b'), null);
  });

  it('відхиляє адресу без доменної зони', () => {
    assert.match(validateRepositoryUrl('https://localhost/repo'), /Некоректна/);
  });
});

describe('validateLibrary', () => {
  it('не повертає помилок для коректних даних', () => {
    assert.deepEqual(validateLibrary(validLibrary), {});
  });

  it('повертає помилки за кожним некоректним полем', () => {
    const errors = validateLibrary({
      ...validLibrary,
      name: '',
      version: 'latest',
      license: 'WTFPL',
      description: 'коротко',
      tags: Array.from({ length: 9 }, (_, i) => `t${i}`),
    });
    assert.deepEqual(Object.keys(errors).sort(), ['description', 'license', 'name', 'tags', 'version']);
  });
});

describe('validateReview', () => {
  it('перевіряє діапазон оцінки та довжину тексту', () => {
    assert.deepEqual(validateReview({ rating: 5, text: 'Чудово' }), {});
    assert.ok(validateReview({ rating: 0 }).rating);
    assert.ok(validateReview({ rating: 3, text: 'x'.repeat(1001) }).text);
  });
});

describe('normalizeTag', () => {
  it('приводить тег до єдиного вигляду', () => {
    assert.equal(normalizeTag('  Machine Learning '), 'machine-learning');
  });
});
