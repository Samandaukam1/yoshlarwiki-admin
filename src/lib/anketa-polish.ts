import "server-only";

import { cleanText } from "./ai/text";
import { fixName } from "./uzbek-text";
export { fixUzbekText,fixName } from "./uzbek-text";
import type { AnketaAnswers } from "./anketa";

/* ================================================================== */
/* 1. Qoidaga asoslangan imlo tuzatish (har doim ishlaydi)            */
/* ================================================================== */

function fixUrl(url: string): string {
  const u = url.trim();
  if (!u) return "";
  return /^https?:\/\//i.test(u) ? u : `https://${u.replace(/^\/+/, "")}`;
}

/** Barcha javoblarni qoidalar asosida tuzatadi. */
export function polishRuleBased(a: AnketaAnswers): AnketaAnswers {
  const clean = (s: string) => cleanText(s, {removeGreetings:true});
  const line = (s: string) => clean(s).replace(/\n+/g, " ");
  return {
    ...a,
    full_name: fixName(a.full_name),
    birth_place: line(a.birth_place),
    activity: line(a.activity).replace(/\.$/, ""),
    about: clean(a.about),
    study_place: line(a.study_place),
    study_direction: line(a.study_direction),
    experience: a.experience
      .filter((x) => x.title.trim())
      .map((x) => ({
        year: x.year.trim(),
        title: line(x.title),
        description: clean(x.description),
      })),
    achievements: a.achievements
      .filter((x) => x.title.trim())
      .map((x) => ({ title: line(x.title), year: x.year.trim() })),
    projects: a.projects
      .filter((x) => x.title.trim())
      .map((x) => ({
        title: line(x.title),
        url: fixUrl(x.url),
        description: clean(x.description),
      })),
    socials: a.socials
      .filter((x) => x.url.trim())
      .map((x) => ({ platform: x.platform, url: fixUrl(x.url) })),
    extra: clean(a.extra),
  };
}

/* ================================================================== */
/* 2. Avto SEO / Open Graph                                           */
/* ================================================================== */

export type AnketaSeo = {
  title: string; // profil sarlavhasi (lavozim)
  intro: string;
  seo_title: string;
  seo_description: string;
  og_title: string;
  og_description: string;
  keywords: string[];
};

function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[,.;:\s]+$/, "")}…`;
}

function firstSentences(text: string, max: number): string {
  const sentences = text.replace(/\s+/g, " ").match(/[^.!?]+[.!?]?/g) ?? [];
  let out = "";
  for (const s of sentences) {
    if ((out + s).length > max) break;
    out += s;
  }
  return (out || clip(text, max)).trim();
}

export function buildSeo(a: AnketaAnswers): AnketaSeo {
  const name = a.full_name;
  const role = clip(a.activity || a.study_direction || "Yosh iqtidor", 70);
  const intro = firstSentences(a.about || role, 220);

  const descParts = [
    a.about ? firstSentences(a.about, 120) : `${name} — ${role}.`,
    a.study_place ? `Taʼlim: ${a.study_place}.` : "",
    a.achievements[0]?.title ? `Yutuq: ${a.achievements[0].title}.` : "",
  ].filter(Boolean);

  const keywords = Array.from(
    new Set(
      [
        name,
        ...name.split(" "),
        a.activity,
        a.study_place,
        a.study_direction,
        a.birth_place,
        ...a.projects.map((p) => p.title),
        "YoshlarWiki",
        "yosh iqtidorlar",
        "Oʻzbekiston yoshlari",
      ]
        .map((k) => clip(k ?? "", 50))
        .filter((k) => k.length > 2),
    ),
  ).slice(0, 14);

  return {
    title: role,
    intro,
    seo_title: clip(`${name} — ${role}`, 60),
    seo_description: clip(descParts.join(" "), 158),
    og_title: clip(`${name} | YoshlarWiki`, 70),
    og_description: clip(a.about || `${name} — ${role}. YoshlarWiki’dagi profil.`, 200),
    keywords,
  };
}

/** Existing media pipeline text stage: deterministic correction without invented facts. */
export async function polishAnketa(original:AnketaAnswers):Promise<{answers:AnketaAnswers;seo:AnketaSeo;engine:"rules"}>{
 const answers=polishRuleBased(original);
 return {answers,seo:buildSeo(answers),engine:"rules"};
}
