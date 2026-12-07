import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/api/index.js';
import CatalogPage from '../src/pages/CatalogPage.jsx';
import ComparePage from '../src/pages/ComparePage.jsx';
import LibraryFormPage from '../src/pages/LibraryFormPage.jsx';
import LibraryPage from '../src/pages/LibraryPage.jsx';
import { LoginPage, RegisterPage } from '../src/pages/AuthPages.jsx';
import ModerationPage from '../src/pages/admin/ModerationPage.jsx';
import { ActivityChart } from '../src/pages/admin/StatsPage.jsx';
import { META, library } from './mocks/api.js';
import { renderWithProviders } from './render.jsx';

vi.mock('../src/api/index.js', async () => import('./mocks/api.js'));

const page = (items, extra = {}) => ({
  items,
  total: items.length,
  page: 1,
  limit: 20,
  totalPages: 1,
  ...extra,
});

describe('LoginPage', () => {
  it('перевіряє поля перед надсиланням', async () => {
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    await userEvent.click(screen.getByRole('button', { name: 'Увійти' }));
    expect(screen.getByText('Вкажіть електронну пошту')).toBeInTheDocument();
    expect(screen.getByText('Введіть пароль')).toBeInTheDocument();
    expect(api.auth.login).not.toHaveBeenCalled();
  });

  it('зберігає токен і перенаправляє до каталогу після входу', async () => {
    api.auth.login.mockResolvedValue({
      token: 'jwt-token',
      user: { id: 1, displayName: 'Олена', email: 'olena@example.com', role: 'user' },
    });
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    await userEvent.type(screen.getByLabelText('Електронна пошта'), 'olena@example.com');
    await userEvent.type(screen.getByLabelText('Пароль'), 'Secret123');
    await userEvent.click(screen.getByLabelText('Запам’ятати мене'));
    await userEvent.click(screen.getByRole('button', { name: 'Увійти' }));

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/catalog'));
    expect(api.auth.login).toHaveBeenCalledWith({
      email: 'olena@example.com',
      password: 'Secret123',
      remember: true,
    });
    expect(localStorage.getItem('registry.token')).toBe('jwt-token');
  });

  it('показує повідомлення сервера про невірні облікові дані', async () => {
    api.auth.login.mockRejectedValue({
      status: 401,
      message: 'Невірна електронна пошта або пароль',
      fieldErrors: {},
    });
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    await userEvent.type(screen.getByLabelText('Електронна пошта'), 'olena@example.com');
    await userEvent.type(screen.getByLabelText('Пароль'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Увійти' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Невірна електронна пошта або пароль');
  });
});

describe('RegisterPage', () => {
  const fill = async ({ password = 'Qwerty123', confirm = 'Qwerty123' } = {}) => {
    await userEvent.type(screen.getByLabelText('Електронна пошта'), 'new@example.com');
    await userEvent.type(screen.getByLabelText('Відображуване ім’я'), 'Андрій');
    await userEvent.type(screen.getByLabelText('Пароль'), password);
    await userEvent.type(screen.getByLabelText('Підтвердження пароля'), confirm);
  };

  it('кнопка неактивна без згоди з умовами; розбіжність паролів підсвічується', async () => {
    renderWithProviders(<RegisterPage />, { route: '/register', path: '/register' });
    await fill({ confirm: 'Different1' });
    expect(screen.getByRole('button', { name: 'Зареєструватися' })).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Зареєструватися' }));
    expect(screen.getByText('Паролі не збігаються')).toBeInTheDocument();
    expect(api.auth.register).not.toHaveBeenCalled();
  });

  it('реєструє користувача та переходить на сторінку входу', async () => {
    api.auth.register.mockResolvedValue({ user: { id: 2 } });
    renderWithProviders(<RegisterPage />, { route: '/register', path: '/register' });
    await fill();
    expect(screen.getByLabelText('Паролі збігаються')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Зареєструватися' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'));
    expect(api.auth.register).toHaveBeenCalledWith({
      email: 'new@example.com',
      displayName: 'Андрій',
      password: 'Qwerty123',
      acceptTerms: true,
    });
  });

  it('показує помилку зайнятого e-mail біля поля', async () => {
    api.auth.register.mockRejectedValue({
      status: 409,
      message: 'E-mail уже зареєстровано',
      fieldErrors: {},
    });
    renderWithProviders(<RegisterPage />, { route: '/register', path: '/register' });
    await fill();
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Зареєструватися' }));
    expect(await screen.findByText('E-mail уже зареєстровано')).toBeInTheDocument();
  });
});

