import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useSearch } from "../api/client";
import { IconClose, IconSearch } from "./Icons";

interface SearchBoxProps {
  onPick: (code: string) => void;
  placeholder?: string;
  compact?: boolean;
  /** 注册全局 ⌘K / Ctrl+K 快捷键聚焦（仅用于顶部全局搜索栏） */
  enableShortcut?: boolean;
  className?: string;
}

export function SearchBox({
  onPick,
  placeholder = "搜索股票代码或名称…",
  compact = false,
  enableShortcut = false,
  className = "",
}: SearchBoxProps) {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  // 防抖：停止输入 220ms 后查询
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 220);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    setActiveIdx(0);
  }, [q]);

  // 点击外部关闭下拉
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  // 全局 ⌘K / Ctrl+K 快捷聚焦（designing-for-macos.md / search-fields.md）
  useEffect(() => {
    if (!enableShortcut) return;
    const onGlobalKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, [enableShortcut]);

  const { data, isFetching } = useSearch(q);
  const results = data ?? [];

  const pick = (code: string) => {
    onPick(code);
    setOpen(false);
    setText("");
    setQ("");
    inputRef.current?.blur();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActiveIdx((i) => Math.min(i + 1, Math.max(0, results.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && open && results[activeIdx]) {
      e.preventDefault();
      pick(results[activeIdx].code);
    } else if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  return (
    <div ref={boxRef} className={`relative w-full ${compact ? "max-w-xs" : "max-w-md"} ${className}`}>
      <div className="relative flex items-center">
        <IconSearch
          size={15}
          className="pointer-events-none absolute left-3.5 text-muted"
        />
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={open && !!q}
          aria-controls={listId}
          aria-label={placeholder}
          placeholder={placeholder}
          className={`w-full rounded-xl border border-line bg-panel pl-9 text-sm text-ink placeholder:text-muted shadow-soft outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20 ${
            compact ? "min-h-[36px] py-1.5 pr-16" : "min-h-[42px] py-2 pr-10"
          }`}
        />
        {text ? (
          <button
            type="button"
            onClick={() => {
              setText("");
              setQ("");
              inputRef.current?.focus();
            }}
            aria-label="清空搜索"
            className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-lg text-muted transition hover:bg-panel2 hover:text-ink"
          >
            <IconClose size={14} />
          </button>
        ) : enableShortcut ? (
          <kbd className="pointer-events-none absolute right-2.5 hidden rounded-md border border-line bg-panel2 px-1.5 py-0.5 text-[11px] font-medium text-muted sm:inline-block">
            ⌘K
          </kbd>
        ) : null}
      </div>

      {open && q && (
        <div
          id={listId}
          role="listbox"
          className="glass-surface absolute z-40 mt-2 max-h-80 w-full overflow-auto rounded-xl border border-line shadow-lift"
        >
          {isFetching && <div className="px-4 py-3 text-sm text-muted">搜索中…</div>}
          {!isFetching && results.length === 0 && (
            <div className="px-4 py-3 text-sm text-muted">未找到匹配的股票，请尝试代码或简称</div>
          )}
          {results.map((row, idx) => (
            <button
              key={row.code}
              role="option"
              aria-selected={idx === activeIdx}
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => pick(row.code)}
              className={`flex min-h-[40px] w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm transition ${
                idx === activeIdx ? "bg-clay/10 text-clay" : "text-ink hover:bg-panel2/80"
              }`}
            >
              <span className="truncate font-medium">{row.code_name ?? row.code}</span>
              <span className="nums shrink-0 text-xs text-muted">{row.code}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
