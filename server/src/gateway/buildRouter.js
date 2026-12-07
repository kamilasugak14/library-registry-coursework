/**
 * Побудова Express-маршрутизатора з декларативних описів маршрутів.
 *
 * Кожен модуль описує свої ендпоінти масивом об'єктів (метод, шлях, вимоги до
 * автентифікації, ролі, схеми валідації, обробник). Той самий опис використовується
 * для генерації OpenAPI-специфікації, тож документація не розходиться з кодом.
 * @module gateway/buildRouter
 */
import express from 'express';
import { asyncHandler, authorize, validate } from './middleware.js';

/**
 * @typedef {object} RouteDefinition
 * @property {'get'|'post'|'put'|'patch'|'delete'} method
 * @property {string} path шлях у форматі Express (/libraries/:id)
 * @property {string} tag група в документації
 * @property {string} summary короткий опис
 * @property {boolean|'optional'} [auth] вимога автентифікації
 * @property {string[]} [roles] дозволені ролі
 * @property {{params?: object, query?: object, body?: object}} [validate] схеми Joi
 * @property {'auth'} [rateLimit] обмежувач частоти запитів
 * @property {Record<number, string>} [responses] опис відповідей для документації
 * @property {import('express').RequestHandler} handler
 */

/**
 * @param {RouteDefinition[]} routes
 * @param {{auth: {required: Function, optional: Function}, rateLimiters: Record<string, Function>}} deps
 * @returns {import('express').Router}
 */
export function buildRouter(routes, { auth, rateLimiters }) {
  const router = express.Router();
  routes.forEach((route) => {
    const chain = [];
    if (route.rateLimit) chain.push(rateLimiters[route.rateLimit]);
    if (route.auth === true) chain.push(auth.required);
    if (route.auth === 'optional') chain.push(auth.optional);
    if (route.roles) chain.push(authorize(...route.roles));
    if (route.validate) chain.push(validate(route.validate));
    chain.push(asyncHandler(route.handler));
    router[route.method](route.path, ...chain);
  });
  return router;
}
