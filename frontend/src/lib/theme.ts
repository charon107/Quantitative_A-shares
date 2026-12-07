// 前端外观主题管理（light / dark），支持手动切换并持久化至 localStorage；
// 未手动选择时默认跟随系统 prefers-color-scheme，并在系统切换时同步更新。
import { useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark";

const STORAGE_KEY = "theme:v1";
const listeners = new Set<() => void>();

let currentTheme: ThemeMode = resolveInitialTheme();

function systemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function readStoredTheme(): ThemeMode | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

function resolveInitialTheme(): ThemeMode {
  return readStoredTheme() ?? (systemPrefersDark() ? "dark" : "light");
}

function applyThemeToDom(mode: ThemeMode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
}

// 初始化时立刻同步 DOM 属性
applyThemeToDom(currentTheme);

if (typeof window !== "undefined") {
  // 未手动覆盖时跟随系统浅/深色变化
  if (typeof window.matchMedia === "function") {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", (e) => {
      if (readStoredTheme() != null) return;
      currentTheme = e.matches ? "dark" : "light";
      applyThemeToDom(currentTheme);
      listeners.forEach((l) => l());
    });
  }
  // 跨标签页同步手动切换
  window.addEventListener("storage", (e) => {
    if (e.key !== STORAGE_KEY) return;
    currentTheme = resolveInitialTheme();
    applyThemeToDom(currentTheme);
    listeners.forEach((l) => l());
  });
}

export function getTheme(): ThemeMode {
  return currentTheme;
}

export function setTheme(mode: ThemeMode): void {
  if (currentTheme === mode) return;
  currentTheme = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // 隐私模式写不进去时保留会话态
  }
  applyThemeToDom(mode);
  listeners.forEach((l) => l());
}

export function toggleTheme(): void {
  setTheme(currentTheme === "dark" ? "light" : "dark");
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribeTheme, getTheme, () => "light");
}
