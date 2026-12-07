/**
 * Надсилання транзакційних листів через SMTP (бібліотека nodemailer).
 * Якщо SMTP_HOST не задано (середовище розробки), листи не відправляються,
 * а лише записуються в журнал – це дозволяє працювати без поштового сервера.
 * Помилки відправлення логуються, але не переривають основну операцію.
 * @module integrations/MailClient
 */
import nodemailer from 'nodemailer';

export class MailClient {
  /**
   * @param {object} options
   * @param {object} options.mailConfig секція mail конфігурації
   * @param {import('winston').Logger} options.logger
   * @param {{sendMail: Function}} [options.transport] власний транспорт (для тестів)
   */
  constructor({ mailConfig, logger, transport }) {
    this.from = mailConfig.from;
    this.logger = logger;
    this.devMode = !transport && !mailConfig.host;
    this.transport =
      transport ??
      (mailConfig.host
        ? nodemailer.createTransport({
            host: mailConfig.host,
            port: mailConfig.port,
            secure: mailConfig.secure,
            auth: mailConfig.user ? { user: mailConfig.user, pass: mailConfig.password } : undefined,
          })
        : nodemailer.createTransport({ jsonTransport: true }));
  }

  /**
   * Надсилає лист.
   * @param {{to: string, subject: string, text: string}} message
   * @returns {Promise<boolean>} true, якщо лист прийнято транспортом
   */
  async send({ to, subject, text }) {
    try {
      await this.transport.sendMail({ from: this.from, to, subject, text });
      if (this.devMode) this.logger.info('Лист (режим розробки, не надіслано)', { to, subject });
      return true;
    } catch (error) {
      this.logger.error('Не вдалося надіслати лист', { to, subject, message: error.message });
      return false;
    }
  }
}
