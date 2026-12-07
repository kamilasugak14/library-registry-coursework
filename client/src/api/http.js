/**
 * HTTP-клієнт для взаємодії з REST API.
 * Автоматично додає JWT до заголовка Authorization і приводить помилки сервера
 * до єдиного вигляду { status, code, message, fieldErrors }.
 * @module api/http
 */
import axios from 'axios';

const TOKEN_KEY = 'registry.token';

/** Сховище токена з захистом від недоступного localStorage (приватний режим тощо). */
export const tokenStorage = {
  get() {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* сховище недоступне – сесія діятиме до перезавантаження сторінки */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* немає що очищувати */
    }
  },
};

/** Подія, яку отримує AuthContext, коли сервер відхилив токен. */
export const AUTH_EXPIRED_EVENT = 'auth:expired';

export const http = axios.create({ baseURL: '/api', timeout: 15000 });

http.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) {
    // eslint-disable-next-line no-param-reassign
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * Перетворює помилку axios на об'єкт для інтерфейсу.
 * @param {import('axios').AxiosError} error
 */
export function normalizeError(error) {
  if (!error.response) {
    return {
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Сервер недоступний. Перевірте з’єднання з мережею та спробуйте ще раз',
      fieldErrors: {},
    };
  }
  const { status, data } = error.response;
  const fieldErrors = {};
  (data?.error?.details ?? []).forEach(({ field, message }) => {
    if (!fieldErrors[field]) fieldErrors[field] = message;
  });
  return {
    status,
    code: data?.error?.code ?? 'ERROR',
    message: data?.error?.message ?? 'Сталася помилка. Спробуйте пізніше',
    fieldErrors,
  };
}

http.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && tokenStorage.get()) {
      tokenStorage.clear();
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    return Promise.reject(normalizeError(error));
  },
);

/**
 * Перетворює масиви на рядки через кому та прибирає порожні значення,
 * щоб рядок запиту мав вигляд ?tags=web,http.
 * @param {Record<string, unknown>} params
 */
export function toQuery(params = {}) {
  return Object.fromEntries(
    Object.entries(params)
      .filter(
        ([, value]) =>
          value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && !value.length),
      )
      .map(([key, value]) => [key, Array.isArray(value) ? value.join(',') : value]),
  );
}
