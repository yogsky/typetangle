// `iconUrl(name, size)` now takes an options object. The menu and the table header still pass the name.

export type IconName =
  | "add" | "alert" | "archive" | "arrow-down" | "arrow-left" | "arrow-right" | "arrow-up" | "attach" | "bell"
  | "bookmark" | "calendar" | "camera" | "cart" | "chart" | "chat" | "check" | "clock" | "close" | "cloud" | "code"
  | "copy" | "credit-card" | "download" | "edit" | "external-link" | "eye" | "file" | "filter" | "flag" | "folder"
  | "gift" | "globe" | "heart" | "help" | "home" | "image" | "inbox" | "info" | "link" | "lock" | "mail" | "map"
  | "menu" | "phone" | "print" | "refresh" | "search" | "settings" | "star" | "trash" | "user";

export function iconUrl({ name, size = 16 }: { name: IconName; size?: 16 | 24 }) {
  return `/icons/${size}/${name}.svg`;
}

interface MenuItem {
  label: string;
  icon: IconName;
}

export const menuIcon = (item: MenuItem) => iconUrl(item.icon);
export const preloadMenuIcons = (items: MenuItem[]) => items.map((item) => iconUrl(item.icon));

export const sortIcon = (direction: "asc" | "desc") => iconUrl(direction === "asc" ? "arrow-up" : "arrow-down");
export const searchIcon = iconUrl("search", 24);
