"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Heart,
  Plus,
  SlidersHorizontal,
  Sparkles,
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
  type FontCategory,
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
import { StudioFooter, StudioHeader } from "./studio-chrome";
import { StudioSelect } from "./studio-select";
import { registerStudioTools } from "@/features/agents/webmcp";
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
const INITIAL_PAGE_SIZE = 6;
const PAGE_SIZE = 12;
const ENTRY_STAGGER_MS = 38;
const fontCategories = Object.keys(FONT_CATEGORIES) as FontCategory[];

function galleryEntryDelays(variants: Variant[]) {
  return new Map(variants.map(({ id }, index) => [id, index * ENTRY_STAGGER_MS]));
}

export function Studio() {
  const [lang, setLang] = useState<Lang>("tr");
  const t = words[lang];
  const [dark, setDark] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const projectsRef = useRef<Project[]>([]);
  const [activeId, setActiveId] = useState("");
  const [draftId, setDraftId] = useState("");
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<"explore" | "saved">("explore");
  const [compare, setCompare] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [visible, setVisible] = useState(INITIAL_PAGE_SIZE);
  const [entryDelays, setEntryDelays] = useState(() => new Map<string, number>());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [backupCollisions, setBackupCollisions] = useState(0);
  const [newName, setNewName] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [backupText, setBackupText] = useState("");
  const importingBackup = useRef(false);
  const [backupNames, setBackupNames] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const project = projects.find((p) => p.id === activeId);
  const replaceProjects = (
    next: Project[] | ((current: Project[]) => Project[]),
  ) => {
    projectsRef.current =
      typeof next === "function" ? next(projectsRef.current) : next;
    setProjects(projectsRef.current);
  };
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
        if (view !== "saved")
          setEntryDelays(galleryEntryDelays(initial.variants.slice(0, INITIAL_PAGE_SIZE)));
        items = [initial];
      }
      replaceProjects(items);
      setActiveId(items[0].id);
      setReady(true);
    };
    void restoreWorkspace();
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    const syncView = () => {
      setVisible(INITIAL_PAGE_SIZE);
      setEntryDelays(new Map());
      setView(
        new URLSearchParams(window.location.search).get("view") === "saved"
          ? "saved"
          : "explore",
      );
    };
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
    replaceProjects((prev) => prev.map((p) => (p.id === next.id ? next : p)));
    if (next.id !== draftId && next.brandName.trim())
      void saveProject(next).catch(() => setNotice(t.error));
  };
  const getActiveProject = useEffectEvent(() =>
    projectsRef.current.find((item) => item.id === activeId),
  );
  const saveFavorite = useEffectEvent(async (variantId: string) => {
    const current = projectsRef.current.find((item) => item.id === activeId);
    if (!current?.variants.some(({ id }) => id === variantId))
      throw new Error("Variant is unavailable.");

    if (current.savedVariantIds.includes(variantId)) return;
    const next = {
      ...current,
      savedVariantIds: [...current.savedVariantIds, variantId],
      updatedAt: new Date().toISOString(),
    };
    replaceProjects((items) =>
      items.map((item) => (item.id === next.id ? next : item)),
    );
    if (next.id === draftId) return;
    try {
      await saveProject(next);
    } catch (error) {
      replaceProjects((items) =>
        items.map((item) => (item === next ? current : item)),
      );
      throw error;
    }
  });
  useEffect(
    () =>
      registerStudioTools({
        getActiveProject: () => getActiveProject(),
        saveFavorite: (variantId) => saveFavorite(variantId),
      }),
    [],
  );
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
    setVisible(INITIAL_PAGE_SIZE);
    setEntryDelays(new Map());
    const url = new URL(window.location.href);
    if (next === "saved") url.searchParams.set("view", "saved");
    else url.searchParams.delete("view");
    window.history.replaceState({}, "", url);
  };
  const regenerate = () => {
    if (project) {
      const next = regenerateProject(project, project.controls);
      update(next);
      setFiltersOpen(false);
      setCompare([]);
      changeView("explore");
      setEntryDelays(galleryEntryDelays(next.variants.slice(0, INITIAL_PAGE_SIZE)));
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
  const revealNextPage = useEffectEvent(() => {
    const next = Math.min(visible + PAGE_SIZE, variants.length);
    const delays = galleryEntryDelays(variants.slice(visible, next));
    setEntryDelays((current) => new Map([...current, ...delays]));
    setVisible(next);
  });
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || visible >= variants.length) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      revealNextPage();
    });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visible, variants.length, activeId, view]);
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
      replaceProjects((p) => [next, ...p.filter((item) => item.id !== draftId)]);
      setDraftId("");
      setActiveId(next.id);
      setNewName("");
      setShowNew(false);
      setCompare([]);
      changeView("explore");
      setEntryDelays(galleryEntryDelays(next.variants.slice(0, INITIAL_PAGE_SIZE)));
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
      setEntryDelays(new Map());
      if (!rest.length) {
        const next = regenerateProject(
          createProject("My brand"),
          DEFAULT_CONTROLS,
        );
        setDraftId(next.id);
        if (view === "explore")
          setEntryDelays(galleryEntryDelays(next.variants.slice(0, INITIAL_PAGE_SIZE)));
        rest.push(next);
      }
      replaceProjects(rest);
      setActiveId(rest[0].id);
      setVisible(INITIAL_PAGE_SIZE);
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
    if (importingBackup.current) return;
    importingBackup.current = true;
    try {
      const added = await importBackup(backupText);
      if (added.length) {
        replaceProjects((current) =>
          [...current.filter((item) => item.id !== draftId), ...added].sort(
            (first, second) => second.updatedAt.localeCompare(first.updatedAt),
          ),
        );
      }
      if (added.length && (draftId || !projectsRef.current.some((item) => item.id === activeId))) {
        setActiveId(added[0].id);
        setDraftId("");
        setVisible(INITIAL_PAGE_SIZE);
        setEntryDelays(new Map());
        setCompare([]);
      }
      setBackupText("");
      setNotice(t.imported);
    } catch {
      setNotice(t.invalid);
    } finally {
      importingBackup.current = false;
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
  const controls = project?.controls ?? DEFAULT_CONTROLS;
  const activeFilterCount =
    Number(controls.fontCategory !== "All") +
    Number(controls.colorTone !== "All") +
    Number(controls.allowTransforms);

  const renderSidebar = (location: "desktop" | "mobile") => (
    <>
      <label className="field-label" htmlFor={`brand-name-${location}`}>
        {t.brand}
      </label>
      <Input
        id={`brand-name-${location}`}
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
        placeholder={project?.name || t.projectPlaceholder}
        maxLength={60}
      />
      <p className="field-hint">{t.brandHint}</p>
      <div className="generation-filters">
        <label className="field-label" htmlFor={`font-style-${location}`}>
          {t.font}
        </label>
        <StudioSelect
          id={`font-style-${location}`}
          label={t.font}
          value={controls.fontCategory}
          options={[
            { value: "All", label: t.allFonts },
            ...fontCategories.map((category) => ({
              value: category,
              label: label(category),
            })),
          ]}
          onChange={(fontCategory) => setControls({ fontCategory })}
        />
        <label className="field-label" htmlFor={`color-tone-${location}`}>
          {t.tone}
        </label>
        <StudioSelect
          id={`color-tone-${location}`}
          label={t.tone}
          value={controls.colorTone}
          options={COLOR_TONES.map((tone) => ({
            value: tone,
            label: tone === "All" ? t.allTones : label(tone),
          }))}
          onChange={(colorTone) => setControls({ colorTone })}
        />
        <label className="toggle-row">
          <span>
            <strong>{t.transforms}</strong>
            <small>{t.transformsHint}</small>
          </span>
          <input
            type="checkbox"
            checked={controls.allowTransforms}
            onChange={(e) =>
              setControls({ allowTransforms: e.target.checked })
            }
          />
        </label>
      </div>
      <Button
        className="generate-button"
        onClick={regenerate}
        disabled={!project}
      >
        <Sparkles size={16} />
        {t.generate}
      </Button>
      <details className="studio-settings">
        <summary>{t.projectAndBackup}</summary>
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
          <StudioSelect
            label={t.projects}
            value={activeId}
          options={projects.map((item) => ({
            value: item.id,
            label: item.name,
          }))}
            onChange={(id) => {
              setActiveId(id);
              setCompare([]);
              setVisible(INITIAL_PAGE_SIZE);
              setEntryDelays(new Map());
            }}
          />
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
            {t.saveProject}
          </Button>
        )}
        <label className="field-label" htmlFor={`project-rename-${location}`}>
          {t.rename}
        </label>
        <Input
          key={project?.id}
          id={`project-rename-${location}`}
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
        <div className="backup-actions">
          <button onClick={exportData}>
            <ArrowDownToLine size={15} />
            {t.export}
          </button>
          <button onClick={() => fileRef.current?.click()}>
            <ArrowUpFromLine size={15} />
            {t.import}
          </button>
        </div>
        <p className="privacy-note">{t.privacy}</p>
      </details>
    </>
  );

  return (
    <div className="studio-shell">
      <StudioHeader
        lang={lang}
        dark={dark}
        view={view}
        savedCount={project?.savedVariantIds.length ?? 0}
        onViewChange={changeView}
        onLanguageChange={() => setLang(lang === "tr" ? "en" : "tr")}
        onThemeChange={() => setDark(!dark)}
      />
      <main className="studio-main">
        <div className="intro-row">
          <div>
            <h1>{view === "explore" ? t.title : t.savedTitle}</h1>
            <p>{view === "explore" ? t.intro : t.savedIntro}</p>
          </div>
        </div>
        <div className="workspace-grid">
          <aside className="studio-sidebar" aria-label={t.filters}>
            {renderSidebar("desktop")}
          </aside>
          <section className="collection">
            <Dialog.Root open={filtersOpen} onOpenChange={setFiltersOpen}>
              <div className="mobile-filters">
                <Dialog.Trigger className="outline-action filter-trigger">
                  <SlidersHorizontal size={16} aria-hidden />
                  {t.filters}
                  <span className="filter-count">{activeFilterCount}</span>
                </Dialog.Trigger>
              </div>
              <Dialog.Portal>
                <Dialog.Overlay className="modal-overlay" />
                <Dialog.Content
                  className="filter-sheet"
                  aria-describedby={undefined}
                >
                  <div className="filter-sheet-header">
                    <Dialog.Title>{t.filters}</Dialog.Title>
                    <Dialog.Close className="small-icon" aria-label={t.close}>
                      <X size={18} />
                    </Dialog.Close>
                  </div>
                  <div className="filter-sheet-body">
                    {renderSidebar("mobile")}
                  </div>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
            <div className="collection-head">
              <div>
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
                  aria-label={t.compare}
                  onClick={() => setCompareOpen(true)}
                  disabled={selected.length !== 2}
                >
                  <ArrowLeftRight size={15} />
                  <span className="compare-label">
                    {t.compare} {compare.length > 0 && `(${compare.length}/2)`}
                  </span>
                </button>
              </div>
            </div>
            {!ready ? (
              <div className="empty-state" role="status">{t.loading}</div>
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
                      entryDelay={entryDelays.get(v.id)}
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
                  <div
                    ref={loadMoreRef}
                    className="load-more-sentinel"
                    aria-hidden="true"
                  />
                )}
              </>
            )}
          </section>
        </div>
        <StudioFooter lang={lang} />
      </main>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        aria-label={t.file}
        onChange={(event) => void readBackup(event.target.files?.[0])}
      />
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
