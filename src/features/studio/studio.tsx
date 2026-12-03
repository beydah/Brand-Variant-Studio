"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Heart,
  Moon,
  Plus,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog } from "radix-ui";
import {
  BATCH_SIZE,
  COLOR_TONES,
  DEFAULT_CONTROLS,
  FONT_CATEGORIES,
  contrastRatio,
  createProject,
  regenerateProject,
  type GenerationControls,
  type Project,
  type Variant,
} from "./model";
import {
  deleteProject,
  importBackup,
  listProjects,
  parseBackup,
  saveProject,
  serializeBackup,
} from "./storage";
import { translations, words, type Lang } from "@/i18n/studio";
import { VariantCard } from "./variant-card";
import "./studio.css";

function safeGet(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Preferences are optional. */
  }
}
export function Studio() {
  const [lang, setLang] = useState<Lang>("tr");
  const t = words[lang];
  const [dark, setDark] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeId, setActiveId] = useState("");
  const [draftId, setDraftId] = useState("");
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<"explore" | "saved">("explore");
  const [compare, setCompare] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [visible, setVisible] = useState(12);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [backupCollisions, setBackupCollisions] = useState(0);
  const [newName, setNewName] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [backupText, setBackupText] = useState("");
  const [backupNames, setBackupNames] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const project = projects.find((p) => p.id === activeId);
  useEffect(() => {
    const storedLang = safeGet("bvs-language");
    const storedTheme = safeGet("bvs-theme");
    let cancelled = false;
    const restoreWorkspace = async () => {
      const view = new URLSearchParams(window.location.search).get("view");
      let items: Project[] = [];
      let unavailable = false;
      try {
        items = await listProjects();
      } catch {
        unavailable = true;
      }
      if (cancelled) return;
      if (storedLang === "en" || storedLang === "tr") setLang(storedLang);
      setDark(storedTheme === "dark");
      setView(view === "saved" ? "saved" : "explore");
      if (unavailable)
        setNotice(words[storedLang === "en" ? "en" : "tr"].storageUnavailable);
      if (!items.length) {
        const initial = regenerateProject(
          createProject(storedLang === "en" ? "My brand" : "Markam"),
          DEFAULT_CONTROLS,
        );
        setDraftId(initial.id);
        items = [initial];
      }
      setProjects(items);
      setActiveId(items[0].id);
      setReady(true);
    };
    void restoreWorkspace();
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    const syncView = () =>
      setView(
        new URLSearchParams(window.location.search).get("view") === "saved"
          ? "saved"
          : "explore",
      );
    window.addEventListener("popstate", syncView);
    return () => window.removeEventListener("popstate", syncView);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    if (ready) safeSet("bvs-theme", dark ? "dark" : "light");
  }, [dark, ready]);
  useEffect(() => {
    document.documentElement.lang = lang;
    if (ready) safeSet("bvs-language", lang);
  }, [lang, ready]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 2500);
    return () => clearTimeout(timer);
  }, [notice]);
  const update = (next: Project) => {
    setProjects((prev) => prev.map((p) => (p.id === next.id ? next : p)));
    if (next.id !== draftId)
      void saveProject(next).catch(() => setNotice(t.error));
  };
  const setControls = (patch: Partial<GenerationControls>) => {
    if (project)
      update({
        ...project,
        controls: { ...project.controls, ...patch },
        updatedAt: new Date().toISOString(),
      });
  };
  const changeView = (next: "explore" | "saved") => {
    setView(next);
    setVisible(12);
    const url = new URL(window.location.href);
    if (next === "saved") url.searchParams.set("view", "saved");
    else url.searchParams.delete("view");
    window.history.replaceState({}, "", url);
  };
  const regenerate = () => {
    if (project) {
      update(regenerateProject(project, project.controls));
      setVisible(12);
      setCompare([]);
      changeView("explore");
    }
  };
  const toggleSaved = (id: string) => {
    if (!project) return;
    const ids = project.savedVariantIds.includes(id)
      ? project.savedVariantIds.filter((x) => x !== id)
      : [...project.savedVariantIds, id];
    update({
      ...project,
      savedVariantIds: ids,
      updatedAt: new Date().toISOString(),
    });
  };
  const editVariant = (id: string, patch: Partial<Variant>) => {
    if (!project) return;
    update({
      ...project,
      variants: project.variants.map((v) =>
        v.id === id
          ? {
              ...v,
              ...patch,
              contrastScore: contrastRatio(
                patch.bgHex ?? v.bgHex,
                patch.textHex ?? v.textHex,
              ),
            }
          : v,
      ),
      updatedAt: new Date().toISOString(),
    });
  };
  const toggleCompare = (id: string) =>
    setCompare((old) =>
      old.includes(id)
        ? old.filter((x) => x !== id)
        : old.length < 2
          ? [...old, id]
          : [old[1], id],
    );
  const variants = (() => {
    if (!project) return [];
    return view === "saved"
      ? project.savedVariantIds
          .map((id) => project.variants.find((v) => v.id === id))
          .filter((v): v is Variant => !!v)
      : project.variants.slice(0, BATCH_SIZE);
  })();
  const fontQuery = (() => {
    const families = new Map<string, Set<number>>();
    for (const { fontFamily, fontWeight } of variants.slice(0, visible)) {
      const weights = families.get(fontFamily) ?? new Set<number>();
      weights.add(fontWeight);
      families.set(fontFamily, weights);
    }
    return [...families]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([family, weights]) => {
        const axis = [...weights].sort((a, b) => a - b).join(";");
        return `family=${encodeURIComponent(family).replace(/%20/g, "+")}:wght@${axis}`;
      })
      .join("&");
  })();
  useEffect(() => {
    if (!fontQuery) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?${fontQuery}&display=swap`;
    document.head.appendChild(link);
    return () => link.remove();
  }, [fontQuery]);
  const selected = compare
    .map((id) => project?.variants.find((v) => v.id === id))
    .filter((v): v is Variant => !!v);
  const addProject = async () => {
    const name = newName.trim();
    if (!name) return;
    const next = regenerateProject(createProject(name), DEFAULT_CONTROLS);
    try {
      await saveProject(next);
      setProjects((p) => [next, ...p.filter((item) => item.id !== draftId)]);
      setDraftId("");
      setActiveId(next.id);
      setNewName("");
      setShowNew(false);
      setCompare([]);
      changeView("explore");
    } catch {
      setNotice(t.error);
    }
  };
  const removeProject = async () => {
    if (!project) return;
    setDeleteOpen(false);
    try {
      if (project.id !== draftId) await deleteProject(project.id);
      const rest = projects.filter((p) => p.id !== project.id);
      if (!rest.length) {
        const next = regenerateProject(
          createProject("My brand"),
          DEFAULT_CONTROLS,
        );
        setDraftId(next.id);
        rest.push(next);
      }
      setProjects(rest);
      setActiveId(rest[0].id);
      setCompare([]);
    } catch {
      setNotice(t.error);
    }
  };
  const exportData = () => {
    const blob = new Blob(
      [serializeBackup(projects.filter((p) => p.id !== draftId))],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "brand-studio-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  };
  const readBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackup(text);
      setBackupText(text);
      setBackupNames(parsed.map((p: Project) => p.name));
      const occupied = new Set(
        projects.filter((p) => p.id !== draftId).map((p) => p.id),
      );
      let collisions = 0;
      for (const item of parsed) {
        if (occupied.has(item.id)) collisions++;
        occupied.add(item.id);
      }
      setBackupCollisions(collisions);
    } catch {
      setNotice(t.invalid);
    }
    if (fileRef.current) fileRef.current.value = "";
  };
  const doImport = async () => {
    try {
      const added = await importBackup(backupText);
      const stored = await listProjects();
      setProjects(draftId && !added.length ? projects : stored);
      if (draftId && added.length) {
        setActiveId(added[0].id);
        setDraftId("");
      } else if (!stored.some((p) => p.id === activeId) && stored.length)
        setActiveId(stored[0].id);
      setBackupText("");
      setNotice(t.imported);
    } catch {
      setNotice(t.invalid);
    }
  };
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(t.copied);
    } catch {
      setNotice(t.copyError);
    }
  };
  const label = (value: string) =>
    value === "All"
      ? t.all
      : lang === "tr"
        ? translations[value] || value
        : value;
  return (
    <div className="studio-shell">
      <header className="studio-header">
        <div className="studio-header-inner">
          <Link className="studio-logo" href="/" aria-label={t.studio}>
            <span className="logo-mark" />
            <span>
              brand<span className="logo-light">/</span>studio
            </span>
          </Link>
          <nav className="top-nav" aria-label={t.studio}>
            <button
              className={view === "explore" ? "active" : ""}
              onClick={() => changeView("explore")}
            >
              {t.explore}
            </button>
            <button
              className={view === "saved" ? "active" : ""}
              onClick={() => changeView("saved")}
            >
              {t.saved}
              <span className="nav-count">
                {project?.savedVariantIds.length || 0}
              </span>
            </button>
          </nav>
          <div className="header-actions">
            <button
              className="icon-button language-button"
              onClick={() => setLang(lang === "tr" ? "en" : "tr")}
              aria-label={t.language}
            >
              {lang.toUpperCase()}
            </button>
            <button
              className="icon-button"
              onClick={() => setDark(!dark)}
              aria-label={dark ? t.light : t.dark}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </div>
      </header>
      <main className="studio-main">
        <div className="intro-row">
          <div>
            <h1>{view === "explore" ? t.title : t.savedTitle}</h1>
            <p>{view === "explore" ? t.intro : t.savedIntro}</p>
          </div>
        </div>
        <div className="workspace-grid">
          <aside className="studio-sidebar">
            <div className="sidebar-heading">
              <span>{t.project}</span>
              <button
                className="small-icon"
                onClick={() => setShowNew(true)}
                aria-label={t.newProject}
              >
                <Plus size={16} />
              </button>
            </div>
            <div className="project-picker">
              <select
                aria-label={t.projects}
                value={activeId}
                onChange={(e) => {
                  setActiveId(e.target.value);
                  setCompare([]);
                  setVisible(12);
                }}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                className="small-icon"
                onClick={() => setDeleteOpen(true)}
                aria-label={t.delete}
                title={t.delete}
              >
                <Trash2 size={15} />
              </button>
            </div>
            {project?.id === draftId && (
              <Button
                className="draft-save"
                onClick={() => {
                  if (project)
                    void saveProject(project)
                      .then(() => {
                        setDraftId("");
                        setNotice(t.saved);
                      })
                      .catch(() => setNotice(t.error));
                }}
              >
                {t.save} {t.project.toLowerCase()}
              </Button>
            )}
            <label className="field-label" htmlFor="project-rename">
              {t.rename}
            </label>
            <Input
              key={project?.id}
              id="project-rename"
              className="field-input"
              defaultValue={project?.name || ""}
              maxLength={80}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (project && name)
                  update({
                    ...project,
                    name,
                    updatedAt: new Date().toISOString(),
                  });
                else e.target.value = project?.name || "";
              }}
            />
            <div className="sidebar-rule" />
            <div className="sidebar-heading">
              <span>
                {t.type} & {t.colors}
              </span>
              <SlidersHorizontal size={15} />
            </div>
            <label className="field-label" htmlFor="brand-name">
              {t.brand}
            </label>
            <Input
              id="brand-name"
              className="field-input"
              value={project?.brandName || ""}
              onChange={(e) =>
                project &&
                update({
                  ...project,
                  brandName: e.target.value,
                  updatedAt: new Date().toISOString(),
                })
              }
              onBlur={() => {
                if (project && !project.brandName.trim())
                  update({
                    ...project,
                    brandName: project.name,
                    updatedAt: new Date().toISOString(),
                  });
              }}
              placeholder={project?.name || "Your brand"}
              maxLength={60}
            />
            <p className="field-hint">{t.brandHint}</p>
            <label className="field-label" htmlFor="font-style">
              {t.font}
            </label>
            <select
              id="font-style"
              className="field-input"
              value={project?.controls.fontCategory || "All"}
              onChange={(e) =>
                setControls({
                  fontCategory: e.target
                    .value as GenerationControls["fontCategory"],
                })
              }
            >
              <option value="All">{t.allFonts}</option>
              {Object.keys(FONT_CATEGORIES).map((x) => (
                <option key={x} value={x}>
                  {label(x)}
                </option>
              ))}
            </select>
            <label className="field-label" htmlFor="color-tone">
              {t.tone}
            </label>
            <select
              id="color-tone"
              className="field-input"
              value={project?.controls.colorTone || "All"}
              onChange={(e) =>
                setControls({
                  colorTone: e.target.value as GenerationControls["colorTone"],
                })
              }
            >
              {COLOR_TONES.map((x) => (
                <option key={x} value={x}>
                  {x === "All" ? t.allTones : label(x)}
                </option>
              ))}
            </select>
            <label className="toggle-row">
              <span>
                <strong>{t.transforms}</strong>
                <small>{t.transformsHint}</small>
              </span>
              <input
                type="checkbox"
                checked={project?.controls.allowTransforms || false}
                onChange={(e) =>
                  setControls({ allowTransforms: e.target.checked })
                }
              />
            </label>
            <Button
              className="generate-button"
              onClick={regenerate}
              disabled={!project}
            >
              <Sparkles size={16} />
              {t.generate}
            </Button>
            <div className="sidebar-rule" />
            <div className="sidebar-heading">
              <span>{t.backup}</span>
            </div>
            <div className="backup-actions">
              <button onClick={exportData}>
                <ArrowDownToLine size={15} />
                {t.export}
              </button>
              <button onClick={() => fileRef.current?.click()}>
                <ArrowUpFromLine size={15} />
                {t.import}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                hidden
                aria-label={t.file}
                onChange={(e) => void readBackup(e.target.files?.[0])}
              />
            </div>
            <p className="privacy-note">{t.privacy}</p>
          </aside>
          <section className="collection">
            <div className="collection-head">
              <div>
                <div className="eyebrow">
                  {t.results} <span className="eyebrow-slash">/</span>{" "}
                  {view === "saved"
                    ? t.saved.toUpperCase()
                    : t.explore.toUpperCase()}
                </div>
                <h2>
                  {view === "saved" ? t.saved : t.explore}{" "}
                  <span>{String(variants.length).padStart(2, "0")}</span>
                </h2>
                <p>
                  {view === "saved"
                    ? `${variants.length} ${t.savedCount}`
                    : `${variants.length} ${t.options}`}
                </p>
              </div>
              <div className="collection-actions">
                <button
                  className="outline-action"
                  aria-label={t.print}
                  onClick={() => window.print()}
                >
                  <Printer size={15} />
                  <span>{t.print}</span>
                </button>
                <button
                  className="outline-action"
                  aria-label={t.compare}
                  onClick={() => setCompareOpen(true)}
                  disabled={selected.length !== 2}
                >
                  <ArrowLeftRight size={15} />
                  <span>
                    {t.compare} {compare.length > 0 && `(${compare.length}/2)`}
                  </span>
                </button>
              </div>
            </div>
            {!ready ? (
              <div className="empty-state">{t.saving}</div>
            ) : variants.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">
                  <Heart size={23} />
                </div>
                <h3>{view === "saved" ? t.noSaved : t.empty}</h3>
                <p>{view === "saved" ? t.noSavedHint : t.newIdeas}</p>
                <Button
                  variant="outline"
                  onClick={() =>
                    view === "saved" ? changeView("explore") : regenerate()
                  }
                >
                  {view === "saved" ? t.browse : t.generate}
                </Button>
              </div>
            ) : (
              <>
                <div className="variant-grid">
                  {variants.slice(0, visible).map((v) => (
                    <VariantCard
                      key={v.id}
                      variant={v}
                      lang={lang}
                      brand={project?.brandName || "Brand"}
                      saved={project?.savedVariantIds.includes(v.id) || false}
                      comparing={compare.includes(v.id)}
                      t={t}
                      onSave={() => toggleSaved(v.id)}
                      onCompare={() => toggleCompare(v.id)}
                      onEdit={(patch) => editVariant(v.id, patch)}
                      onCopy={copy}
                    />
                  ))}
                </div>
                {visible < variants.length && (
                  <button
                    className="show-more"
                    onClick={() => setVisible((n) => n + 12)}
                  >
                    {t.showMore} <span>↓</span>
                  </button>
                )}
              </>
            )}
          </section>
        </div>
        <footer className="studio-footer">
          <span>brand/studio</span>
          <span>{t.subtitle}</span>
          <span>© {new Date().getFullYear()}</span>
        </footer>
      </main>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      <Dialog.Root open={showNew} onOpenChange={setShowNew}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-overlay" />
          <Dialog.Content
            className="modal-card"
            aria-describedby={undefined}
            onOpenAutoFocus={() => {
              previousFocus.current = document.activeElement as HTMLElement;
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              previousFocus.current?.focus();
            }}
          >
            <button
              className="modal-close"
              onClick={() => setShowNew(false)}
              aria-label={t.close}
            >
              <X size={18} />
            </button>
            <div className="eyebrow">{t.projects}</div>
            <Dialog.Title className="modal-title">{t.newProject}</Dialog.Title>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void addProject();
              }}
            >
              <label className="field-label" htmlFor="new-project">
                {t.projectName}
              </label>
              <Input
                autoFocus
                id="new-project"
                className="field-input"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t.projectPlaceholder}
                maxLength={80}
              />
              <Button
                className="modal-primary"
                type="submit"
                disabled={!newName.trim()}
              >
                {t.create}
              </Button>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Dialog.Root
        open={!!backupText}
        onOpenChange={(open) => {
          if (!open) setBackupText("");
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="modal-overlay" />
          <Dialog.Content
            className="modal-card"
            aria-describedby={undefined}
            onOpenAutoFocus={() => {
              previousFocus.current = document.activeElement as HTMLElement;
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              previousFocus.current?.focus();
            }}
          >
            <button
              className="modal-close"
              onClick={() => setBackupText("")}
              aria-label={t.close}
            >
              <X size={18} />
            </button>
            <div className="eyebrow">{t.backup}</div>
            <Dialog.Title className="modal-title">{t.importTitle}</Dialog.Title>
            <p>{t.importHint}</p>
            <p>
              {lang === "tr"
                ? `${backupNames.length} proje · ${backupCollisions} kimlik çakışması (yeni kimlik atanacak)`
                : `${backupNames.length} projects · ${backupCollisions} ID collisions (new IDs will be assigned)`}
            </p>
            <ul className="backup-list">
              {backupNames.map((name, i) => (
                <li key={`${name}-${i}`}>{name}</li>
              ))}
            </ul>
            <Button className="modal-primary" onClick={() => void doImport()}>
              {t.importAction}
            </Button>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Dialog.Root open={compareOpen} onOpenChange={setCompareOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-overlay" />
          <Dialog.Content
            className="modal-card compare-modal"
            aria-describedby={undefined}
            onOpenAutoFocus={() => {
              previousFocus.current = document.activeElement as HTMLElement;
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              previousFocus.current?.focus();
            }}
          >
            <button
              className="modal-close"
              onClick={() => setCompareOpen(false)}
              aria-label={t.close}
            >
              <X size={18} />
            </button>
            <div className="eyebrow">{t.compare}</div>
            <Dialog.Title className="modal-title">
              {t.compareTitle}
            </Dialog.Title>
            <div className="compare-grid">
              {selected.map((v) => (
                <div key={v.id}>
                  <div
                    className="compare-preview"
                    style={{
                      background: v.bgHex,
                      color: v.textHex,
                      fontFamily: `"${v.fontFamily}", sans-serif`,
                      fontWeight: v.fontWeight,
                      ...v.styles,
                    }}
                  >
                    {project?.brandName}
                  </div>
                  <strong>{v.fontFamily}</strong>
                  <p>
                    {v.bgHex.toUpperCase()} / {v.textHex.toUpperCase()} ·{" "}
                    {contrastRatio(v.bgHex, v.textHex).toFixed(2)}:1
                  </p>
                </div>
              ))}
            </div>
            <button className="outline-action" onClick={() => window.print()}>
              <Printer size={15} />
              {t.print}
            </button>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Dialog.Root open={deleteOpen} onOpenChange={setDeleteOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-overlay" />
          <Dialog.Content
            className="modal-card"
            onOpenAutoFocus={() => {
              previousFocus.current = document.activeElement as HTMLElement;
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              previousFocus.current?.focus();
            }}
          >
            <Dialog.Title className="modal-title">{t.delete}</Dialog.Title>
            <Dialog.Description>{t.deleteConfirm}</Dialog.Description>
            <div className="dialog-actions">
              <Button variant="outline" onClick={() => setDeleteOpen(false)}>
                {t.cancel}
              </Button>
              <Button onClick={() => void removeProject()}>{t.delete}</Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
