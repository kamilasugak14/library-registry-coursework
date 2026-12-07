/**
 * Видача та перевірка JSON Web Token (RFC 7519) з алгоритмом підпису HS256.
 * @module auth/TokenService
 */
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../../common/errors.js';

export class TokenService {
  /**
   * @param {{secret: string, expiresIn: string, rememberExpiresIn: string}} options
   */
  constructor({ secret, expiresIn, rememberExpiresIn }) {
    this.secret = secret;
    this.expiresIn = expiresIn;
    this.rememberExpiresIn = rememberExpiresIn;
  }

  /**
   * Видає токен доступу. Корисне навантаження містить ідентифікатор, роль
   * і версію токена користувача (tv) для можливості анулювання.
   * @param {{id: number, role: string, tokenVersion: number}} user
   * @param {{remember?: boolean}} [options] remember – сесія на 30 днів замість 24 годин
   * @returns {{token: string, expiresIn: string}}
   */
  issue(user, { remember = false } = {}) {
    const expiresIn = remember ? this.rememberExpiresIn : this.expiresIn;
    const token = jwt.sign({ sub: String(user.id), role: user.role, tv: user.tokenVersion }, this.secret, {
      expiresIn,
      algorithm: 'HS256',
    });
    return { token, expiresIn };
  }

  /**
   * Перевіряє токен доступу.
   * @param {string} token
   * @returns {{sub: number, role: string, tv: number}}
   * @throws {UnauthorizedError} якщо підпис недійсний або строк дії минув
   */
  verify(token) {
    let payload;
    try {
      payload = jwt.verify(token, this.secret, { algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedError('Недійсний або прострочений токен доступу');
    }
    // Службові токени (наприклад, для відписки) не можуть використовуватися для входу
    if (payload.purpose) throw new UnauthorizedError('Недійсний токен доступу');
    return { ...payload, sub: Number(payload.sub) };
  }

  /**
   * Видає службовий токен для одноразових посилань у листах.
   * @param {number} subject ідентифікатор користувача
   * @param {string} purpose призначення токена
   * @param {string} [expiresIn]
   */
  issuePurposeToken(subject, purpose, expiresIn = '365d') {
    return jwt.sign({ sub: String(subject), purpose }, this.secret, { expiresIn, algorithm: 'HS256' });
  }

  /**
   * Перевіряє службовий токен.
   * @param {string} token
   * @param {string} purpose очікуване призначення
   * @returns {number|null} ідентифікатор користувача або null
   */
  verifyPurposeToken(token, purpose) {
    try {
      const payload = jwt.verify(token, this.secret, { algorithms: ['HS256'] });
      return payload.purpose === purpose ? Number(payload.sub) : null;
    } catch {
      return null;
    }
  }
}
