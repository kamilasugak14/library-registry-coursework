import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Завантаження даних з API зі станами loading / error та можливістю повторного запиту.
 * Відповіді на застарілі запити ігноруються (захист від «гонки» при швидкій зміні фільтрів).
 * @template T
 * @param {() => Promise<T>} loader функція завантаження
 * @param {unknown[]} deps залежності, при зміні яких дані завантажуються повторно
 * @returns {{data: T|undefined, loading: boolean, error: object|null, reload: () => Promise<void>, setData: Function}}
 */
export function useAsync(loader, deps) {
  const [state, setState] = useState({ data: undefined, loading: true, error: null });
  const requestId = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(loader, deps);

  const reload = useCallback(async () => {
    requestId.current += 1;
    const { current } = requestId;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await run();
      if (current === requestId.current) setState({ data, loading: false, error: null });
    } catch (error) {
      if (current === requestId.current) setState((prev) => ({ ...prev, loading: false, error }));
    }
  }, [run]);

  useEffect(() => {
    reload();
  }, [reload]);

  const setData = useCallback((updater) => {
    setState((prev) => ({
      ...prev,
      data: typeof updater === 'function' ? updater(prev.data) : updater,
    }));
  }, []);

  return { ...state, reload, setData };
}
