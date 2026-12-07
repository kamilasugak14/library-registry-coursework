import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';

// Node 25+ має власний глобальний localStorage, який без --localstorage-file недоступний
// і заступає сховище jsdom. Підставляємо сховище jsdom, щоб тести працювали на будь-якій версії Node.
if (!globalThis.localStorage && globalThis.jsdom) {
  Object.defineProperty(globalThis, 'localStorage', {
    value: globalThis.jsdom.window.localStorage,
    configurable: true,
  });
}

afterEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

// jsdom не реалізує прокручування – у тестах воно не потрібне
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};
