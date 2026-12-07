/**
 * Спеціалізовані елементи форм: індикатор надійності пароля та введення тегів.
 * @module components/forms
 */
import { useState } from 'react';
import { LIMITS, normalizeTag, passwordStrength } from '@registry/shared';

const STRENGTH_LABELS = ['Дуже слабкий', 'Слабкий', 'Середній', 'Добрий', 'Надійний'];
const STRENGTH_COLORS = ['bg-slate-200', 'bg-red-500', 'bg-amber-500', 'bg-lime-500', 'bg-emerald-500'];

/** Чотири блоки, що заповнюються в міру виконання вимог до пароля. */
export function PasswordStrength({ password }) {
  const score = passwordStrength(password);
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1" data-testid="strength-bars">
        {[1, 2, 3, 4].map((level) => (
          <span
            key={level}
            data-filled={level <= score}
            className={`h-1.5 flex-1 rounded-full ${level <= score ? STRENGTH_COLORS[score] : 'bg-slate-200'}`}
          />
        ))}
      </div>
      <p className="mt-1 text-xs text-slate-500">Надійність: {STRENGTH_LABELS[score]}</p>
    </div>
  );
}

/**
 * Введення тегів: тег додається натисканням Enter або коми, відображається «чипом» із хрестиком.
 * Пропонуються лише теги з дозволеного переліку.
 * @param {{id: string, value: string[], onChange: (tags: string[]) => void, suggestions: string[], invalid?: boolean}} props
 */
export function TagInput({ id, value, onChange, suggestions, invalid }) {
  const [draft, setDraft] = useState('');
  const [hint, setHint] = useState('');

  const addTag = (raw) => {
    const tag = normalizeTag(raw);
    if (!tag) return;
    if (!suggestions.includes(tag)) {
      setHint(`Тег «${tag}» відсутній у переліку дозволених`);
      return;
    }
    if (value.length >= LIMITS.TAGS_MAX) {
      setHint(`Не більше ${LIMITS.TAGS_MAX} тегів`);
      return;
    }
    if (!value.includes(tag)) onChange([...value, tag]);
    setDraft('');
    setHint('');
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTag(draft);
    } else if (event.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div>
      <div className={`input flex flex-wrap items-center gap-1.5 ${invalid ? 'input-error' : ''}`}>
        {value.map((tag) => (
          <span key={tag} className="chip">
            {tag}
            <button
              type="button"
              aria-label={`Видалити тег ${tag}`}
              className="ml-0.5 text-brand-500 hover:text-brand-900"
              onClick={() => onChange(value.filter((item) => item !== tag))}
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          list={`${id}-options`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => draft && addTag(draft)}
          placeholder={value.length ? '' : 'Введіть тег і натисніть Enter'}
          className="min-w-[8rem] flex-1 border-0 p-0 text-sm focus:outline-none focus:ring-0"
        />
        <datalist id={`${id}-options`}>
          {suggestions
            .filter((tag) => !value.includes(tag))
            .map((tag) => (
              <option key={tag} value={tag} aria-label={tag} />
            ))}
        </datalist>
      </div>
      {hint && <p className="mt-1 text-xs text-amber-700">{hint}</p>}
    </div>
  );
}
