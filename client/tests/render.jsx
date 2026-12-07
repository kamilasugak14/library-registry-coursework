/**
 * Рендеринг компонентів з усіма провайдерами застосунку та маршрутизатором у пам'яті.
 */
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { CompareProvider } from '../src/context/CompareContext.jsx';
import { ToastProvider } from '../src/context/ToastContext.jsx';
import { ROUTER_FUTURE } from '../src/router.js';

/** Показує поточний шлях, щоб тести могли перевіряти перенаправлення. */
function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

/**
 * @param {React.ReactElement} ui
 * @param {{route?: string, path?: string}} [options]
 */
export function renderWithProviders(ui, { route = '/', path = '/' } = {}) {
  return render(
    <MemoryRouter initialEntries={[route]} future={ROUTER_FUTURE}>
      <ToastProvider>
        <AuthProvider>
          <CompareProvider>
            <Routes>
              <Route path={path} element={ui} />
              <Route path="*" element={<p>Інша сторінка</p>} />
            </Routes>
            <LocationProbe />
          </CompareProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}
