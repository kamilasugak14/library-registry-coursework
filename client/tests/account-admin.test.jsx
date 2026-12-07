import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/api/index.js';
import App from '../src/App.jsx';
import { MyLibrariesPage, MyReviewsPage, ProfilePage, SavedPage } from '../src/pages/AccountPages.jsx';
import { ForgotPasswordPage, ResetPasswordPage, UnsubscribePage } from '../src/pages/AuthPages.jsx';
import HomePage from '../src/pages/HomePage.jsx';
import AuditPage from '../src/pages/admin/AuditPage.jsx';
import SettingsPage from '../src/pages/admin/SettingsPage.jsx';
import StatsPage from '../src/pages/admin/StatsPage.jsx';
import UsersPage from '../src/pages/admin/UsersPage.jsx';
import { META, library } from './mocks/api.js';
import { renderWithProviders } from './render.jsx';

vi.mock('../src/api/index.js', async () => import('./mocks/api.js'));

const page = (items) => ({ items, total: items.length, page: 1, limit: 20, totalPages: 1 });
const USER = {
  id: 3,
  displayName: 'Ірина Бондар',
  email: 'iryna@example.com',
  role: 'user',
  notifyReviews: true,
  createdAt: '2026-09-01',
};
const ADMIN = { id: 1, displayName: 'Адміністратор', email: 'admin@registry.local', role: 'admin' };

/** Імітує авторизованого користувача. */
function signIn(user = USER) {
  localStorage.setItem('registry.token', 'jwt');
  api.users.me.mockResolvedValue({
    user,
    stats: {
      libraries: { all: 3, published: 2, pending: 1, rejected: 0, archived: 0 },
      reviewsCount: 4,
      bookmarksCount: 1,
      averageRating: 4.5,
    },
  });
  api.notifications.unreadCount.mockResolvedValue({ unread: 2 });
}

