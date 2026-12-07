/**
 * HTTP-обробники оцінок і відгуків.
 * @module reviews/ReviewController
 */
import { LIMITS } from '@registry/shared';
import { actorOf } from '../../common/http.js';
import { Joi, idParams, paginationQuery } from '../../common/joi.js';

const TAG = 'Відгуки';

const reviewSchema = Joi.object({
  rating: Joi.number().integer().min(LIMITS.RATING_MIN).max(LIMITS.RATING_MAX).required().label('Оцінка'),
  text: Joi.string().trim().max(LIMITS.REVIEW_MAX).allow('').default('').label('Текст відгуку'),
});

export class ReviewController {
  /** @param {import('./ReviewManager.js').ReviewManager} reviewManager */
  constructor(reviewManager) {
    this.manager = reviewManager;
  }

  listForLibrary = async (req, res) => {
    res.json(await this.manager.listForLibrary(req.params.id, req.query));
  };

  upsert = async (req, res) => {
    const result = await this.manager.upsert(actorOf(req), req.params.id, req.body);
    res.status(result.created ? 201 : 200).json(result);
  };

  update = async (req, res) => {
    res.json(await this.manager.update(actorOf(req), req.params.id, req.body));
  };

  remove = async (req, res) => {
    res.json(await this.manager.remove(actorOf(req), req.params.id));
  };

  mine = async (req, res) => {
    res.json(await this.manager.listMine(actorOf(req)));
  };

  /** @returns {import('../../gateway/buildRouter.js').RouteDefinition[]} */
  routes() {
    return [
      {
        method: 'get',
        path: '/libraries/:id/reviews',
        tag: TAG,
        summary: 'Стрічка відгуків бібліотеки',
        validate: { params: idParams, query: Joi.object(paginationQuery) },
        responses: { 200: 'Сторінка відгуків' },
        handler: this.listForLibrary,
      },
      {
        method: 'post',
        path: '/libraries/:id/reviews',
        tag: TAG,
        summary: 'Оцінювання бібліотеки та залишення відгуку (повторна оцінка замінює попередню)',
        auth: true,
        validate: { params: idParams, body: reviewSchema },
        responses: {
          201: 'Відгук створено',
          200: 'Оцінку оновлено',
          403: 'Автор не може оцінювати власну бібліотеку',
        },
        handler: this.upsert,
      },
      {
        method: 'put',
        path: '/reviews/:id',
        tag: TAG,
        summary: 'Редагування власного відгуку',
        auth: true,
        validate: { params: idParams, body: reviewSchema },
        responses: { 200: 'Відгук оновлено', 403: 'Чужий відгук' },
        handler: this.update,
      },
      {
        method: 'delete',
        path: '/reviews/:id',
        tag: TAG,
        summary: 'Видалення відгуку (автор або адміністратор)',
        auth: true,
        validate: { params: idParams },
        responses: { 200: 'Відгук видалено, рейтинг перераховано' },
        handler: this.remove,
      },
      {
        method: 'get',
        path: '/users/me/reviews',
        tag: 'Профіль',
        summary: 'Перелік власних відгуків',
        auth: true,
        responses: { 200: 'Відгуки користувача' },
        handler: this.mine,
      },
    ];
  }
}
