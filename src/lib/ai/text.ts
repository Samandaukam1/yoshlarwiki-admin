import { fixUzbekText } from "../uzbek-text";

/** Shared text stage of the existing media pipeline. Never adds factual claims. */
export function cleanText(
  value: string,
  options: { removeGreetings?: boolean } = {},
): string {
  let text = fixUzbekText(value, { typos: false })
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  if (options.removeGreetings)
    text = text.replace(
      /^(?:assalomu\s+alaykum|salom|rahmat|eʼtiboringiz uchun rahmat)[!,.\s]*/gim,
      "",
    );
  const seen = new Set<string>();
  return text
    .split(/\n\s*\n/)
    .filter((paragraph) => {
      const key = paragraph.toLocaleLowerCase().trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join("\n\n");
}

export function cleanRichText(value: string): string {
  // Markdown is stored as text, never arbitrary HTML. Formatting markers survive cleaning.
  return cleanText(value.replace(/<[^>]*>/g, ""));
}

export function isAbsentInfo(value: string): boolean {
  const normalized = value
    .toLowerCase()
    .replace(/[ʻʼ’'`]/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[.!?]+$/g, "")
    .trim();
  return /^(?:hozircha\s+)?(?:yoq|mavjud emas|malumot yoq|malumot mavjud emas|kiritish shartmas)$/.test(
    normalized,
  );
}