describe('маршрутизація та каркас', () => {
  beforeEach(() => {
    api.libraries.search.mockResolvedValue(page([library()]));
    api.libraries.facets.mockResolvedValue({
      total: 30,
      ecosystems: { 1: 20, 2: 10 },
      licenses: {},
      tags: {},
      ratings: {},
    });
  });

  it('головна сторінка показує опис, пошук і бібліотеки з найвищим рейтингом', async () => {
    renderWithProviders(<HomePage />);
    expect(screen.getByRole('heading', { name: /Програмні бібліотеки всіх екосистем/ })).toBeInTheDocument();
    expect(await screen.findByText('30 бібліотек · 2 екосистем')).toBeInTheDocument();
    expect(await screen.findByText('Axios')).toBeInTheDocument();
    await userEvent.type(screen.getAllByLabelText('Пошук бібліотек')[0], 'react{Enter}');
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/catalog?q=react'));
  });

  it('неавторизованого користувача з кабінету перенаправляє на вхід', async () => {
    renderWithProviders(<App />, { route: '/profile', path: '/*' });
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'));
    expect(screen.getByRole('heading', { name: 'Вхід' })).toBeInTheDocument();
  });

  it('звичайному користувачу недоступна адмін-панель', async () => {
    signIn();
    renderWithProviders(<App />, { route: '/admin/users', path: '/*' });
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/));
  });

  it('шапка показує меню користувача, сповіщення та вихід', async () => {
    signIn();
    api.notifications.list.mockResolvedValue({
      items: [
        {
          id: 1,
          title: 'Заявку відхилено',
          message: 'Причина: дублікат',
          isRead: false,
          libraryId: 5,
          createdAt: '2026-10-01',
        },
      ],
      unread: 1,
    });
    api.notifications.markAllRead.mockResolvedValue({ updated: 1 });
    api.notifications.markRead.mockResolvedValue({});
    api.auth.logout.mockResolvedValue({});

    renderWithProviders(<App />, { route: '/', path: '/*' });
    const bell = await screen.findByRole('button', { name: 'Сповіщення: 2 непрочитаних' });
    await userEvent.click(bell);
    expect(await screen.findByText('Заявку відхилено')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Причина: дублікат'));
    expect(api.notifications.markRead).toHaveBeenCalledWith(1);
    await userEvent.click(screen.getByRole('button', { name: 'Позначити всі як прочитані' }));

    await userEvent.click(screen.getByRole('button', { name: 'Меню користувача' }));
    expect(screen.getByRole('link', { name: 'Мої бібліотеки' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Вийти' }));
    await waitFor(() => expect(api.auth.logout).toHaveBeenCalled());
    expect(localStorage.getItem('registry.token')).toBeNull();
    expect(await screen.findByRole('link', { name: 'Реєстрація' })).toBeInTheDocument();
  });

  it('панель порівняння з’являється після вибору бібліотеки', async () => {
    localStorage.setItem('registry.compare', JSON.stringify([{ id: 1, name: 'Axios' }]));
    renderWithProviders(<App />, { route: '/catalog', path: '/*' });
    api.meta.mockResolvedValue(META);
    expect(await screen.findByText('До порівняння:')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Скинути' }));
    expect(screen.queryByText('До порівняння:')).not.toBeInTheDocument();
  });

  it('адміністратор бачить адмін-панель із меню розділів', async () => {
    signIn(ADMIN);
    api.moderation.list.mockResolvedValue(page([]));
    renderWithProviders(<App />, { route: '/admin/moderation', path: '/*' });
    expect(await screen.findByText('Admin')).toBeInTheDocument();
    expect(await screen.findByText('Заявок немає')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Журнал дій' })).toBeInTheDocument();
  });

  it('невідома адреса показує сторінку 404', async () => {
    renderWithProviders(<App />, { route: '/unknown/page', path: '/*' });
    expect(await screen.findByText('Сторінку не знайдено')).toBeInTheDocument();
  });
});

describe('відновлення пароля та відписка', () => {
  it('запит посилання показує нейтральне повідомлення', async () => {
    api.auth.forgotPassword.mockResolvedValue({ message: 'Якщо обліковий запис існує, ми надіслали лист' });
    renderWithProviders(<ForgotPasswordPage />);
    await userEvent.click(screen.getByRole('button', { name: 'Надіслати посилання' }));
    expect(screen.getByText('Вкажіть електронну пошту')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Електронна пошта'), 'user@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Надіслати посилання' }));
    expect(await screen.findByText('Якщо обліковий запис існує, ми надіслали лист')).toBeInTheDocument();
  });

  it('встановлює новий пароль за токеном', async () => {
    api.auth.resetPassword.mockResolvedValue({});
    renderWithProviders(<ResetPasswordPage />, { route: '/reset?token=abc', path: '/reset' });
    await userEvent.type(screen.getByLabelText('Новий пароль'), 'NewPass123');
    await userEvent.type(screen.getByLabelText('Підтвердження пароля'), 'NewPass12');
    await userEvent.click(screen.getByRole('button', { name: 'Зберегти пароль' }));
    expect(screen.getByText('Паролі не збігаються')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Підтвердження пароля'), '3');
    await userEvent.click(screen.getByRole('button', { name: 'Зберегти пароль' }));
    await waitFor(() =>
      expect(api.auth.resetPassword).toHaveBeenCalledWith({ token: 'abc', password: 'NewPass123' }),
    );
  });

  it('без токена пропонує запросити нове посилання', () => {
    renderWithProviders(<ResetPasswordPage />, { route: '/reset', path: '/reset' });
    expect(screen.getByText('Посилання недійсне')).toBeInTheDocument();
  });

  it('відписка показує результат', async () => {
    api.users.unsubscribe.mockResolvedValue({ message: 'Ви відписалися від листів про нові відгуки' });
    renderWithProviders(<UnsubscribePage />, { route: '/u?token=t', path: '/u' });
    expect(await screen.findByText('Підписку скасовано')).toBeInTheDocument();
    expect(api.users.unsubscribe).toHaveBeenCalledWith('t');
  });
});

describe('особистий кабінет', () => {
  beforeEach(() => signIn());

  it('профіль: статистика, збереження змін і зміна пароля', async () => {
    api.users.update.mockResolvedValue({ user: { ...USER, displayName: 'Ірина Б.' } });
    api.users.changePassword.mockResolvedValue({ token: 'new-jwt', message: 'Пароль змінено' });
    api.users.preferences.mockResolvedValue({ user: { ...USER, notifyReviews: false } });

    renderWithProviders(<ProfilePage />);
    expect(await screen.findByText('iryna@example.com')).toBeInTheDocument();
    expect(screen.getByText('4,5')).toBeInTheDocument();

    const save = screen.getByRole('button', { name: 'Зберегти зміни' });
    expect(save).toBeDisabled();
    const name = screen.getByLabelText('Відображуване ім’я');
    await userEvent.clear(name);
    await userEvent.type(name, 'Ірина Б.');
    await userEvent.click(save);
    await waitFor(() => expect(api.users.update).toHaveBeenCalledWith({ displayName: 'Ірина Б.' }));

    await userEvent.click(screen.getByRole('button', { name: 'Змінити пароль' }));
    expect(screen.getByText('Введіть поточний пароль')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Поточний пароль'), 'Secret123');
    await userEvent.type(screen.getByLabelText('Новий пароль'), 'Another123');
    await userEvent.click(screen.getByRole('button', { name: 'Змінити пароль' }));
    await waitFor(() => expect(localStorage.getItem('registry.token')).toBe('new-jwt'));

    await userEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(api.users.preferences).toHaveBeenCalledWith({ notifyReviews: false }));
  });

  it('мої бібліотеки: вкладки за статусом, причина відхилення, видалення з підтвердженням', async () => {
    api.libraries.mine.mockResolvedValue({
      items: [
        library({ id: 1, name: 'Axios', status: 'published', pendingRequest: { id: 8, type: 'update' } }),
        library({
          id: 2,
          name: 'left-pad',
          status: 'rejected',
          rejectionReason: 'Застарілий пакет',
          pendingRequest: null,
        }),
      ],
      counts: { all: 2, published: 1, pending: 0, rejected: 1, archived: 0 },
    });
    api.libraries.remove.mockResolvedValue({});
    api.moderation.withdraw.mockResolvedValue({});

    renderWithProviders(<MyLibrariesPage />);
    expect(await screen.findByText('Зміни на модерації')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Відхилено/ }));
    expect(screen.queryByText('Axios')).not.toBeInTheDocument();
    expect(screen.getByText('Застарілий пакет')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Видалити' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Запис «left-pad» буде вилучено з каталогу.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Видалити' }));
    await waitFor(() => expect(api.libraries.remove).toHaveBeenCalledWith(2));

    await userEvent.click(screen.getByRole('tab', { name: /Усі/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Відкликати заявку' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Відкликати' }));
    await waitFor(() => expect(api.moderation.withdraw).toHaveBeenCalledWith(8));
  });

  it('мої відгуки: редагування та видалення', async () => {
    api.reviews.mine.mockResolvedValue({
      items: [
        { id: 4, rating: 3, text: 'Нормально', library: { id: 1, name: 'Axios' }, updatedAt: '2026-10-01' },
      ],
    });
    api.reviews.update.mockResolvedValue({ review: { id: 4, rating: 5, text: 'Нормально' } });
    api.reviews.remove.mockResolvedValue({});

    renderWithProviders(<MyReviewsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Редагувати' }));
    await userEvent.click(screen.getByRole('button', { name: '5 з 5' }));
    await userEvent.click(screen.getByRole('button', { name: 'Зберегти' }));
    await waitFor(() => expect(api.reviews.update).toHaveBeenCalledWith(4, { rating: 5, text: 'Нормально' }));

    await userEvent.click(screen.getByRole('button', { name: 'Видалити' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Видалити' }));
    expect(await screen.findByText('Ви ще не залишили жодного відгуку')).toBeInTheDocument();
  });

  it('збережені бібліотеки: видалення зі списку', async () => {
    api.bookmarks.list.mockResolvedValue({ items: [library()] });
    api.bookmarks.remove.mockResolvedValue({});
    renderWithProviders(<SavedPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Видалити' }));
    expect(await screen.findByText('Список порожній')).toBeInTheDocument();
  });
});

describe('адмін-панель', () => {
  beforeEach(() => signIn(ADMIN));

  it('користувачі: зміна ролі, блокування з причиною, розсилка', async () => {
    api.admin.users.mockResolvedValue(
      page([
        { ...ADMIN, librariesCount: 4, createdAt: '2026-08-01', isBlocked: false },
        { ...USER, librariesCount: 2, createdAt: '2026-09-01', isBlocked: false },
        {
          id: 5,
          displayName: 'Тарас',
          email: 't@example.com',
          role: 'user',
          librariesCount: 0,
          isBlocked: true,
          createdAt: '2026-09-02',
        },
      ]),
    );
    api.admin.changeRole.mockResolvedValue({});
    api.admin.block.mockResolvedValue({});
    api.admin.unblock.mockResolvedValue({});
    api.admin.message.mockResolvedValue({ recipients: 3, emailed: 0 });

    renderWithProviders(<UsersPage />);
    await userEvent.selectOptions(await screen.findByLabelText('Роль Ірина Бондар'), 'admin');
    await waitFor(() => expect(api.admin.changeRole).toHaveBeenCalledWith(3, 'admin'));

    await userEvent.click(screen.getByRole('button', { name: 'Заблокувати' }));
    const blockButton = within(screen.getByRole('dialog')).getByRole('button', { name: 'Заблокувати' });
    expect(blockButton).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Причина блокування'), 'Спам у відгуках');
    await userEvent.click(blockButton);
    await waitFor(() => expect(api.admin.block).toHaveBeenCalledWith(3, 'Спам у відгуках'));

    await userEvent.click(screen.getByRole('button', { name: 'Розблокувати' }));
    await waitFor(() => expect(api.admin.unblock).toHaveBeenCalledWith(5));

    await userEvent.click(screen.getByRole('button', { name: 'Повідомлення всім' }));
    await userEvent.type(screen.getByLabelText('Заголовок'), 'Оновлення');
    await userEvent.type(screen.getByLabelText('Текст повідомлення'), 'Додано порівняння бібліотек');
    await userEvent.click(screen.getByRole('button', { name: 'Надіслати' }));
    await waitFor(() =>
      expect(api.admin.message).toHaveBeenCalledWith({
        title: 'Оновлення',
        message: 'Додано порівняння бібліотек',
        sendEmail: false,
        userId: undefined,
      }),
    );
  });

  it('аналітика: показники, діаграма, топ авторів і зміна періоду', async () => {
    api.admin.stats.mockResolvedValue({
      period: { from: '2026-09-17', to: '2026-10-16' },
      totals: {
        libraries: 30,
        users: 7,
        activeUsers: 6,
        requests: 12,
        pendingRequests: 3,
        uptimeSeconds: 7260,
      },
      series: [{ date: '2026-10-15', requests: 2, registrations: 1 }],
      topAuthors: [{ id: 7, displayName: 'Олена Коваль', email: 'olena@example.com', libraries: 5 }],
    });
    renderWithProviders(<StatsPage />);
    expect(await screen.findByText('2 год 1 хв')).toBeInTheDocument();
    expect(screen.getByText('Олена Коваль')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '7 днів' }));
    await waitFor(() => expect(api.admin.stats).toHaveBeenCalledTimes(2));
  });

  it('журнал дій: таблиця подій і фільтр за типом', async () => {
    api.admin.audit.mockResolvedValue(
      page([
        {
          id: 1,
          action: 'user.block',
          details: { reason: 'Спам' },
          ip: '10.0.0.1',
          createdAt: '2026-10-01',
          user: { displayName: 'Адміністратор' },
        },
        {
          id: 2,
          action: 'auth.login_failed',
          details: { email: 'x@y.z' },
          ip: null,
          createdAt: '2026-10-02',
          user: null,
        },
      ]),
    );
    renderWithProviders(<AuditPage />);
    expect(await screen.findByText('Блокування')).toBeInTheDocument();
    expect(screen.getByText('Гість')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Тип дії'), 'user.block');
    await waitFor(() =>
      expect(api.admin.audit).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'user.block' })),
    );
  });

  it('налаштування: теги, екосистеми та архівування', async () => {
    api.admin.tags.mockResolvedValue({ items: [{ id: 1, name: 'web', usage: 3 }] });
    api.admin.ecosystems.mockResolvedValue({
      items: [
        {
          id: 1,
          name: 'JavaScript',
          packageManager: 'npm',
          installTemplate: 'npm install {package}',
          usage: 8,
        },
      ],
    });
    api.admin.createTag.mockResolvedValue({});
    api.admin.deleteTag.mockResolvedValue({});
    api.admin.createEcosystem.mockResolvedValue({});
    api.admin.archive.mockResolvedValueOnce({
      count: 2,
      archived: 0,
      preview: [
        { id: 1, name: 'Old' },
        { id: 2, name: 'Older' },
      ],
    });
    api.admin.archive.mockResolvedValueOnce({ count: 2, archived: 2, preview: [] });

    renderWithProviders(<SettingsPage />);
    await userEvent.type(await screen.findByLabelText('Новий тег'), 'cli');
    await userEvent.click(screen.getAllByRole('button', { name: 'Додати' })[0]);
    await waitFor(() => expect(api.admin.createTag).toHaveBeenCalledWith('cli'));

    await userEvent.click(screen.getByRole('button', { name: 'Видалити тег web' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Видалити' }));
    await waitFor(() => expect(api.admin.deleteTag).toHaveBeenCalledWith(1));

    expect(await screen.findByText('npm install {package}')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Назва екосистеми'), 'Kotlin');
    await userEvent.type(screen.getByLabelText('Менеджер пакетів'), 'Gradle');
    await userEvent.type(screen.getByLabelText('Шаблон команди'), "implementation '{{package}'");
    await userEvent.click(screen.getAllByRole('button', { name: 'Додати' })[1]);
    await waitFor(() => expect(api.admin.createEcosystem).toHaveBeenCalled());

    const date = screen.getByLabelText('Без активності з');
    await userEvent.type(date, '2025-06-01');
    await userEvent.click(screen.getByRole('button', { name: 'Знайти записи' }));
    expect(await screen.findByText('Old, Older')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Архівувати 2' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Архівувати' }));
    await waitFor(() => expect(api.admin.archive).toHaveBeenLastCalledWith({ inactiveSince: '2025-06-01' }));
  });
});
