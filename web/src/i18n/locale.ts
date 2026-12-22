/// <reference types="vite/client" />
import { create } from "zustand";
import { messages } from "./messages.js";

export const languages = {
  en: "English",
  "zh-CN": "简体中文",
  ja: "日本語",
  ko: "한국어",
  es: "Español",
} as const;

export type Locale = keyof typeof languages;
const storageKey = "openmotion.language";
const normalize = (value: string | null): Locale =>
  value && Object.hasOwn(languages, value) ? value as Locale : "en";

function readLocale(): Locale {
  try { return normalize(localStorage.getItem(storageKey)); }
  catch { return "en"; }
}

type Params = Record<string, string | number>;
function translator(locale: Locale) {
  return (key: string, params?: Params) => {
    const entry = locale !== "en" && Object.hasOwn(messages, key) ? messages[key] : undefined;
    const template = entry && locale !== "en" ? entry[locale] : key;
    return params ? template.replace(/\{(\w+)\}/g, (token, name: string) =>
      Object.hasOwn(params, name) ? String(params[name]) : token) : template;
  };
}

function state(locale: Locale) {
  const tr = translator(locale);
  document.documentElement.lang = locale;
  document.title = "OpenMotion — " + tr("AI-Native Motion Design Platform");
  return { locale, tr };
}

const useTranslations = create(() => state(readLocale()));
export const useT = () => useTranslations(s => s.tr);
export const useLocale = () => useTranslations(s => s.locale);

export function chooseLocale(value: string) {
  const locale = normalize(value);
  useTranslations.setState(state(locale));
  try { localStorage.setItem(storageKey, locale); }
  catch { /* The current tab still works with storage disabled. */ }
}

function syncLocale(event: StorageEvent) {
  if (event.key === storageKey || event.key === null) {
    useTranslations.setState(state(normalize(event.newValue)));
  }
}
window.addEventListener("storage", syncLocale);
if (import.meta.hot) import.meta.hot.dispose(() => window.removeEventListener("storage", syncLocale));
