import { useState } from "react";
import type { ReactNode } from "react";
import { useCompanyInfo } from "../api/client";
import { Empty, Loading } from "./States";

function Field({ label, value }: { label: string; value: ReactNode }) {
  if (value == null || value === "") return null;
  return (
    <div className="py-1.5">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-0.5 text-sm font-medium text-ink">{value}</div>
    </div>
  );
}

function fmtCapital(v: number | null): string | null {
  if (v == null) return null;
  return v >= 10000 ? `${(v / 10000).toFixed(2)} 亿元` : `${v.toLocaleString("zh-CN")} 万元`;
}

function fmtEmployees(v: number | null): string | null {
  if (v == null) return null;
  return v >= 10000 ? `${(v / 10000).toFixed(1)} 万人` : `${v.toLocaleString("zh-CN")} 人`;
}

export function CompanyInfoPanel({ code, compact = false }: { code: string; compact?: boolean }) {
  const q = useCompanyInfo(code);
  const [showFull, setShowFull] = useState(false);

  if (q.isLoading) return <Loading label="加载公司档案…" />;
  if (q.error || !q.data) return <Empty label="该股票暂无公司档案信息" />;
  const c = q.data;

  return (
    <div className="space-y-5">
      {c.fullname && (
        <div>
          <div className="text-xs text-muted">公司全称</div>
          <div className="mt-0.5 text-sm font-semibold text-ink">{c.fullname}</div>
        </div>
      )}

      <div
        className={
          compact
            ? "grid grid-cols-2 gap-x-4 gap-y-2 border-y border-line/70 py-3"
            : "grid grid-cols-2 gap-x-8 gap-y-3 border-y border-line/70 py-4 md:grid-cols-4"
        }
      >
        <Field label="所属行业" value={c.industry} />
        <Field label="地域" value={c.area} />
        <Field label="市场" value={c.market} />
        <Field label="上市日期" value={c.list_date} />
        <Field label="注册资本" value={fmtCapital(c.reg_capital)} />
        <Field label="员工人数" value={fmtEmployees(c.employees)} />
        <Field label="董事长" value={c.chairman} />
        <Field label="董秘" value={c.secretary} />
        <Field label="注册地" value={[c.province, c.city].filter(Boolean).join(" · ") || null} />
        <Field
          label="官网"
          value={
            c.website ? (
              <a
                href={/^https?:/.test(c.website) ? c.website : `http://${c.website}`}
                target="_blank"
                rel="noreferrer"
                className="break-all text-clay hover:underline"
              >
                {c.website}
              </a>
            ) : null
          }
        />
      </div>

      {c.main_business && (
        <div>
          <div className="text-xs font-medium text-muted">主营业务</div>
          <p className="mt-1 text-sm leading-relaxed text-ink">{c.main_business}</p>
        </div>
      )}

      {c.introduction && (
        <div>
          <div className="text-xs font-medium text-muted">公司简介</div>
          <p className={`mt-1 text-sm leading-relaxed text-ink/90 ${showFull ? "" : compact ? "line-clamp-4" : "line-clamp-3"}`}>
            {c.introduction}
          </p>
          {c.introduction.length > 100 && (
            <button
              onClick={() => setShowFull((v) => !v)}
              className="mt-1 inline-flex min-h-[30px] items-center text-xs font-medium text-clay hover:underline"
            >
              {showFull ? "收起简介" : "展开全文"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
