/**
 * Генерація специфікації OpenAPI 3.0 з декларативних описів маршрутів.
 * Схеми параметрів і тіл запитів отримуються зі схем Joi через Joi.describe(),
 * тому документація завжди відповідає фактичним правилам валідації.
 * @module docs/openapi
 */

const ruleArgs = (description, name) => description.rules?.find((rule) => rule.name === name)?.args;
const hasRule = (description, name) => Boolean(description.rules?.some((rule) => rule.name === name));

/**
 * Перетворює опис схеми Joi (результат describe()) на схему OpenAPI.
 * Підтримуються типи, що використовуються в проєкті: object, string, number,
 * boolean, date, array і власний csvArray.
 * @param {object} description
 * @returns {object}
 */
export function describeToOpenApi(description) {
  const flags = description.flags ?? {};
  const schema = {};
  if (flags.label) schema.description = flags.label;
  if (flags.default !== undefined && typeof flags.default !== 'function') schema.default = flags.default;

  switch (description.type) {
    case 'object': {
      schema.type = 'object';
      schema.properties = {};
      const required = [];
      Object.entries(description.keys ?? {}).forEach(([key, child]) => {
        schema.properties[key] = describeToOpenApi(child);
        if (child.flags?.presence === 'required') required.push(key);
      });
      if (required.length) schema.required = required;
      break;
    }
    case 'string': {
      schema.type = 'string';
      if (flags.only) schema.enum = (description.allow ?? []).filter((value) => value !== '');
      const min = ruleArgs(description, 'min');
      const max = ruleArgs(description, 'max');
      if (min) schema.minLength = min.limit;
      if (max) schema.maxLength = max.limit;
      if (hasRule(description, 'email')) schema.format = 'email';
      if (hasRule(description, 'uri')) schema.format = 'uri';
      break;
    }
    case 'number': {
      schema.type = hasRule(description, 'integer') ? 'integer' : 'number';
      const min = ruleArgs(description, 'min');
      const max = ruleArgs(description, 'max');
      if (min) schema.minimum = min.limit;
      if (max) schema.maximum = max.limit;
      if (ruleArgs(description, 'sign')?.sign === 'positive') {
        // Для цілих «додатне» означає ≥ 1, для дійсних – строго більше нуля
        if (schema.type === 'integer') schema.minimum = 1;
        else Object.assign(schema, { minimum: 0, exclusiveMinimum: true });
      }
      break;
    }
    case 'boolean':
      schema.type = 'boolean';
      if (flags.only) schema.enum = description.allow;
      break;
    case 'date':
      schema.type = 'string';
      schema.format = 'date';
      break;
    case 'array':
    case 'csvArray': {
      schema.type = 'array';
      schema.items = description.items?.[0] ? describeToOpenApi(description.items[0]) : {};
      const min = ruleArgs(description, 'min');
      const max = ruleArgs(description, 'max');
      if (min) schema.minItems = min.limit;
      if (max) schema.maxItems = max.limit;
      if (hasRule(description, 'unique')) schema.uniqueItems = true;
      break;
    }
    default:
      break;
  }
  return schema;
}

const errorContent = { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } };

/** Параметри шляху або рядка запиту зі схеми Joi. */
function toParameters(schema, location) {
  if (!schema) return [];
  const object = describeToOpenApi(schema.describe());
  return Object.entries(object.properties ?? {}).map(([name, property]) => ({
    name,
    in: location,
    required: location === 'path' || Boolean(object.required?.includes(name)),
    description: property.description,
    schema: property,
    ...(property.type === 'array' ? { style: 'form', explode: false } : {}),
  }));
}

/**
 * Формує документ OpenAPI.
 * @param {import('../gateway/buildRouter.js').RouteDefinition[]} routes
 * @param {{version: string}} info
 */
export function buildOpenApiSpec(routes, { version }) {
  const paths = {};
  routes.forEach((route) => {
    const path = `/api${route.path.replace(/:(\w+)/g, '{$1}')}`;
    const operation = { tags: [route.tag], summary: route.summary, responses: {} };

    if (route.auth === true) operation.security = [{ bearerAuth: [] }];
    if (route.auth === 'optional') operation.security = [{}, { bearerAuth: [] }];
    if (route.roles) operation.description = `Потрібна роль: ${route.roles.join(', ')}`;

    const parameters = [
      ...toParameters(route.validate?.params, 'path'),
      ...toParameters(route.validate?.query, 'query'),
    ];
    if (parameters.length) operation.parameters = parameters;
    if (route.validate?.body) {
      operation.requestBody = {
        required: true,
        content: { 'application/json': { schema: describeToOpenApi(route.validate.body.describe()) } },
      };
    }

    Object.entries(route.responses ?? { 200: 'Успішна відповідь' }).forEach(([code, description]) => {
      operation.responses[code] =
        Number(code) >= 400 ? { description, content: errorContent } : { description };
    });
    // Типові відповіді, що додаються шлюзом до будь-якого маршруту відповідного виду
    if (route.validate && !operation.responses[400]) {
      operation.responses[400] = { description: 'Помилка валідації', content: errorContent };
    }
    if (route.auth === true && !operation.responses[401]) {
      operation.responses[401] = { description: 'Потрібна авторизація', content: errorContent };
    }
    if (route.roles && !operation.responses[403]) {
      operation.responses[403] = { description: 'Недостатньо прав', content: errorContent };
    }

    paths[path] = { ...(paths[path] ?? {}), [route.method]: operation };
  });

  return {
    openapi: '3.0.3',
    info: {
      title: 'Інтернет-реєстр програмних бібліотек – REST API',
      version,
      description:
        'API для каталогізації, пошуку, порівняння та модерації програмних бібліотек. ' +
        'Захищені ендпоінти вимагають заголовка Authorization: Bearer <JWT>.',
    },
    servers: [{ url: '/' }],
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: {
                code: { type: 'string', example: 'VALIDATION_ERROR' },
                message: { type: 'string', example: 'Дані не пройшли перевірку' },
                details: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: { field: { type: 'string' }, message: { type: 'string' } },
                  },
                },
              },
            },
          },
        },
      },
    },
    paths,
  };
}
