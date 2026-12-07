/**
 * Підміна модуля API для тестів інтерфейсу: кожен метод – vi.fn(),
 * відповіді задаються в конкретному тесті через mockResolvedValue.
 */
import { vi } from 'vitest';

const fns = (...names) => Object.fromEntries(names.map((name) => [name, vi.fn()]));

export const api = {
  auth: fns('register', 'login', 'logout', 'forgotPassword', 'resetPassword'),
  meta: vi.fn(),
  libraries: fns(
    'search',
    'facets',
    'get',
    'create',
    'update',
    'remove',
    'compare',
    'reviews',
    'rate',
    'mine',
  ),
  reviews: fns('update', 'remove', 'mine'),
  bookmarks: fns('list', 'add', 'remove'),
  notifications: fns('list', 'unreadCount', 'markRead', 'markAllRead'),
  users: fns('me', 'update', 'changePassword', 'preferences', 'unsubscribe'),
  moderation: fns('list', 'get', 'approve', 'reject', 'withdraw'),
  admin: fns(
    'users',
    'block',
    'unblock',
    'changeRole',
    'message',
    'stats',
    'exportCsv',
    'audit',
    'archive',
    'restore',
    'tags',
    'createTag',
    'deleteTag',
    'ecosystems',
    'createEcosystem',
    'updateEcosystem',
    'deleteEcosystem',
  ),
};

/** Типова відповідь довідника для форм і фільтрів. */
export const META = {
  ecosystems: [
    { id: 1, name: 'JavaScript', packageManager: 'npm', installTemplate: 'npm install {package}' },
    { id: 2, name: 'Python', packageManager: 'pip', installTemplate: 'pip install {package}' },
  ],
  tags: ['http', 'testing', 'web'],
  licenses: ['MIT', 'Apache-2.0'],
};

/** Фабрика DTO бібліотеки. */
export const library = (overrides = {}) => ({
  id: 1,
  name: 'Axios',
  packageName: 'axios',
  version: '1.7.9',
  description: 'HTTP-клієнт на основі промісів для браузера та Node.js',
  repositoryUrl: 'https://github.com/axios/axios',
  license: 'MIT',
  status: 'published',
  isVerified: true,
  ratingAvg: 4.5,
  reviewsCount: 2,
  ecosystem: { id: 1, name: 'JavaScript', packageManager: 'npm' },
  installCommand: 'npm install axios',
  tags: ['http'],
  owner: { id: 7, displayName: 'Олена' },
  publishedAt: '2026-09-01T10:00:00.000Z',
  createdAt: '2026-09-01T10:00:00.000Z',
  updatedAt: '2026-09-10T10:00:00.000Z',
  ...overrides,
});
