/**
 * Схеми валідації запитів модуля автентифікації.
 * Обмеження беруться зі спільного пакета, тож збігаються з клієнтською валідацією.
 * @module auth/schemas
 */
import { LIMITS } from '@registry/shared';
import { Joi } from '../../common/joi.js';

// Перелік доменних зон IANA не перевіряється, щоб приймати й корпоративні/локальні домени
export const email = Joi.string()
  .trim()
  .lowercase()
  .email({ tlds: { allow: false } })
  .max(LIMITS.EMAIL_MAX)
  .label('Електронна пошта');

export const password = Joi.string()
  .min(LIMITS.PASSWORD_MIN)
  .max(LIMITS.PASSWORD_MAX)
  .pattern(/[A-Za-zА-Яа-яІіЇїЄєҐґ]/, 'letter')
  .pattern(/\d/, 'digit')
  .messages({ 'string.pattern.name': 'Пароль має містити хоча б одну літеру та одну цифру' })
  .label('Пароль');

export const registerSchema = Joi.object({
  email: email.required(),
  displayName: Joi.string()
    .trim()
    .min(LIMITS.DISPLAY_NAME_MIN)
    .max(LIMITS.DISPLAY_NAME_MAX)
    .required()
    .label('Відображуване ім’я'),
  password: password.required(),
  acceptTerms: Joi.boolean()
    .valid(true)
    .required()
    .messages({ 'any.only': 'Необхідно погодитися з умовами сервісу' })
    .label('Згода з умовами'),
});

export const loginSchema = Joi.object({
  email: email.required(),
  password: Joi.string().max(LIMITS.PASSWORD_MAX).required().label('Пароль'),
  remember: Joi.boolean().default(false),
});

export const forgotPasswordSchema = Joi.object({ email: email.required() });

export const resetPasswordSchema = Joi.object({
  token: Joi.string().trim().max(200).required().label('Токен'),
  password: password.required(),
});
