import Image from "next/image";
import { ArrowUp, ArrowUpRight, CodeXml, Link2, Moon, Sun } from "lucide-react";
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
        <a className="brand-wordmark brand-header-identity" href={`${site}${lang === "en" ? "/en" : "/"}`}><Image src="/beydah-portrait.webp" alt="" width={34} height={34} priority />beydahsaglam<span>.</span></a>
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
  const prefix = lang === "en" ? "/en" : "";
  const url = (path: string) => `${site}${prefix}${path}`;
  const navigation = [
    ["", t.footerHome], ["/agent", "Agent"], ["/apps", t.footerApps],
    ["/blog", "Blog"], ["/about", t.footerAbout], ["/contact", t.contact],
  ];
  return (
    <footer className="brand-footer">
      <div className="brand-footer-invitation">
        <div><h2>{t.footerHello}</h2><p>{t.footerIntro}</p></div>
        <a className="brand-footer-contact" href={url("/contact")}>{t.contact}<ArrowUpRight size={22} /></a>
      </div>
      <div className="brand-footer-grid">
        <div className="brand-footer-column">
          <div className="brand-footer-identity">
            <Image src="/beydah-portrait.webp" alt="Beydah Sağlam" width={44} height={44} />
            <div><a className="brand-wordmark" href={url("")}>beydahsaglam<span>.</span></a><p>{t.signature}</p></div>
          </div>
          <span className="brand-footer-status"><span aria-hidden="true" />{t.footerStatus}</span>
          <a className="brand-footer-mail" href="mailto:work@beydahsaglam.com">work@beydahsaglam.com</a>
          <div className="brand-footer-social">
            <a href="https://github.com/beydah" target="_blank" rel="noreferrer"><CodeXml size={14} /> GitHub <ArrowUpRight size={12} /></a>
            <a href="https://www.linkedin.com/in/beydah/" target="_blank" rel="noreferrer"><Link2 size={14} /> LinkedIn <ArrowUpRight size={12} /></a>
          </div>
        </div>
        <div className="brand-footer-column">
          <h3>{t.footerNavigationTitle}</h3>
          <nav aria-label={t.footerNavigation}>{navigation.map(([path, label]) => <a href={url(path)} key={path}>{label}</a>)}</nav>
        </div>
        <div className="brand-footer-column">
          <h3>{t.footerRecent}</h3><a href={url("/blog")}>Blog</a>
        </div>
        <div className="brand-footer-qr"><a href={url("")} aria-label={t.footerVisit}><Image src="/site-qr.svg" alt="" width={104} height={104} /></a></div>
      </div>
      <div className="brand-footer-bottom">
        <div>© {new Date().getFullYear()} beydahsaglam. <span>•</span> {t.signature}</div>
        <div className="brand-footer-bottom-links"><a href={url("/privacy")}>{t.footerPrivacy}</a><a href={url("/kvkk")}>{t.footerData}</a><a href={`${site}/feed.xml`}>RSS</a><a className="brand-footer-top" href="#top" aria-label={t.footerTop}><ArrowUp size={16} /></a></div>
      </div>
    </footer>
  );
}
