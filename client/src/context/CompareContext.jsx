/**
 * «Кошик порівняння»: до трьох бібліотек, вибір зберігається в localStorage.
 * @module context/CompareContext
 */
import { createContext, useCallback, useContext, useMemo } from 'react';
import { LIMITS } from '@registry/shared';
import { useLocalStorage } from '../hooks/useLocalStorage.js';

const CompareContext = createContext(null);

export function CompareProvider({ children }) {
  const [items, setItems] = useLocalStorage('registry.compare', []);

  const has = useCallback((id) => items.some((item) => item.id === id), [items]);

  /**
   * Додає бібліотеку до порівняння.
   * @returns {boolean} false, якщо кошик уже заповнено
   */
  const add = useCallback(
    (library) => {
      if (items.some((item) => item.id === library.id)) return true;
      if (items.length >= LIMITS.COMPARE_MAX) return false;
      setItems([...items, { id: library.id, name: library.name }]);
      return true;
    },
    [items, setItems],
  );

  const remove = useCallback((id) => setItems((prev) => prev.filter((item) => item.id !== id)), [setItems]);
  const clear = useCallback(() => setItems([]), [setItems]);

  const value = useMemo(
    () => ({ items, has, add, remove, clear, isFull: items.length >= LIMITS.COMPARE_MAX }),
    [items, has, add, remove, clear],
  );
  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare() {
  const context = useContext(CompareContext);
  if (!context) throw new Error('useCompare має використовуватися всередині CompareProvider');
  return context;
}
