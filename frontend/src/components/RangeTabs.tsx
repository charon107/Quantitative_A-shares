const RANGES = [
  { key: "1M", label: "1月", days: 30 },
  { key: "3M", label: "3月", days: 90 },
  { key: "6M", label: "6月", days: 180 },
  { key: "1Y", label: "1年", days: 365 },
  { key: "ALL", label: "全部", days: 0 },
] as const;

export type RangeKey = (typeof RANGES)[number]["key"];
export const rangeDays = (k: RangeKey) => RANGES.find((r) => r.key === k)!.days;

export function RangeTabs({ value, onChange }: { value: RangeKey; onChange: (k: RangeKey) => void }) {
  return (
    <div
      role="tablist"
      aria-label="时间范围"
      className="inline-flex rounded-xl border border-line bg-panel2 p-1"
    >
      {RANGES.map((r) => {
        const active = value === r.key;
        return (
          <button
            key={r.key}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(r.key)}
            className={`min-h-[30px] rounded-lg px-3 py-1 text-xs font-medium transition active:scale-[0.98] ${
              active ? "bg-panel text-clay shadow-soft" : "text-muted hover:text-ink"
            }`}
          >
            {r.label}
          </button>
        );
      })}
    </div>
  );
}
