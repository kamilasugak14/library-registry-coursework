/**
 * HTTP-обробники особистого кабінету.
 * @module users/UserController
 */
import { LIMITS } from '@registry/shared';
import { actorOf } from '../../common/http.js';
import { Joi } from '../../common/joi.js';
import { email, password } from '../auth/auth.schemas.js';

const TAG = 'Профіль';

const profileSchema = Joi.object({
  displayName: Joi.string()
    .trim()
    .min(LIMITS.DISPLAY_NAME_MIN)
    .max(LIMITS.DISPLAY_NAME_MAX)
    .label('Відображуване ім’я'),
  email,
}).min(1);

const passwordSchema = Joi.object({
  currentPassword: Joi.string().max(LIMITS.PASSWORD_MAX).required().label('Поточний пароль'),
  newPassword: password.required().label('Новий пароль'),
});

const preferencesSchema = Joi.object({
  notifyReviews: Joi.boolean().required().label('Листи про нові відгуки'),
});

const unsubscribeSchema = Joi.object({
  token: Joi.string().max(500).required().label('Токен'),
});

export class UserController {
  /** @param {import('./UserManager.js').UserManager} userManager */
  constructor(userManager) {
    this.manager = userManager;
  }

  me = async (req, res) => {
    res.json(await this.manager.getProfile(actorOf(req)));
  };

  updateProfile = async (req, res) => {
    res.json({ user: await this.manager.updateProfile(actorOf(req), req.body) });
  };

  changePassword = async (req, res) => {
    const session = await this.manager.changePassword(actorOf(req), req.body);
    res.json({ ...session, message: 'Пароль змінено. Інші сесії завершено' });
  };

  updatePreferences = async (req, res) => {
    res.json({ user: await this.manager.updatePreferences(actorOf(req), req.body) });
  };

  unsubscribe = async (req, res) => {
    await this.manager.unsubscribe(req.body.token);
    res.json({ message: 'Ви відписалися від листів про нові відгуки' });
  };

  /** @returns {import('../../gateway/buildRouter.js').RouteDefinition[]} */
  routes() {
    return [
      {
        method: 'get',
        path: '/users/me',
        tag: TAG,
        summary: 'Профіль поточного користувача зі статистикою активності',
        auth: true,
        responses: { 200: 'Профіль' },
        handler: this.me,
      },
      {
        method: 'patch',
        path: '/users/me',
        tag: TAG,
        summary: 'Редагування відображуваного імені та e-mail',
        auth: true,
        validate: { body: profileSchema },
        responses: { 200: 'Оновлений профіль', 409: 'E-mail уже зайнятий' },
        handler: this.updateProfile,
      },
      {
        method: 'patch',
        path: '/users/me/password',
        tag: TAG,
        summary: 'Зміна пароля (повертає новий токен)',
        auth: true,
        validate: { body: passwordSchema },
        responses: { 200: 'Новий токен', 400: 'Поточний пароль неправильний' },
        handler: this.changePassword,
      },
      {
        method: 'patch',
        path: '/users/me/preferences',
        tag: TAG,
        summary: 'Налаштування email-сповіщень',
        auth: true,
        validate: { body: preferencesSchema },
        responses: { 200: 'Оновлений профіль' },
        handler: this.updatePreferences,
      },
      {
        method: 'post',
        path: '/users/unsubscribe',
        tag: TAG,
        summary: 'Відписка від листів про нові відгуки за посиланням із листа',
        validate: { body: unsubscribeSchema },
        responses: { 200: 'Відписку виконано', 400: 'Посилання недійсне' },
        handler: this.unsubscribe,
      },
    ];
  }
}
