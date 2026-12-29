import de from "./de.json";
import en from "./en.json";
import es from "./es.json";
import fr from "./fr.json";
import it from "./it.json";

export const languages = {
  en: "English",
  it: "Italiano",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
} as const;

export type Locale = keyof typeof languages;
export type Messages = typeof en;

const catalogs: Record<Locale, Messages> = { en, it, es, fr, de };

export function messages(locale: Locale): Messages {
  return catalogs[locale];
}

export const locales = Object.keys(languages) as Locale[];

export type LocalizedPage = "" | "windows/" | "feedback/";

export function localizedPath(base: string, locale: Locale, page: LocalizedPage = ""): string {
  const languagePath = locale === "en" ? "" : `${locale}/`;
  return `${base}${languagePath}${page}`;
}
