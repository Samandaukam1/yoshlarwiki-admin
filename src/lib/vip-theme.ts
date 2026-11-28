/** VIP profil dizaynlari (saytdagi profil sahifasi to'liq shu ranglarda, Monospace shriftda). */
export const VIP_THEMES = ["default", "navy", "pink", "gold"] as const;
export type VipTheme = (typeof VIP_THEMES)[number];

export const VIP_THEME_LABELS: Record<VipTheme, string> = {
  default: "Oddiy",
  navy: "Toʻq koʻk",
  pink: "Toʻq pushti",
  gold: "Gold",
};

export function isVipTheme(value: unknown): value is VipTheme {
  return typeof value === "string" && (VIP_THEMES as readonly string[]).includes(value);
}