describe('CatalogPage', () => {
  beforeEach(() => {
    api.meta.mockResolvedValue(META);
    api.libraries.facets.mockResolvedValue({
      total: 2,
      ecosystems: { 1: 2 },
      licenses: { MIT: 2 },
      tags: { http: 2 },
      ratings: { 4: 1 },
    });
  });

  it('відображає результати пошуку з лічильником і передає параметри до API', async () => {
    api.libraries.search.mockResolvedValue({
      ...page([library(), library({ id: 2, name: 'Got', ratingAvg: 3.9 })]),
      sort: 'relevance',
    });
    renderWithProviders(<CatalogPage />, { route: '/catalog?q=http&tags=http', path: '/catalog' });
    expect(await screen.findByText('Знайдено: 2 бібліотеки')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Результати пошуку' })).toBeInTheDocument();
    expect(api.libraries.search).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'http', tags: ['http'], page: 1 }),
    );
    expect(screen.getByText('«http»')).toBeInTheDocument();
  });

  it('перемикає режим відображення та зберігає вибір', async () => {
    api.libraries.search.mockResolvedValue(page([library()]));
    renderWithProviders(<CatalogPage />, { route: '/catalog', path: '/catalog' });
    await screen.findByText('Axios');
    await userEvent.click(screen.getByRole('button', { name: 'Список' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(localStorage.getItem('registry.viewMode')).toBe('"list"');
  });

  it('без бібліотек і фільтрів повідомляє, що каталог порожній', async () => {
    api.libraries.search.mockResolvedValue(page([]));
    renderWithProviders(<CatalogPage />, { route: '/catalog', path: '/catalog' });
    expect(await screen.findByText('Каталог порожній')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Скинути фільтри' })).not.toBeInTheDocument();
  });

  it('за порожнього результату пропонує скинути фільтри', async () => {
    api.libraries.search.mockResolvedValue(page([]));
    renderWithProviders(<CatalogPage />, { route: '/catalog?license=MIT', path: '/catalog' });
    expect(await screen.findByText('Нічого не знайдено')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Скинути фільтри' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/catalog$/));
  });

  it('застосовує фільтр із бічної панелі та скидає номер сторінки', async () => {
    api.libraries.search.mockResolvedValue(page([library()], { page: 2, totalPages: 3 }));
    renderWithProviders(<CatalogPage />, { route: '/catalog?page=2', path: '/catalog' });
    await userEvent.click(await screen.findByLabelText('JavaScript'));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/catalog?ecosystem=1'));
  });
});

describe('LibraryPage', () => {
  beforeEach(() => {
    api.libraries.reviews.mockResolvedValue(
      page([
        {
          id: 5,
          rating: 5,
          text: 'Чудова бібліотека',
          author: { displayName: 'Тарас' },
          updatedAt: '2026-09-10',
          isEdited: false,
        },
      ]),
    );
  });

  it('показує деталі, команду встановлення та відгуки гостю', async () => {
    api.libraries.get.mockResolvedValue(library());
    renderWithProviders(<LibraryPage />, { route: '/libraries/1', path: '/libraries/:id' });
    expect(await screen.findByRole('heading', { name: 'Axios' })).toBeInTheDocument();
    expect(screen.getByText('npm install axios')).toBeInTheDocument();
    expect(await screen.findByText('Чудова бібліотека')).toBeInTheDocument();
    expect(screen.getByText('Увійдіть')).toBeInTheDocument();
  });

  it('повідомляє, якщо бібліотеку не знайдено', async () => {
    api.libraries.get.mockRejectedValue({ status: 404, message: 'Бібліотеку не знайдено', fieldErrors: {} });
    renderWithProviders(<LibraryPage />, { route: '/libraries/99', path: '/libraries/:id' });
    expect(await screen.findByText('Бібліотеку не знайдено')).toBeInTheDocument();
  });

  it('авторизований користувач залишає відгук і бачить оновлений рейтинг', async () => {
    localStorage.setItem('registry.token', 'jwt');
    api.users.me.mockResolvedValue({ user: { id: 3, displayName: 'Ірина', role: 'user' } });
    api.notifications.unreadCount.mockResolvedValue({ unread: 0 });
    api.libraries.get.mockResolvedValue(
      library({ viewer: { isOwner: false, isBookmarked: false, myReview: null } }),
    );
    api.libraries.rate.mockResolvedValue({
      created: true,
      review: { id: 9, rating: 4, text: 'Добре' },
      rating: { avg: 4.33, count: 3 },
    });

    renderWithProviders(<LibraryPage />, { route: '/libraries/1', path: '/libraries/:id' });
    const form = await screen.findByRole('heading', { name: 'Залишити відгук' });
    const scope = within(form.closest('form'));
    await userEvent.click(scope.getByRole('button', { name: 'Надіслати відгук' }));
    expect(scope.getByText('Оберіть оцінку від 1 до 5')).toBeInTheDocument();

    await userEvent.click(scope.getByRole('button', { name: '4 з 5' }));
    await userEvent.type(scope.getByLabelText('Текст відгуку'), 'Добре');
    await userEvent.click(scope.getByRole('button', { name: 'Надіслати відгук' }));
    await waitFor(() => expect(api.libraries.rate).toHaveBeenCalledWith(1, { rating: 4, text: 'Добре' }));
    expect(await screen.findByText('4,3')).toBeInTheDocument();
  });
});

describe('LibraryFormPage', () => {
  beforeEach(() => {
    api.meta.mockResolvedValue(META);
  });

  it('показує помилки валідації біля полів і не надсилає форму', async () => {
    renderWithProviders(<LibraryFormPage />, { route: '/libraries/new', path: '/libraries/new' });
    await userEvent.type(await screen.findByLabelText('URL репозиторію *'), 'github.com/a/b');
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Надіслати на модерацію' }));
    expect(screen.getByText('URL має починатися з https://')).toBeInTheDocument();
    expect(screen.getByText('Вкажіть назву бібліотеки')).toBeInTheDocument();
    expect(api.libraries.create).not.toHaveBeenCalled();
  });

  it('надсилає коректну форму на модерацію', async () => {
    api.libraries.create.mockResolvedValue({
      message: 'Бібліотеку надіслано на модерацію',
      library: library(),
    });
    renderWithProviders(<LibraryFormPage />, { route: '/libraries/new', path: '/libraries/new' });
    await userEvent.type(await screen.findByLabelText('Назва *'), 'Axios');
    await userEvent.selectOptions(screen.getByLabelText('Мова програмування *'), '1');
    await userEvent.type(screen.getByLabelText('Версія *'), '1.7.9');
    await userEvent.selectOptions(screen.getByLabelText('Ліцензія *'), 'MIT');
    await userEvent.type(screen.getByLabelText('URL репозиторію *'), 'https://github.com/axios/axios');
    await userEvent.type(screen.getByLabelText('Опис *'), 'HTTP-клієнт на основі промісів для браузера');
    await userEvent.type(screen.getByLabelText('Теги'), 'http{Enter}');
    const submit = screen.getByRole('button', { name: 'Надіслати на модерацію' });
    expect(submit).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(submit);

    await waitFor(() => expect(api.libraries.create).toHaveBeenCalled());
    expect(api.libraries.create.mock.calls[0][0]).toMatchObject({
      name: 'Axios',
      ecosystemId: 1,
      license: 'MIT',
      tags: ['http'],
    });
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/my/libraries'));
  });

  it('у режимі редагування заповнює поля та відображає помилки сервера', async () => {
    api.libraries.get.mockResolvedValue(library());
    api.libraries.update.mockRejectedValue({
      status: 400,
      message: 'Дані не пройшли перевірку',
      fieldErrors: { repositoryUrl: 'Репозиторій не знайдено на GitHub' },
    });
    renderWithProviders(<LibraryFormPage />, { route: '/libraries/1/edit', path: '/libraries/:id/edit' });
    const version = await screen.findByLabelText('Версія *');
    expect(version).toHaveValue('1.7.9');
    await userEvent.clear(version);
    await userEvent.type(version, '1.8.0');
    await userEvent.click(screen.getByRole('button', { name: 'Надіслати зміни' }));
    expect(await screen.findByText('Репозиторій не знайдено на GitHub')).toBeInTheDocument();
  });
});

describe('ComparePage', () => {
  it('без вибраних бібліотек пропонує перейти до каталогу', async () => {
    renderWithProviders(<ComparePage />, { route: '/compare', path: '/compare' });
    expect(await screen.findByText('Немає бібліотек для порівняння')).toBeInTheDocument();
    expect(api.libraries.compare).not.toHaveBeenCalled();
  });

  it('будує порівняльну таблицю та дозволяє прибрати колонку', async () => {
    localStorage.setItem(
      'registry.compare',
      JSON.stringify([
        { id: 1, name: 'Axios' },
        { id: 2, name: 'Requests' },
      ]),
    );
    api.libraries.compare.mockResolvedValue({
      items: [library(), library({ id: 2, name: 'Requests', license: 'Apache-2.0' })],
    });
    renderWithProviders(<ComparePage />, { route: '/compare', path: '/compare' });
    expect(await screen.findByText('Apache-2.0')).toBeInTheDocument();
    expect(api.libraries.compare).toHaveBeenCalledWith([1, 2]);
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати Requests з порівняння' }));
    expect(await screen.findByText('Додайте ще одну бібліотеку')).toBeInTheDocument();
  });
});

describe('ModerationPage', () => {
  const request = {
    id: 3,
    type: 'create',
    status: 'pending',
    changedFields: [],
    createdAt: '2026-10-01T09:00:00Z',
    library: library({ status: 'pending' }),
    author: {
      id: 7,
      displayName: 'Олена',
      email: 'olena@example.com',
      stats: { total: 2, approved: 1, rejected: 0 },
    },
  };

  beforeEach(() => {
    api.moderation.list.mockResolvedValue(page([request]));
  });

  it('схвалює заявку', async () => {
    api.moderation.approve.mockResolvedValue({});
    renderWithProviders(<ModerationPage />, { route: '/', path: '/' });
    expect(await screen.findByText('GitHub OK')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Схвалити' }));
    await waitFor(() => expect(api.moderation.approve).toHaveBeenCalledWith(3, undefined));
  });

  it('вимагає причину відхилення не коротшу за 10 символів', async () => {
    api.moderation.reject.mockResolvedValue({});
    renderWithProviders(<ModerationPage />, { route: '/', path: '/' });
    await userEvent.click(await screen.findByRole('button', { name: 'Відхилити' }));
    const reason = screen.getByLabelText('Причина відхилення *');
    await userEvent.type(reason, 'Коротко');
    await userEvent.click(screen.getByRole('button', { name: 'Надіслати рішення' }));
    expect(screen.getByText('Вкажіть причину (щонайменше 10 символів)')).toBeInTheDocument();
    await userEvent.type(reason, ' і неінформативно');
    await userEvent.click(screen.getByRole('button', { name: 'Надіслати рішення' }));
    await waitFor(() => expect(api.moderation.reject).toHaveBeenCalledWith(3, 'Коротко і неінформативно'));
  });
});

describe('ActivityChart', () => {
  it('будує по два стовпчики на кожен день', () => {
    const series = Array.from({ length: 7 }, (_, i) => ({
      date: `2026-10-0${i + 1}`,
      requests: i,
      registrations: 1,
    }));
    const { container } = renderWithProviders(<ActivityChart series={series} />);
    expect(container.querySelectorAll('rect')).toHaveLength(14);
    expect(screen.getByRole('img')).toHaveAttribute(
      'aria-label',
      'Активність за днями: заявки та реєстрації',
    );
  });
});
