import { chooseLocale, languages, useLocale, useT } from "./locale.js";
import "./language.css";

const short = { en: "EN", "zh-CN": "中文", ja: "日本語", ko: "한국어", es: "ES" };

export function LanguageMenu() {
  const locale = useLocale();
  const tr = useT();
  return <label className="language-menu" title={tr("Language")}>
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
      <circle cx="10" cy="10" r="8"/><ellipse cx="10" cy="10" rx="3.5" ry="8"/><path d="M2 10h16"/>
    </svg>
    <span>{short[locale]}</span>
    <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="m2 4 4 4 4-4"/>
    </svg>
    <select aria-label={tr("Language")} value={locale} onChange={e => chooseLocale(e.target.value)}
      onKeyDown={e => e.stopPropagation()}>
      {Object.entries(languages).map(([code, name]) =>
        <option key={code} value={code} lang={code}>{name}</option>)}
    </select>
  </label>;
}
