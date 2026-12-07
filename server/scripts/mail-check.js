/**
 * Перевірка налаштувань пошти без запуску всього застосунку.
 * Бере параметри SMTP з .env, з'єднується з поштовим сервером і надсилає тестовий лист.
 * Запуск з кореня проєкту:  npm run mail:check -- адреса@gmail.com
 *
 * Читає server/.env (локальний запуск), а потім кореневий .env (запуск у Docker).
 * Нічого в базі даних не змінює. Код завершення завжди 0, щоб npm не додавав до
 * виводу власних повідомлень про помилку: результат видно з тексту.
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import { loadConfig } from '../src/config/index.js';

const here = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(here, '..', '.env') });
dotenv.config({ path: join(here, '..', '..', '.env') });

/* eslint-disable no-console */

const HINTS = {
  EAUTH:
    'Сервер не прийняв логін або пароль. SMTP_USER має бути повною адресою Gmail, ' +
    'а SMTP_PASSWORD – паролем застосунку з 16 літер (не звичайним паролем від пошти).',
  ESOCKET: 'Не вдалося встановити захищене з’єднання. Для Gmail вкажіть SMTP_PORT=465 і SMTP_SECURE=true.',
  ECONNECTION: 'Сервер недоступний. Перевірте SMTP_HOST=smtp.gmail.com і підключення до інтернету.',
  ETIMEDOUT: 'Сервер не відповів вчасно. Перевірте підключення до інтернету та SMTP_PORT.',
  EDNS: 'Не знайдено сервер з такою назвою. Перевірте SMTP_HOST=smtp.gmail.com.',
};

async function main() {
  const { mail } = loadConfig();
  const to = process.argv[2] || mail.user;

  if (!mail.host) {
    console.log('SMTP_HOST не задано: застосунок працює в режимі розробки, листи лише записуються в журнал.');
    console.log('Заповніть розділ «Пошта» у файлі .env і запустіть перевірку ще раз.');
    return;
  }
  if (!to) {
    console.log('Вкажіть адресу для тестового листа: npm run mail:check -- адреса@gmail.com');
    return;
  }
  if (/\s/.test(mail.password)) {
    console.log('Увага: у SMTP_PASSWORD є пробіли. Пароль застосунку Google вводиться разом, без пробілів.');
  }

  console.log(`Сервер: ${mail.host}:${mail.port} (secure=${mail.secure}), користувач: ${mail.user || '–'}`);
  const transport = nodemailer.createTransport({
    host: mail.host,
    port: mail.port,
    secure: mail.secure,
    auth: mail.user ? { user: mail.user, pass: mail.password } : undefined,
  });

  try {
    await transport.verify();
    console.log('З’єднання та вхід успішні.');
    await transport.sendMail({
      from: mail.from,
      to,
      subject: 'Перевірка пошти – Реєстр програмних бібліотек',
      text: 'Цей лист надіслано командою перевірки пошти. Якщо ви його бачите, пошту налаштовано правильно.',
    });
    console.log(`Тестовий лист надіслано на ${to}. Перевірте вхідні (і папку «Спам»).`);
  } catch (error) {
    console.log(`Помилка: ${error.message}`);
    if (HINTS[error.code]) console.log(`Підказка: ${HINTS[error.code]}`);
  }
}

main();
