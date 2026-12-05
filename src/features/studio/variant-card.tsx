import { ArrowLeftRight, Check, Copy, Heart, RefreshCw } from "lucide-react";
import type { CSSProperties } from "react";
import { translations, type Lang, type words } from "@/i18n/studio";
import { contrastRatio, type Variant } from "./model";

function animateToggle(button: HTMLButtonElement, selected: boolean) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  button.animate(
    [
      { transform: "scale(0.92)" },
      { transform: `scale(${selected ? 1.16 : 1.05})` },
      { transform: "scale(1)" },
    ],
    { duration: 280, easing: "cubic-bezier(0.2, 0.75, 0.3, 1)" },
  );
}

export function VariantCard({
  variant: v,
  lang,
  brand,
  entryDelay,
  saved,
  comparing,
  t,
  onSave,
  onCompare,
  onEdit,
  onCopy,
}: {
  variant: Variant;
  lang: Lang;
  brand: string;
  entryDelay?: number;
  saved: boolean;
  comparing: boolean;
  t: typeof words.en;
  onSave: () => void;
  onCompare: () => void;
  onEdit: (patch: Partial<Variant>) => void;
  onCopy: (s: string) => void;
}) {
  const ratio = contrastRatio(v.bgHex, v.textHex);
  return (
    <article
      className={entryDelay === undefined ? "variant-card" : "variant-card variant-card-enter"}
      style={entryDelay === undefined ? undefined : ({ "--entry-delay": `${entryDelay}ms` } as CSSProperties)}
    >
      <div
        className="variant-preview"
        style={{ backgroundColor: v.bgHex, color: v.textHex }}
      >
        <button
          className={`heart-button ${saved ? "is-saved" : ""}`}
          onClick={(event) => {
            onSave();
            animateToggle(event.currentTarget, !saved);
          }}
          aria-label={saved ? t.saved : t.save}
          aria-pressed={saved}
        >
          <Heart size={18} fill={saved ? "currentColor" : "none"} />
        </button>
        <span
          className="preview-brand"
          style={{
            fontFamily: `"${v.fontFamily}", sans-serif`,
            fontWeight: v.fontWeight,
            ...v.styles,
          }}
        >
          {brand}
        </span>
      </div>
      <div className="variant-content">
        <div className="variant-title">
          <div>
            <h3>{v.fontFamily}</h3>
            <p>
              {lang === "tr"
                ? translations[v.fontCategory] || v.fontCategory
                : v.fontCategory}{" "}
              <span>·</span> {t.weight} {v.fontWeight}
            </p>
          </div>
          <button
            className={`compare-toggle ${comparing ? "selected" : ""}`}
            onClick={(event) => {
              onCompare();
              animateToggle(event.currentTarget, !comparing);
            }}
            aria-label={t.compare}
            aria-pressed={comparing}
            title={t.compare}
          >
            {comparing ? <Check size={16} /> : <ArrowLeftRight size={16} />}
          </button>
        </div>
        <div className="card-rule" />
        <div className="color-row">
          {(
            [
              { key: "bgHex", label: t.background },
              { key: "textHex", label: t.text },
            ] as const
          ).map((item) => (
            <div className="color-field" key={item.key}>
              <span>{item.label}</span>
              <div>
                <label className="swatch" style={{ background: v[item.key] }}>
                  <input
                    type="color"
                    aria-label={`${t.edit}: ${item.label}`}
                    value={v[item.key]}
                    onChange={(e) => onEdit({ [item.key]: e.target.value })}
                  />
                </label>
                <button
                  className="hex-button"
                  onClick={() => onCopy(v[item.key].toUpperCase())}
                  title={t.copy}
                >
                  {v[item.key].toUpperCase()} <Copy size={12} />
                </button>
              </div>
            </div>
          ))}
          <button
            className="swap-button"
            onClick={() => onEdit({ bgHex: v.textHex, textHex: v.bgHex })}
            aria-label={t.swap}
            title={t.swap}
          >
            <RefreshCw size={14} />
          </button>
        </div>
        <div className="contrast-row">
          <span>
            {t.contrast} <strong>{ratio.toFixed(2)}:1</strong>
          </span>
          <span className={ratio >= 4.5 ? "contrast-good" : "contrast-low"}>
            {ratio >= 4.5 ? t.contrastPass : t.contrastFail}
          </span>
        </div>
      </div>
    </article>
  );
}
