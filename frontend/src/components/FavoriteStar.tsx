// 星标收藏按钮：统一线性图标与舒适点击热区（accessibility.md › Mobility）
import { useFavorites } from "../lib/favorites";
import { IconStar } from "./Icons";

export function FavoriteStar({ code, name }: { code: string; name: string | null }) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const active = isFavorite(code);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        toggleFavorite(code, name);
      }}
      aria-pressed={active}
      title={active ? "取消收藏" : "收藏"}
      aria-label={active ? `取消收藏 ${name ?? code}` : `收藏 ${name ?? code}`}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition hover:bg-panel2 active:scale-95 ${
        active ? "text-clay" : "text-muted hover:text-clay"
      }`}
    >
      <IconStar size={18} filled={active} />
    </button>
  );
}
