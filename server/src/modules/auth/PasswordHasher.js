/**
 * Хешування паролів алгоритмом bcrypt (реалізація bcryptjs).
 * Сіль генерується автоматично для кожного пароля та зберігається всередині хешу.
 * @module auth/PasswordHasher
 */
import bcrypt from 'bcryptjs';

export class PasswordHasher {
  /** @param {number} rounds коефіцієнт складності (cost), за замовчуванням 10 */
  constructor(rounds = 10) {
    this.rounds = rounds;
    this.dummyHash = null;
  }

  /** @param {string} password */
  hash(password) {
    return bcrypt.hash(password, this.rounds);
  }

  /**
   * @param {string} password
   * @param {string} hash
   * @returns {Promise<boolean>}
   */
  compare(password, hash) {
    return bcrypt.compare(password, hash);
  }

  /**
   * Хеш-заглушка для випадку, коли користувача не знайдено. Порівняння з нею займає
   * той самий час, що й зі справжнім хешем, тому за часом відповіді неможливо
   * визначити, чи зареєстровано e-mail (захист від timing-атак).
   */
  async getDummyHash() {
    if (!this.dummyHash) this.dummyHash = await bcrypt.hash('timing-attack-protection', this.rounds);
    return this.dummyHash;
  }
}
