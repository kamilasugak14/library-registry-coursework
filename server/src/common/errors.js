/**
 * Ієрархія прикладних помилок.
 * Сервіси кидають ці помилки, а централізований обробник (errorHandler)
 * перетворює їх на HTTP-відповідь єдиного формату:
 * { error: { code, message, details? } }
 * @module common/errors
 */

export class AppError extends Error {
  /**
   * @param {number} status HTTP-статус відповіді
   * @param {string} code машинний код помилки
   * @param {string} message повідомлення для користувача
   * @param {Array<{field: string, message: string}>} [details] помилки за полями
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message, details) {
    super(400, 'VALIDATION_ERROR', message ?? 'Дані не пройшли перевірку', details);
  }

  /** Зручний конструктор для помилки одного поля. */
  static field(field, message) {
    return new ValidationError(message, [{ field, message }]);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Потрібна авторизація') {
    super(401, 'UNAUTHORIZED', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Недостатньо прав для виконання дії') {
    super(403, 'FORBIDDEN', message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Ресурс не знайдено') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Конфлікт даних') {
    super(409, 'CONFLICT', message);
  }
}
