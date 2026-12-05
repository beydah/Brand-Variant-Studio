# Design system and architecture

## Product model

The studio organizes work into projects. Each project has a name, brand name, generation controls, generated variants, and saved variant IDs. Generation currently produces batches of 100 typography and palette combinations. Users can filter by font category and color tone, save favorites, and compare two variants.

## Runtime and structure

- **App shell:** Next.js 16 App Router under `src/app/`.
- **UI:** React and TypeScript, Tailwind CSS 4 utilities, and shadcn-style components built from Radix UI primitives.
- **Studio feature:** `src/features/studio/` owns the domain model, IndexedDB access, and primary studio interface.
- **Shared components:** `src/components/` contains reusable application components and UI primitives.
- **Localization:** `src/i18n/studio.ts` holds English and Turkish interface copy.
- **Agent interfaces:** `src/features/agents/` defines tool schemas and browser registration. `src/app/api/mcp/route.ts` exposes the stateless tools over HTTP. See [Agent tools](agent-tools.md).

Keep browser APIs such as IndexedDB behind client-side code. The server-rendered shell must not assume `window`, `document`, or `indexedDB` exists.

## Persistence and backup contract

The browser database is named `BrandVariantStudioProjects`; its `projects` object store uses project IDs as keys. Project data remains within the current browser profile and origin. There is no account-based synchronization.

JSON backups use the `brand-variant-studio` format marker and version `1`. The parser validates project fields, timestamps, generation controls, font and palette values, unique variant IDs, and saved-variant references before import. Restore inserts projects in one IndexedDB write transaction. If an imported ID conflicts with an existing project, the imported record receives a fresh ID. Preserve these safeguards when extending the schema.

## Interface conventions

- Keep English and Turkish experiences behaviorally equivalent. Update both dictionaries in `src/i18n/studio.ts` when adding user-facing copy.
- Maintain responsive layout and keyboard-accessible controls.
- Use the established light and dark themes and shared UI primitives before introducing one-off patterns.
- Keep statuses, errors, and destructive actions clear in both languages.

## Quality checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
```
