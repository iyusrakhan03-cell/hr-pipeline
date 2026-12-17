// Horizontal bar chart for reports: one series, one hue, thin bars (≤24px) with a
// 4px rounded end, the value at the bar tip, a hover tooltip on each row, and
// a table view underneath so nothing relies on reading bar lengths alone.

export type BarRow = { label: string; value: number; display?: string; hint?: string };

export default function Bars({ rows, unit = "", max }: { rows: BarRow[]; unit?: string; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <div>
      <div className="space-y-2.5" role="list">
        {rows.map((r) => {
          const pct = Math.max((r.value / top) * 100, r.value > 0 ? 1.5 : 0);
          const shown = r.display ?? `${r.value}${unit}`;
          return (
            <div
              key={r.label}
              role="listitem"
              aria-label={`${r.label}: ${shown}${r.hint ? `, ${r.hint}` : ""}`}
              title={`${r.label}: ${shown}${r.hint ? ` (${r.hint})` : ""}`}
              className="group grid grid-cols-[9rem_1fr] items-center gap-3 rounded-md px-1 py-0.5 hover:bg-slate-50"
            >
              <span className="truncate text-right text-sm text-slate-600">{r.label}</span>
              <span className="flex items-center gap-2">
                <span
                  className="h-5 shrink-0 rounded-r-[4px] transition-opacity group-hover:opacity-80"
                  style={{ width: `${pct * 0.8}%`, background: "#257de0" }}
                />
                <span className="whitespace-nowrap text-sm font-medium text-slate-800">{shown}</span>
              </span>
            </div>
          );
        })}
      </div>
      <details className="mt-3 text-xs text-slate-500">
        <summary className="cursor-pointer select-none hover:text-slate-700">Show as table</summary>
        <table className="mt-2 w-full">
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="py-1 text-slate-600">{r.label}</td>
                <td className="py-1 text-right font-medium text-slate-800">{r.display ?? `${r.value}${unit}`}</td>
                <td className="py-1 pl-3 text-slate-500">{r.hint ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
