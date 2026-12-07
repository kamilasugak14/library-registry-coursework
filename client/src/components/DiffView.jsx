/**
 * Порівняння поточної та запропонованої версій запису для модерації змін.
 * Для опису використовується пословна різниця, обчислена сервером алгоритмом LCS.
 * @module components/DiffView
 */

function Segments({ segments, side }) {
  return segments
    .filter(
      (segment) =>
        segment.type === 'equal' ||
        (side === 'before' ? segment.type === 'removed' : segment.type === 'added'),
    )
    .map((segment, index) => {
      if (segment.type === 'equal') {
        // eslint-disable-next-line react/no-array-index-key
        return <span key={index}>{segment.value}</span>;
      }
      const style =
        segment.type === 'added' ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-900 line-through';
      return (
        // eslint-disable-next-line react/no-array-index-key
        <span key={index} className={`rounded px-0.5 ${style}`}>
          {segment.value}
        </span>
      );
    });
}

/**
 * @param {{changes: {field: string, label: string, before: unknown, after: unknown, segments?: object[]}[],
 *          selected?: string[], onToggle?: (field: string) => void}} props
 */
export function DiffView({ changes, selected, onToggle }) {
  if (!changes.length) return <p className="text-sm text-slate-500">Змін не виявлено.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full text-sm">
        <thead>
          <tr>
            {onToggle && <th className="table-head w-10">Схв.</th>}
            <th className="table-head">Поле</th>
            <th className="table-head">Поточне значення</th>
            <th className="table-head">Запропоноване значення</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change) => (
            <tr key={change.field} className="align-top">
              {onToggle && (
                <td className="table-cell">
                  <input
                    type="checkbox"
                    aria-label={`Схвалити поле ${change.label}`}
                    className="h-4 w-4 rounded border-slate-300 text-brand-600"
                    checked={selected.includes(change.field)}
                    onChange={() => onToggle(change.field)}
                  />
                </td>
              )}
              <td className="table-cell whitespace-nowrap font-medium text-slate-700">{change.label}</td>
              <td className="table-cell text-slate-600">
                {change.segments ? (
                  <Segments segments={change.segments} side="before" />
                ) : (
                  String(change.before ?? '–')
                )}
              </td>
              <td className="table-cell text-slate-900">
                {change.segments ? (
                  <Segments segments={change.segments} side="after" />
                ) : (
                  <span className="rounded bg-emerald-50 px-1">{String(change.after ?? '–')}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
