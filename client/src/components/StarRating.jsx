/**
 * Шкала з п'яти зірок: режим відображення (дробовий рейтинг) та режим вибору оцінки.
 * @module components/StarRating
 */
import { useState } from 'react';

const STARS = [1, 2, 3, 4, 5];

/**
 * @param {{value: number, onChange?: (value: number) => void, size?: 'sm'|'md'|'lg', label?: string}} props
 */
export function StarRating({ value = 0, onChange, size = 'md', label = 'Оцінка' }) {
  const [hover, setHover] = useState(0);
  const sizes = { sm: 'text-sm', md: 'text-lg', lg: 'text-2xl' };
  const interactive = typeof onChange === 'function';
  const shown = hover || value;

  if (!interactive) {
    // Відсоток заповнення верхнього шару зірок відповідає дробовому рейтингу
    const percent = Math.max(0, Math.min(100, (value / 5) * 100));
    return (
      <span
        className={`relative inline-block leading-none ${sizes[size]}`}
        aria-label={`${label}: ${value} з 5`}
      >
        <span className="text-slate-300">★★★★★</span>
        <span
          className="absolute inset-0 overflow-hidden whitespace-nowrap text-amber-400"
          style={{ width: `${percent}%` }}
        >
          ★★★★★
        </span>
      </span>
    );
  }

  return (
    <div
      className={`inline-flex ${sizes[size]}`}
      role="group"
      aria-label={label}
      onMouseLeave={() => setHover(0)}
    >
      {STARS.map((star) => (
        <button
          key={star}
          type="button"
          aria-pressed={value === star}
          aria-label={`${star} з 5`}
          className={`px-0.5 leading-none transition ${star <= shown ? 'text-amber-400' : 'text-slate-300'} hover:scale-110`}
          onMouseEnter={() => setHover(star)}
          onClick={() => onChange(star)}
        >
          ★
        </button>
      ))}
    </div>
  );
}
