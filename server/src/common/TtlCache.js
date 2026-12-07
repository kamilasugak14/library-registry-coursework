/**
 * Кеш у оперативній пам'яті з обмеженим часом життя записів (TTL)
 * та витісненням найдавніше використаних записів (LRU).
 *
 * Map у JavaScript зберігає порядок вставлення ключів, тому для LRU достатньо
 * при кожному зверненні переставляти ключ у кінець, а витісняти – перший ключ.
 * Усі операції виконуються за O(1).
 *
 * Одночасні промахи за одним ключем об’єднуються: поки значення обчислюється,
 * решта запитів чекає на той самий проміс, а не звертається до бази даних повторно.
 * @module common/TtlCache
 */
export class TtlCache {
  /**
   * @param {{ttlMs?: number, maxEntries?: number, now?: () => number}} [options]
   */
  constructor({ ttlMs = 30_000, maxEntries = 200, now = Date.now } = {}) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.now = now;
    this.store = new Map();
    this.pending = new Map();
    this.generation = 0;
  }

  /**
   * Повертає значення за ключем або undefined, якщо запис відсутній чи застарів.
   * @param {string} key
   */
  get(key) {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.store.delete(key);
      return undefined;
    }
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  /**
   * Зберігає значення; за переповнення витісняє найдавніший запис.
   * @param {string} key
   * @param {unknown} value
   */
  set(key, value) {
    if (this.store.has(key)) this.store.delete(key);
    this.store.set(key, { value, expiresAt: this.now() + this.ttlMs });
    while (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      this.store.delete(oldestKey);
    }
  }

  /**
   * Повертає значення з кешу або обчислює його та зберігає.
   * @template T
   * @param {string} key
   * @param {() => Promise<T>} factory
   * @returns {Promise<T>}
   */
  wrap(key, factory) {
    const cached = this.get(key);
    if (cached !== undefined) return Promise.resolve(cached);
    const running = this.pending.get(key);
    if (running) return running;

    const { generation } = this;
    let started;
    try {
      started = Promise.resolve(factory());
    } catch (error) {
      started = Promise.reject(error);
    }
    const promise = started
      .then((value) => {
        // якщо під час обчислення кеш очистили, значення вже могло застаріти
        if (generation === this.generation) this.set(key, value);
        return value;
      })
      .finally(() => {
        if (this.pending.get(key) === promise) this.pending.delete(key);
      });
    this.pending.set(key, promise);
    return promise;
  }

  /** Очищує кеш (викликається після змін каталогу). */
  clear() {
    this.store.clear();
    this.pending.clear();
    this.generation += 1;
  }

  get size() {
    return this.store.size;
  }
}
