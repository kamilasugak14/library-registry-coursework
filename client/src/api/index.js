/**
 * Функції доступу до ресурсів REST API, згруповані за модулями.
 * Кожна функція повертає лише тіло відповіді.
 * @module api
 */
import { http, toQuery } from './http.js';

const data = (response) => response.data;

export const api = {
  auth: {
    register: (body) => http.post('/auth/register', body).then(data),
    login: (body) => http.post('/auth/login', body).then(data),
    logout: () => http.post('/auth/logout').then(data),
    forgotPassword: (email) => http.post('/auth/forgot-password', { email }).then(data),
    resetPassword: (body) => http.post('/auth/reset-password', body).then(data),
  },

  meta: () => http.get('/meta').then(data),

  libraries: {
    search: (params) => http.get('/libraries', { params: toQuery(params) }).then(data),
    facets: (q) => http.get('/libraries/facets', { params: toQuery({ q }) }).then(data),
    get: (id) => http.get(`/libraries/${id}`).then(data),
    create: (body) => http.post('/libraries', body).then(data),
    update: (id, body) => http.put(`/libraries/${id}`, body).then(data),
    remove: (id) => http.delete(`/libraries/${id}`).then(data),
    compare: (ids) => http.get('/libraries/compare', { params: { ids: ids.join(',') } }).then(data),
    reviews: (id, page = 1) =>
      http.get(`/libraries/${id}/reviews`, { params: { page, limit: 10 } }).then(data),
    rate: (id, body) => http.post(`/libraries/${id}/reviews`, body).then(data),
    mine: (status) => http.get('/users/me/libraries', { params: toQuery({ status }) }).then(data),
  },

  reviews: {
    update: (id, body) => http.put(`/reviews/${id}`, body).then(data),
    remove: (id) => http.delete(`/reviews/${id}`).then(data),
    mine: () => http.get('/users/me/reviews').then(data),
  },

  bookmarks: {
    list: () => http.get('/bookmarks').then(data),
    add: (libraryId) => http.post(`/bookmarks/${libraryId}`).then(data),
    remove: (libraryId) => http.delete(`/bookmarks/${libraryId}`).then(data),
  },

  notifications: {
    list: () => http.get('/notifications').then(data),
    unreadCount: () => http.get('/notifications/unread-count').then(data),
    markRead: (id) => http.patch(`/notifications/${id}/read`).then(data),
    markAllRead: () => http.post('/notifications/read-all').then(data),
  },

  users: {
    me: () => http.get('/users/me').then(data),
    update: (body) => http.patch('/users/me', body).then(data),
    changePassword: (body) => http.patch('/users/me/password', body).then(data),
    preferences: (body) => http.patch('/users/me/preferences', body).then(data),
    unsubscribe: (token) => http.post('/users/unsubscribe', { token }).then(data),
  },

  moderation: {
    list: (params) => http.get('/moderation/requests', { params: toQuery(params) }).then(data),
    get: (id) => http.get(`/moderation/requests/${id}`).then(data),
    approve: (id, fields) =>
      http.post(`/moderation/requests/${id}/approve`, fields ? { fields } : {}).then(data),
    reject: (id, reason) => http.post(`/moderation/requests/${id}/reject`, { reason }).then(data),
    withdraw: (id) => http.delete(`/moderation/requests/${id}`).then(data),
  },

  admin: {
    users: (params) => http.get('/admin/users', { params: toQuery(params) }).then(data),
    block: (id, reason) => http.patch(`/admin/users/${id}/block`, { reason }).then(data),
    unblock: (id) => http.patch(`/admin/users/${id}/unblock`).then(data),
    changeRole: (id, role) => http.patch(`/admin/users/${id}/role`, { role }).then(data),
    message: (body) => http.post('/admin/messages', body).then(data),
    stats: (params) => http.get('/admin/stats', { params: toQuery(params) }).then(data),
    exportCsv: (params) =>
      http.get('/admin/stats/export', { params: toQuery(params), responseType: 'blob' }).then(data),
    audit: (params) => http.get('/admin/audit', { params: toQuery(params) }).then(data),
    archive: (body) => http.post('/admin/libraries/archive', body).then(data),
    restore: (id) => http.post(`/admin/libraries/${id}/restore`).then(data),
    tags: () => http.get('/admin/tags').then(data),
    createTag: (name) => http.post('/admin/tags', { name }).then(data),
    deleteTag: (id) => http.delete(`/admin/tags/${id}`).then(data),
    ecosystems: () => http.get('/admin/ecosystems').then(data),
    createEcosystem: (body) => http.post('/admin/ecosystems', body).then(data),
    updateEcosystem: (id, body) => http.put(`/admin/ecosystems/${id}`, body).then(data),
    deleteEcosystem: (id) => http.delete(`/admin/ecosystems/${id}`).then(data),
  },
};
