import { USER_SITE_URL } from "./config";
import { slugify } from "./constants";

/**
 * Hamkor havolasi: https://yoshlarwiki.uz/hamkor/<slug>.
 * Asosiy sayt bu yo'lni admin paneldagi /hamkor/<slug> sahifasiga yo'naltiradi
 * (PUBLIC_SITE.md → «Hamkor havolalari»).
 */
export function partnerUrl(slug: string): string {
  return `${USER_SITE_URL}/hamkor/${slug}`;
}

/** Ko'rsatish uchun: "yoshlarwiki.uz/hamkor/sanjar". */
export function partnerUrlLabel(slug: string): string {
  return partnerUrl(slug).replace(/^https?:\/\//, "");
}

/** F.I.Sh → havola uchun ism: "Sanjar Aliyev" → "sanjar". */
export function partnerSlugFromName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] ?? "";
  return slugify(first).slice(0, 40);
}

export const PARTNER_SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
