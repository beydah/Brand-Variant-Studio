import Image from "next/image";
import { ArrowUpRight, Moon, Sun } from "lucide-react";
import { words, type Lang } from "@/i18n/studio";
import "./studio-chrome.css";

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
        <button className="brand-header-identity" onClick={() => onViewChange("explore")} aria-label={`Brand Variant Studio — ${t.explore}`}>
          <Image src="/favicon.svg" alt="" width={34} height={34} priority />
          <span>Brand Variant Studio</span>
        </button>
        <nav className="brand-studio-nav" aria-label={t.studio}>
          <button aria-current={view === "explore" ? "page" : undefined} className={view === "explore" ? "active" : ""} onClick={() => onViewChange("explore")}>{t.explore}</button>
          <button aria-current={view === "saved" ? "page" : undefined} className={view === "saved" ? "active" : ""} onClick={() => onViewChange("saved")}>{t.saved} <small>{savedCount}</small></button>
        </nav>
        <div className="brand-header-actions">
          <button onClick={onLanguageChange} aria-label={lang.toUpperCase() + " - " + t.language}>{lang.toUpperCase()}</button>
          <button onClick={onThemeChange} aria-label={dark ? t.light : t.dark}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
        </div>
      </div>
    </header>
  );
}

export function StudioFooter({ lang }: { lang: Lang }) {
  const t = words[lang];
  return (
    <footer className="brand-footer">
      <div className="brand-footer-product">
        <Image src="/favicon.svg" alt="" width={38} height={38} />
        <div><strong>Brand Variant Studio</strong><p>{t.footerProduct}</p></div>
      </div>
      <div className="brand-footer-meta">
        <span>{t.privacy}</span>
        <a href={lang === "en" ? "https://beydahsaglam.com/en" : "https://beydahsaglam.com/"}>{t.footerCredit} Beydah Sağlam <ArrowUpRight size={14} aria-hidden="true" /></a>
      </div>
    </footer>
  );
}
