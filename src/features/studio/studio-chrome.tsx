import { Moon, Sun } from "lucide-react";
import { words, type Lang } from "@/i18n/studio";
import "./studio-chrome.css";

const site = "https://beydahsaglam.com";

type HeaderProps = {
  lang: Lang;
  dark: boolean;
  view: "explore" | "saved";
  savedCount: number;
  onViewChange: (view: "explore" | "saved") => void;
  onLanguageChange: () => void;
  onThemeChange: () => void;
};

export function StudioHeader({ lang, dark, view, savedCount, onViewChange, onLanguageChange, onThemeChange }: HeaderProps) {
  const t = words[lang];
  return (
    <header className="brand-header">
      <div className="brand-header-inner">
        <a className="brand-wordmark" href={`${site}${lang === "en" ? "/en" : "/"}`}>beydahsaglam<span>.</span></a>
        <span className="brand-divider" aria-hidden="true">/</span>
        <span className="brand-product">Brand Variant Studio</span>
        <nav className="brand-studio-nav" aria-label={t.studio}>
          <button className={view === "explore" ? "active" : ""} onClick={() => onViewChange("explore")}>{t.explore}</button>
          <button className={view === "saved" ? "active" : ""} onClick={() => onViewChange("saved")}>{t.saved} <small>{savedCount}</small></button>
        </nav>
        <div className="brand-header-actions">
          <button onClick={onLanguageChange} aria-label={t.language}>{lang.toUpperCase()}</button>
          <button onClick={onThemeChange} aria-label={dark ? t.light : t.dark}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
        </div>
      </div>
    </header>
  );
}

export function StudioFooter({ lang }: { lang: Lang }) {
  const tr = lang === "tr";
  const t = words[lang];
  return (
    <footer className="brand-footer">
      <p>{t.signature}</p>
      <nav aria-label={t.footerNavigation}>
        <a href={`${site}${tr ? "" : "/en"}/projects/brand-variant-studio`}>{t.projectDetails}</a>
        <a href={`${site}${tr ? "/uygulamalar" : "/en/apps"}`}>{t.otherApps}</a>
        <a href={`${site}${tr ? "/iletisim" : "/en/contact"}`}>{t.contact}</a>
      </nav>
    </footer>
  );
}
