import { fixTypos,type DictionaryRules } from "./uz-typos";
const OKINA = "ʻ"; // oʻ, gʻ
const TUTUQ = "ʼ"; // aʼlo, maʼlumot

/** Tez-tez noto'g'ri yoziladigan so'zlar (kichik harfda). */
const DICTIONARY: Record<string, string> = {
  ozbekiston: "Oʻzbekiston",
  uzbekiston: "Oʻzbekiston",
  "o'zbekiston": "Oʻzbekiston",
  toshkent: "Toshkent",
  tashkent: "Toshkent",
  samarqand: "Samarqand",
  samarkand: "Samarqand",
  buxoro: "Buxoro",
  bukhara: "Buxoro",
  andijon: "Andijon",
  fargona: "Fargʻona",
  "farg'ona": "Fargʻona",
  namangan: "Namangan",
  qarshi: "Qarshi",
  navoiy: "Navoiy",
  jizzax: "Jizzax",
  guliston: "Guliston",
  termiz: "Termiz",
  urganch: "Urganch",
  xorazm: "Xorazm",
  nukus: "Nukus",
  "qoraqalpogiston": "Qoraqalpogʻiston",
  "qoraqalpog'iston": "Qoraqalpogʻiston",
  qashqadaryo: "Qashqadaryo",
  surxondaryo: "Surxondaryo",
  sirdaryo: "Sirdaryo",
  malumot: "maʼlumot",
  malumotlar: "maʼlumotlar",
  "ma'lumot": "maʼlumot",
  alo: "aʼlo",
  talim: "taʼlim",
  "ta'lim": "taʼlim",
  mutaxasis: "mutaxassis",
  mutaxasislik: "mutaxassislik",
  universitet: "universitet",
  univeritet: "universitet",
  unversitet: "universitet",
  institud: "institut",
  prizident: "prezident",
  prezedent: "prezident",
  volontyor: "volontyor",
  volonter: "volontyor",
  sertifkat: "sertifikat",
  sertefikat: "sertifikat",
  grand: "grant",
  dasturchi: "dasturchi",
  yutuq: "yutuq",
  yutiq: "yutuq",
  loyixa: "loyiha",
  loyixalar: "loyihalar",
  loyixam: "loyiham",
  tajriba: "tajriba",
  tajriyba: "tajriba",
  hozirda: "hozirda",
  soxa: "soha",
  soxasi: "sohasi",
  soxasida: "sohasida",
  soxada: "sohada",
  maktabni: "maktabni",
  xozirda: "hozirda",
  xozir: "hozir",
  xam: "ham",
  xamda: "hamda",
  xar: "har",
  bilan: "bilan",
  bilam: "bilan",
  rahmat: "rahmat",
  raxmat: "rahmat",
  instagram: "Instagram",
  telegram: "Telegram",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  github: "GitHub",
  it: "IT",
  ai: "AI",
};

function keepCase(original: string, replacement: string) {
  if (original[0] && original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/** Bitta matnni tozalaydi: apostroflar, bo'shliqlar, tinish belgilari, bosh harflar. */
export function fixUzbekText(input: string, options: { typos?: boolean; dictionary?: DictionaryRules } = {}): string {
  if (!input) return "";
  let s = input.replace(/\r\n?/g, "\n");

  // Havolalar va @username'larni himoya qilamiz.
  const vault: string[] = [];
  s = s.replace(/(https?:\/\/\S+|www\.\S+|\S+@\S+\.\w+|@\w[\w.]*|\b[\w-]+\.(?:uz|com|org|net|io|ru|me|dev|ai|app)\b\S*)/gi, (m) => {
    vault.push(m);
    return `\u0000${vault.length - 1}\u0000`;
  });

  // oʻ / gʻ — har xil apostroflarni bir xil belgiga keltirish
  s = s.replace(/([oOgG])['`´‘’ʼʹ′]/g, `$1${OKINA}`);
  // qolgan harf + apostrof → tutuq belgisi (maʼlumot, taʼlim)
  s = s.replace(/([a-zA-Z])['`´‘’ʹ′](?=[a-zA-Z])/g, `$1${TUTUQ}`);

  // Lug'at bo'yicha so'zlar
  s = s.replace(/[A-Za-zʻʼ']+/g, (word) => {
    const key = word.toLowerCase().replace(/[ʻʼ]/g, "'");
    const plain = key.replace(/'/g, "");
    const normalized = word.toLowerCase();
    if (options.dictionary?.words.includes(normalized)) return word;
    const custom = options.dictionary?.corrections[normalized];
    if (custom) return keepCase(word, custom);
    const hit = DICTIONARY[key] ?? DICTIONARY[plain];
    if (!hit) return word;
    // Atoqli otlar va brendlar har doim katta harf bilan
    if (hit[0] === hit[0].toUpperCase()) return hit;
    return keepCase(word, hit);
  });

  // Harflari almashgan / xato yozilgan so'zlar (lug'at asosida)
  if (options.typos !== false) s = fixTypos(s, options.dictionary);

  // Bo'shliq va tinish belgilari
  s = s
    .replace(/[ \t]+/g, " ")
    .replace(/ +([,.;:!?)])/g, "$1")
    .replace(/([(]) +/g, "$1")
    .replace(/([,;:])(?=[^\s\d\u0000])/g, "$1 ")
    .replace(/([.!?])(?=[A-Za-zА-Яа-яʻ])/g, "$1 ")
    .replace(/,{2,}/g, ",")
    .replace(/\.{4,}/g, "...")
    .replace(/!{2,}/g, "!")
    .replace(/\?{2,}/g, "?")
    .replace(/\n{3,}/g, "\n\n")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .trim();

  // Gap boshini katta harf bilan
  s = s.replace(/(^|[.!?]\s+|\n)([a-zа-яё])/g, (_, p, c: string) => p + c.toUpperCase());

  // Himoyalangan qismlarni qaytarish
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => vault[Number(i)]);
  return s;
}

/** Ism-sharif: har bir so'z katta harf bilan, apostroflar to'g'ri. */
export function fixName(input: string): string {
  return fixUzbekText(input, { typos: false })
    .replace(/[.!?]+$/, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const lower = w.toLowerCase();
      // Otasining ismi qo'shimchalari kichik harf bilan: "Akmal oʻgʻli", "Akmal qizi"
      if (["oʻgʻli", "qizi", "ugli", "o'g'li"].includes(lower)) return lower === "ugli" ? "oʻgʻli" : lower;
      return w[0].toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(" ");
}

