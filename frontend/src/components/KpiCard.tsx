import { signArrow, signClass } from "../lib/format";

interface Props {
  label: string;
  value: string;
  tone?: "up" | "down" | "neutral" | "clay";
  delta?: number | null;
  deltaText?: string;
}

const toneClass: Record<string, string> = {
  up: "text-up",
  down: "text-down",
  neutral: "text-ink",
  clay: "text-clay",
};

export function KpiCard({ label, value, tone = "neutral", delta, deltaText }: Props) {
  const arrow = signArrow(delta);
  return (
    <div className="card card-pad">
      <div className="text-[13px] font-medium text-muted">{label}</div>
      <div className={`mt-1.5 text-2xl font-semibold tracking-tight nums sm:text-[28px] ${toneClass[tone]}`}>
        {value}
      </div>
      {(delta != null || deltaText) && (
        <div className={`mt-1 flex items-center gap-1 text-[13px] font-medium nums ${signClass(delta)}`}>
          {arrow && <span aria-hidden className="text-[11px]">{arrow}</span>}
          <span>{deltaText}</span>
        </div>
      )}
    </div>
  );
}
