import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DiffView } from '../src/components/DiffView.jsx';
import { ActiveFilters, FilterPanel } from '../src/components/FilterPanel.jsx';
import { PasswordStrength, TagInput } from '../src/components/forms.jsx';
import { InstallCommand } from '../src/components/InstallCommand.jsx';
import { LibraryCard } from '../src/components/LibraryCard.jsx';
import { ConfirmModal } from '../src/components/Modal.jsx';
import { Pagination } from '../src/components/Pagination.jsx';
import { StarRating } from '../src/components/StarRating.jsx';
import { EmptyState, ErrorMessage, Field, StatusBadge, VerifiedBadge } from '../src/components/ui.jsx';
import { ROUTER_FUTURE } from '../src/router.js';
import { META, library } from './mocks/api.js';
import { renderWithProviders } from './render.jsx';

vi.mock('../src/api/index.js', async () => import('./mocks/api.js'));

describe('StarRating', () => {
  it('у режимі відображення підписує рейтинг для читачів екрана', () => {
    render(<StarRating value={4.5} />);
    expect(screen.getByLabelText('Оцінка: 4.5 з 5')).toBeInTheDocument();
  });

  it('у режимі вибору повертає обрану оцінку', async () => {
    const onChange = vi.fn();
    render(<StarRating value={2} onChange={onChange} />);
    expect(screen.getByRole('button', { name: '2 з 5' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: '4 з 5' }));
    expect(onChange).toHaveBeenCalledWith(4);
  });
});

