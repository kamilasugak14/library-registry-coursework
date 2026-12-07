/**
 * Збирання Express-застосунку (API Gateway): безпекові заголовки, CORS, розбір JSON,
 * маршрути модулів, документація OpenAPI/Swagger UI та обробка помилок.
 * @module app
 */
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { buildOpenApiSpec } from './docs/openapi.js';
import { buildRouter } from './gateway/buildRouter.js';
import { createRateLimiters, errorHandler, notFoundHandler, requestLogger } from './gateway/middleware.js';

export const API_VERSION = '1.0.0';

/**
 * @param {ReturnType<import('./container.js').createContainer>} container
 * @returns {import('express').Express}
 */
export function createApp(container) {
  const { config, db, logger, routes, auth } = container;
  const app = express();

  app.disable('x-powered-by');
  // Застосунок працює за зворотним проксі nginx – довіряємо першому проксі для req.ip
  app.set('trust proxy', 1);
  app.use(cors({ origin: config.clientUrl }));
  app.use(express.json({ limit: '100kb' }));
  if (config.env !== 'test') app.use(requestLogger(logger));

  const healthRoute = {
    method: 'get',
    path: '/health',
    tag: 'Службові',
    summary: 'Перевірка працездатності сервісу та підключення до БД',
    responses: { 200: 'Сервіс працює' },
    handler: async (req, res) => {
      await db.sequelize.authenticate();
      res.json({ status: 'ok', database: 'up', uptime: Math.round(process.uptime()) });
    },
  };
  const allRoutes = [healthRoute, ...routes];

  // Документація API: машиночитна специфікація та інтерактивний Swagger UI
  const spec = buildOpenApiSpec(allRoutes, { version: API_VERSION });
  app.get('/api/openapi.json', (req, res) => res.json(spec));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec, { customSiteTitle: 'Library Registry API' }));

  app.use(
    '/api',
    helmet(),
    buildRouter(allRoutes, { auth, rateLimiters: createRateLimiters(config.rateLimit) }),
  );
  app.use('/api', notFoundHandler);
  app.use(errorHandler(logger));

  return app;
}
