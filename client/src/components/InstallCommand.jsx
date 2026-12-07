/**
 * Команда встановлення пакета з кнопкою копіювання в буфер обміну.
 * @module components/InstallCommand
 */
import { useState } from 'react';

export function InstallCommand({ command, packageManager }) {
  const [copied, setCopied] = useState(false);
  if (!command) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Встановлення ({packageManager})
      </p>
      <div className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-3 font-mono text-sm text-slate-100">
        <span className="select-none text-slate-500">$</span>
        <code className="flex-1 overflow-x-auto whitespace-nowrap">{command}</code>
        <button
          type="button"
          onClick={copy}
          className="rounded px-2 py-1 text-xs text-slate-300 hover:bg-slate-700 hover:text-white"
        >
          {copied ? 'Скопійовано ✓' : 'Копіювати'}
        </button>
      </div>
    </div>
  );
}
