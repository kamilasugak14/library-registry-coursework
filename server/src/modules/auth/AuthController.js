/**
 * HTTP-обробники модуля автентифікації та опис маршрутів.
 * @module auth/AuthController
 */
import { actorOf } from '../../common/http.js';
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from './auth.schemas.js';

const TAG = 'Автентифікація';

export class AuthController {
  /** @param {import('./AuthManager.js').AuthManager} authManager */
  constructor(authManager) {
    this.auth = authManager;
  }

  register = async (req, res) => {
    const user = await this.auth.register(actorOf(req), req.body);
    res.status(201).json({ user, message: 'Реєстрацію завершено. Тепер ви можете увійти' });
  };

  login = async (req, res) => {
    res.json(await this.auth.login(actorOf(req), req.body));
  };

  logout = async (req, res) => {
    await this.auth.logout(actorOf(req));
    res.status(204).end();
  };

  forgotPassword = async (req, res) => {
    await this.auth.requestPasswordReset(actorOf(req), req.body);
    res.json({
      message: 'Якщо обліковий запис із цією адресою існує, ми надіслали на неї посилання для відновлення',
    });
  };

  resetPassword = async (req, res) => {
    await this.auth.resetPassword(actorOf(req), req.body);
    res.json({ message: 'Пароль змінено. Увійдіть з новим паролем' });
  };

  /** @returns {import('../../gateway/buildRouter.js').RouteDefinition[]} */
  routes() {
    return [
      {
        method: 'post',
        path: '/auth/register',
        tag: TAG,
        summary: 'Реєстрація нового користувача',
        rateLimit: 'auth',
        validate: { body: registerSchema },
        responses: { 201: 'Користувача зареєстровано', 409: 'E-mail уже зайнятий' },
        handler: this.register,
      },
      {
        method: 'post',
        path: '/auth/login',
        tag: TAG,
        summary: 'Вхід за e-mail і паролем, видача JWT',
        rateLimit: 'auth',
        validate: { body: loginSchema },
        responses: {
          200: 'Токен доступу та профіль',
          401: 'Невірні облікові дані',
          403: 'Акаунт заблоковано',
        },
        handler: this.login,
      },
      {
        method: 'post',
        path: '/auth/logout',
        tag: TAG,
        summary: 'Вихід із системи з анулюванням виданих токенів',
        auth: true,
        responses: { 204: 'Сесію завершено' },
        handler: this.logout,
      },
      {
        method: 'post',
        path: '/auth/forgot-password',
        tag: TAG,
        summary: 'Запит посилання для відновлення пароля',
        rateLimit: 'auth',
        validate: { body: forgotPasswordSchema },
        responses: { 200: 'Нейтральне повідомлення' },
        handler: this.forgotPassword,
      },
      {
        method: 'post',
        path: '/auth/reset-password',
        tag: TAG,
        summary: 'Встановлення нового пароля за токеном',
        rateLimit: 'auth',
        validate: { body: resetPasswordSchema },
        responses: { 200: 'Пароль змінено', 400: 'Токен недійсний' },
        handler: this.resetPassword,
      },
    ];
  }
}