describe('Pagination', () => {
  it('не відображається для однієї сторінки', () => {
    const { container } = render(<Pagination page={1} totalPages={1} onChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('блокує «Попередня» на першій сторінці та перемикає сторінки', async () => {
    const onChange = vi.fn();
    render(<Pagination page={1} totalPages={5} onChange={onChange} />);
    expect(screen.getByText('Сторінка 1 з 5')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '← Попередня' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Наступна →' }));
    await userEvent.click(screen.getByRole('button', { name: '5' }));
    expect(onChange.mock.calls).toEqual([[2], [5]]);
  });
});

describe('PasswordStrength', () => {
  it('заповнює блоки відповідно до надійності пароля', () => {
    const { rerender } = render(<PasswordStrength password="abc" />);
    const filled = () => screen.getByTestId('strength-bars').querySelectorAll('[data-filled="true"]').length;
    expect(filled()).toBe(0);
    rerender(<PasswordStrength password="Abcdef1!" />);
    expect(filled()).toBe(4);
    expect(screen.getByText('Надійність: Надійний')).toBeInTheDocument();
  });
});

describe('TagInput', () => {
  it('додає дозволений тег за Enter і видаляє його хрестиком', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <TagInput id="tags" value={[]} onChange={onChange} suggestions={['web', 'http']} />,
    );
    await userEvent.type(screen.getByRole('combobox'), 'Web{Enter}');
    expect(onChange).toHaveBeenCalledWith(['web']);

    rerender(<TagInput id="tags" value={['web']} onChange={onChange} suggestions={['web', 'http']} />);
    await userEvent.click(screen.getByRole('button', { name: 'Видалити тег web' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('не додає тег, відсутній у переліку дозволених', async () => {
    const onChange = vi.fn();
    render(<TagInput id="tags" value={[]} onChange={onChange} suggestions={['web']} />);
    await userEvent.type(screen.getByRole('combobox'), 'blockchain{Enter}');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('Тег «blockchain» відсутній у переліку дозволених')).toBeInTheDocument();
  });

  it('видаляє останній тег клавішею Backspace у порожньому полі', async () => {
    const onChange = vi.fn();
    render(<TagInput id="tags" value={['web', 'http']} onChange={onChange} suggestions={['web', 'http']} />);
    await userEvent.type(screen.getByRole('combobox'), '{Backspace}');
    expect(onChange).toHaveBeenCalledWith(['web']);
  });
});

describe('ConfirmModal', () => {
  it('викликає підтвердження та скасування; Escape закриває вікно', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmModal
        open
        title="Видалити?"
        message="Дію не можна скасувати"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByRole('dialog')).toHaveTextContent('Дію не можна скасувати');
    await userEvent.click(screen.getByRole('button', { name: 'Підтвердити' }));
    await userEvent.click(screen.getByRole('button', { name: 'Скасувати' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('не рендериться, коли закрите', () => {
    render(<ConfirmModal open={false} title="x" message="y" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('DiffView', () => {
  const changes = [
    { field: 'version', label: 'Версія', before: '1.0.0', after: '1.1.0' },
    {
      field: 'description',
      label: 'Опис',
      before: 'Легка бібліотека',
      after: 'Легка й швидка бібліотека',
      segments: [
        { type: 'equal', value: 'Легка ' },
        { type: 'added', value: 'й швидка ' },
        { type: 'equal', value: 'бібліотека' },
      ],
    },
  ];

  it('показує поточне та запропоноване значення з підсвіченням доданого тексту', () => {
    render(<DiffView changes={changes} />);
    expect(screen.getByText('1.1.0')).toBeInTheDocument();
    expect(screen.getByText('й швидка')).toHaveClass('bg-emerald-100');
  });

  it('дозволяє обирати поля для часткового схвалення', async () => {
    const onToggle = vi.fn();
    render(<DiffView changes={changes} selected={['version']} onToggle={onToggle} />);
    expect(screen.getByLabelText('Схвалити поле Версія')).toBeChecked();
    await userEvent.click(screen.getByLabelText('Схвалити поле Опис'));
    expect(onToggle).toHaveBeenCalledWith('description');
  });

  it('повідомляє про відсутність змін', () => {
    render(<DiffView changes={[]} />);
    expect(screen.getByText('Змін не виявлено.')).toBeInTheDocument();
  });
});

describe('FilterPanel і ActiveFilters', () => {
  const filters = { ecosystem: ['1'], license: [], tags: [], minRating: '4' };
  const facets = { ecosystems: { 1: 3, 2: 1 }, licenses: { MIT: 3 }, tags: { http: 2 }, ratings: { 4: 2 } };

  it('показує лічильники та передає зміни фільтрів', async () => {
    const onToggle = vi.fn();
    const onRating = vi.fn();
    render(
      <FilterPanel meta={META} facets={facets} filters={filters} onToggle={onToggle} onRating={onRating} />,
    );
    expect(screen.getByLabelText('JavaScript')).toBeChecked();
    await userEvent.click(screen.getByLabelText('Python'));
    await userEvent.click(screen.getByLabelText('http'));
    await userEvent.click(screen.getByRole('button', { name: 'Будь-який рейтинг' }));
    expect(onToggle.mock.calls).toEqual([
      ['ecosystem', '2'],
      ['tags', 'http'],
    ]);
    expect(onRating).toHaveBeenCalledWith(undefined);
  });

  it('прибирає окремий фільтр або всі одразу', async () => {
    const onRemove = vi.fn();
    const onReset = vi.fn();
    render(
      <ActiveFilters
        chips={[{ key: 'tags', value: 'web', label: '#web' }]}
        onRemove={onRemove}
        onReset={onReset}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати фільтр #web' }));
    await userEvent.click(screen.getByRole('button', { name: 'Скинути всі' }));
    expect(onRemove).toHaveBeenCalledWith('tags', 'web');
    expect(onReset).toHaveBeenCalled();
  });
});

describe('LibraryCard', () => {
  it('виділяє терміни запиту та показує кількість відгуків', () => {
    renderWithProviders(<LibraryCard library={library()} query="клієнт" />);
    expect(screen.getByText('клієнт').tagName).toBe('MARK');
    expect(screen.getByText('(2 відгуки)')).toBeInTheDocument();
    expect(screen.getByLabelText('Верифіковано')).toBeInTheDocument();
  });

  it('не дає додати до порівняння більше трьох бібліотек', async () => {
    localStorage.setItem(
      'registry.compare',
      JSON.stringify([
        { id: 10, name: 'A' },
        { id: 11, name: 'B' },
        { id: 12, name: 'C' },
      ]),
    );
    renderWithProviders(<LibraryCard library={library()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Порівняти' }));
    expect(await screen.findByText('Можна порівнювати до 3 бібліотек одночасно')).toBeInTheDocument();
  });

  it('додає та прибирає бібліотеку з порівняння', async () => {
    renderWithProviders(<LibraryCard library={library()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Порівняти' }));
    expect(screen.getByRole('button', { name: '✓ У порівнянні' })).toHaveAttribute('aria-pressed', 'true');
    expect(JSON.parse(localStorage.getItem('registry.compare'))).toEqual([{ id: 1, name: 'Axios' }]);
    await userEvent.click(screen.getByRole('button', { name: '✓ У порівнянні' }));
    expect(JSON.parse(localStorage.getItem('registry.compare'))).toEqual([]);
  });
});

describe('дрібні елементи інтерфейсу', () => {
  it('відображають статуси, помилки та порожній стан', async () => {
    const onRetry = vi.fn();
    render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <StatusBadge status="pending" />
        <StatusBadge status="partially_approved" kind="moderation" />
        <VerifiedBadge verified={false} />
        <ErrorMessage error={{ message: 'Сервер недоступний' }} onRetry={onRetry} />
        <EmptyState title="Порожньо" description="Немає записів" />
        <Field id="f" label="Поле" error="Помилка поля">
          <input id="f" />
        </Field>
        <InstallCommand command="pip install requests" packageManager="pip" />
      </MemoryRouter>,
    );
    expect(screen.getByText('На модерації')).toBeInTheDocument();
    expect(screen.getByText('Схвалено частково')).toBeInTheDocument();
    expect(screen.queryByLabelText('Верифіковано')).not.toBeInTheDocument();
    expect(screen.getByText('Помилка поля')).toBeInTheDocument();
    expect(screen.getByText('pip install requests')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Повторити' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('копіює команду встановлення в буфер обміну', async () => {
    const user = userEvent.setup();
    render(<InstallCommand command="npm install axios" packageManager="npm" />);
    await user.click(screen.getByRole('button', { name: 'Копіювати' }));
    expect(await navigator.clipboard.readText()).toBe('npm install axios');
    expect(screen.getByRole('button', { name: 'Скопійовано ✓' })).toBeInTheDocument();
  });
});
