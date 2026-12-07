/**
 * Налаштований екземпляр Joi з українськими повідомленнями про помилки
 * та типом csvArray для параметрів рядка запиту виду ?tags=web,http.
 * @module common/joi
 */
import BaseJoi from 'joi';

export const Joi = BaseJoi.extend((joi) => ({
  type: 'csvArray',
  base: joi.array(),
  coerce: {
    from: 'string',
    method(value) {
      return {
        value: value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      };
    },
  },
}));

/** Українські шаблони повідомлень Joi (мітка поля підставляється через {#label}). */
export const UK_MESSAGES = {
  'any.required': 'Поле «{#label}» є обов’язковим',
  'any.only': 'Поле «{#label}» має недопустиме значення',
  'any.invalid': 'Поле «{#label}» має недопустиме значення',
  'string.base': 'Поле «{#label}» має бути рядком',
  'string.empty': 'Поле «{#label}» не може бути порожнім',
  'string.min': 'Поле «{#label}» має містити щонайменше {#limit} символів',
  'string.max': 'Поле «{#label}» має містити не більше {#limit} символів',
  'string.email': 'Некоректний формат електронної пошти',
  'string.uri': 'Поле «{#label}» має бути коректною URL-адресою',
  'string.uriCustomScheme': 'Поле «{#label}» має починатися з http:// або https://',
  'string.pattern.base': 'Поле «{#label}» має неприпустимий формат',
  'number.base': 'Поле «{#label}» має бути числом',
  'number.integer': 'Поле «{#label}» має бути цілим числом',
  'number.positive': 'Поле «{#label}» має бути додатним числом',
  'number.min': 'Значення поля «{#label}» має бути не меншим за {#limit}',
  'number.max': 'Значення поля «{#label}» має бути не більшим за {#limit}',
  'array.base': 'Поле «{#label}» має бути списком',
  'array.max': 'Поле «{#label}» може містити не більше {#limit} елементів',
  'array.min': 'Поле «{#label}» має містити щонайменше {#limit} елементи',
  'array.unique': 'Поле «{#label}» містить повторювані значення',
  'boolean.base': 'Поле «{#label}» має бути логічним значенням',
  'date.base': 'Поле «{#label}» має бути коректною датою',
  'date.format': 'Поле «{#label}» має бути датою у форматі РРРР-ММ-ДД',
  'object.unknown': 'Поле «{#label}» не підтримується',
  'object.base': 'Тіло запиту має бути об’єктом JSON',
};

/** Спільні схеми параметрів. */
export const idParams = Joi.object({
  id: Joi.number().integer().positive().required().label('Ідентифікатор'),
});

export const paginationQuery = {
  page: Joi.number().integer().min(1).default(1).label('Сторінка'),
  limit: Joi.number().integer().min(1).max(50).default(20).label('Кількість на сторінці'),
};
