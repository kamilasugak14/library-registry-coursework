import { useCallback, useState } from 'react';

/**
 * Стан, що зберігається в localStorage між сеансами (наприклад, режим відображення каталогу).
 * Якщо сховище недоступне, хук працює як звичайний useState.
 * @template T
 * @param {string} key
 * @param {T} initialValue
 * @returns {[T, (value: T | ((prev: T) => T)) => void]}
 */
export function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored !== null ? JSON.parse(stored) : initialValue;
    } catch {
      return initialValue;
    }
  });

  const update = useCallback(
    (next) => {
      setValue((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next;
        try {
          localStorage.setItem(key, JSON.stringify(resolved));
        } catch {
          /* значення лишається лише в пам'яті */
        }
        return resolved;
      });
    },
    [key],
  );

  return [value, update];
}
