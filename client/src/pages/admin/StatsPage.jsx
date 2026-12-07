/**
 * Аналітика адміністратора (FR-22): зведені показники, стовпчикова діаграма
 * активності за період, топ-5 авторів, експорт у CSV.
 * @module pages/admin/StatsPage
 */
import { useState } from 'react';
import { api } from '../../api/index.js';
import { ErrorMessage, Spinner } from '../../components/ui.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { formatDuration } from '../../utils/format.js';

const PERIODS = [7, 30, 90];
const DAY = 24 * 60 * 60 * 1000;
const isoDay = (date) => date.toISOString().slice(0, 10);

/**
 * Згрупована стовпчикова діаграма у вигляді SVG без сторонніх бібліотек.
 * @param {{series: {date: string, requests: number, registrations: number}[]}} props
 */
export function ActivityChart({ series }) {
  const width = 720;
  const height = 220;
  const padding = { top: 12, right: 8, bottom: 28, left: 28 };
  const max = Math.max(1, ...series.flatMap((item) => [item.requests, item.registrations]));
  const step = (width - padding.left - padding.right) / series.length;
  const bar = Math.max(2, step / 2 - 2);
  const y = (value) => height - padding.bottom - (value / max) * (height - padding.top - padding.bottom);
  const labelEvery = Math.ceil(series.length / 10);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full"
      role="img"
      aria-label="Активність за днями: заявки та реєстрації"
    >
      {[0, 0.5, 1].map((fraction) => (
        <g key={fraction}>
          <line
            x1={padding.left}
            x2={width - padding.right}
            y1={y(max * fraction)}
            y2={y(max * fraction)}
            stroke="#e2e8f0"
          />
          <text x={padding.left - 6} y={y(max * fraction) + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
            {Math.round(max * fraction)}
          </text>
        </g>
      ))}
      {series.map((item, index) => {
        const x = padding.left + index * step + (step - bar * 2) / 2;
        return (
          <g key={item.date}>
            <rect
              x={x}
              y={y(item.requests)}
              width={bar}
              height={height - padding.bottom - y(item.requests)}
              fill="#4f46e5"
              rx="1"
            >
              <title>{`${item.date}: заявок ${item.requests}`}</title>
            </rect>
            <rect
              x={x + bar}
              y={y(item.registrations)}
              width={bar}
              height={height - padding.bottom - y(item.registrations)}
              fill="#38bdf8"
              rx="1"
            >
              <title>{`${item.date}: реєстрацій ${item.registrations}`}</title>
            </rect>
            {index % labelEvery === 0 && (
              <text x={x + bar} y={height - 10} textAnchor="middle" fontSize="10" fill="#64748b">
                {item.date.slice(5).split('-').reverse().join('.')}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default function StatsPage() {
  const toast = useToast();
  const [days, setDays] = useState(30);
  const period = { from: isoDay(new Date(Date.now() - (days - 1) * DAY)), to: isoDay(new Date()) };
  const { data, loading, error, reload } = useAsync(() => api.admin.stats(period), [days]);

  const exportCsv = async () => {
    try {
      const blob = await api.admin.exportCsv(period);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `statistics_${period.from}_${period.to}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.show(err.message, 'error');
    }
  };

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorMessage error={error} onRetry={reload} />;

  const cards = [
    ['Бібліотек у каталозі', data.totals.libraries],
    ['Активних користувачів', data.totals.activeUsers],
    ['Заявок за період', data.totals.requests],
    ['Uptime сервера', formatDuration(data.totals.uptimeSeconds)],
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Аналітика</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex rounded-lg border border-slate-300 bg-white p-0.5"
            role="group"
            aria-label="Період"
          >
            {PERIODS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={days === value}
                onClick={() => setDays(value)}
                className={`rounded-md px-3 py-1 text-xs font-medium ${days === value ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
              >
                {value} днів
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={exportCsv}>
            Експорт CSV
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="card p-5">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-1 text-3xl font-semibold text-slate-900">{value}</p>
          </div>
        ))}
      </div>

      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-900">Активність за {days} днів</h2>
          <span className="flex gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-brand-600" /> Заявки
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" /> Реєстрації
            </span>
          </span>
        </div>
        <ActivityChart series={data.series} />
      </section>

      <section className="card overflow-x-auto">
        <h2 className="px-5 pt-5 font-semibold text-slate-900">Топ-5 активних авторів</h2>
        <table className="mt-3 min-w-full">
          <thead>
            <tr>
              <th className="table-head">#</th>
              <th className="table-head">Користувач</th>
              <th className="table-head">E-mail</th>
              <th className="table-head text-right">Опубліковано бібліотек</th>
            </tr>
          </thead>
          <tbody>
            {data.topAuthors.map((author, index) => (
              <tr key={author.id}>
                <td className="table-cell text-slate-400">{index + 1}</td>
                <td className="table-cell font-medium">{author.displayName}</td>
                <td className="table-cell text-slate-500">{author.email}</td>
                <td className="table-cell text-right font-semibold">{author.libraries}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
