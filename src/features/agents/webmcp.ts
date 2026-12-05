import { createFavoriteTool, createStudioTools, ToolInputError } from './tools.ts';
import type { Project } from '../studio/model.ts';

type StudioTool = ReturnType<typeof createFavoriteTool>;
type ModelContext = {
  registerTool(
    tool: StudioTool,
    options: { signal: AbortSignal },
  ): void | Promise<void>;
  unregisterTool?(name: string): void;
  waitForToolsUntil?(ready: Promise<unknown>): void;
};

export function registerStudioTools({
  getActiveProject,
  saveFavorite,
}: {
  getActiveProject: () => Pick<Project, 'variants' | 'brandName' | 'savedVariantIds'> | undefined;
  saveFavorite: (variantId: string) => Promise<void>;
}) {
  if (typeof document === 'undefined') return;
  const context = (document as Document & { modelContext?: ModelContext }).modelContext
    ?? (navigator as Navigator & { modelContext?: ModelContext }).modelContext;
  if (!context?.registerTool) return;
  const lifecycle = new AbortController();
  const tools = [...createStudioTools(getActiveProject), createFavoriteTool(saveFavorite)];

  const registered = new Set<string>();
  const registrations = tools.map(async (tool) => {
    try {
      const registration = context.registerTool({
        ...tool,
        async execute(input) {
          try {
            if (lifecycle.signal.aborted) throw new ToolInputError('This studio tool is no longer available.');
            return await tool.execute(input);
          } catch (error) {
            return { error: error instanceof ToolInputError ? error.message : 'The studio could not complete this action.' };
          }
        },
      }, { signal: lifecycle.signal });
      if (registration) await registration;
      if (!lifecycle.signal.aborted) registered.add(tool.name);
    } catch {
      // An unavailable browser tool must not interrupt the studio.
    }
  });
  context.waitForToolsUntil?.(Promise.allSettled(registrations));
  return () => {
    lifecycle.abort();
    for (const name of registered) context.unregisterTool?.(name);
  };
}
