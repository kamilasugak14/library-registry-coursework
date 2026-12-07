/**
 * Схеми валідації запитів каталогу бібліотек.
 * @module libraries/schemas
 */
import { LICENSES, LIMITS, PACKAGE_NAME_PATTERN, SORT_OPTIONS, VERSION_PATTERN } from '@registry/shared';
import { Joi, paginationQuery } from '../../common/joi.js';

export const libraryBodySchema = Joi.object({
  name: Joi.string().trim().max(LIMITS.LIBRARY_NAME_MAX).required().label('Назва'),
  packageName: Joi.string()
    .trim()
    .max(LIMITS.PACKAGE_NAME_MAX)
    .pattern(PACKAGE_NAME_PATTERN)
    .allow('')
    .label('Назва пакета'),
  version: Joi.string()
    .trim()
    .max(LIMITS.VERSION_MAX)
    .pattern(VERSION_PATTERN)
    .required()
    .messages({ 'string.pattern.base': 'Версія має бути у форматі 1.2.3' })
    .label('Версія'),
  ecosystemId: Joi.number().integer().positive().required().label('Мова програмування'),
  license: Joi.string()
    .valid(...LICENSES)
    .required()
    .label('Ліцензія'),
  repositoryUrl: Joi.string()
    .trim()
    .max(LIMITS.URL_MAX)
    .uri({ scheme: ['http', 'https'] })
    .required()
    .label('URL репозиторію'),
  description: Joi.string()
    .trim()
    .min(LIMITS.DESCRIPTION_MIN)
    .max(LIMITS.DESCRIPTION_MAX)
    .required()
    .label('Опис'),
  tags: Joi.array()
    .items(Joi.string().trim().lowercase().max(LIMITS.TAG_MAX))
    .max(LIMITS.TAGS_MAX)
    .unique()
    .default([])
    .label('Теги'),
});

export const searchQuerySchema = Joi.object({
  q: Joi.string().trim().max(100).allow('').label('Пошуковий запит'),
  ecosystem: Joi.csvArray().items(Joi.number().integer().positive()).max(20).label('Мова'),
  license: Joi.csvArray()
    .items(Joi.string().valid(...LICENSES))
    .max(LICENSES.length)
    .label('Ліцензія'),
  tags: Joi.csvArray().items(Joi.string().trim().lowercase().max(LIMITS.TAG_MAX)).max(10).label('Теги'),
  minRating: Joi.number().min(0).max(5).label('Мінімальний рейтинг'),
  sort: Joi.string()
    .valid(...Object.values(SORT_OPTIONS))
    .label('Сортування'),
  ...paginationQuery,
});

export const facetsQuerySchema = Joi.object({
  q: Joi.string().trim().max(100).allow('').label('Пошуковий запит'),
});

export const compareQuerySchema = Joi.object({
  ids: Joi.csvArray()
    .items(Joi.number().integer().positive())
    .min(LIMITS.COMPARE_MIN)
    .max(LIMITS.COMPARE_MAX)
    .unique()
    .required()
    .messages({
      'array.min': 'Оберіть щонайменше дві бібліотеки для порівняння',
      'array.max': 'Можна порівнювати до трьох бібліотек одночасно',
    })
    .label('Бібліотеки'),
});

export const myLibrariesQuerySchema = Joi.object({
  status: Joi.string().valid('pending', 'published', 'rejected', 'archived').label('Статус'),
});
