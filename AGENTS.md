<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules (PantryPal, migrated from a Django app)

- Pure rules live in `src/lib/matching.ts`, `recipes.ts`, `validate.ts` and `rules.ts`, with tests in `src/test/pantry-rules.test.ts`. Why: they are ports of the original Python modules and must stay testable without a database.
- All data access goes through server functions in `src/lib/pantry.functions.ts` that use `requireSupabaseAuth` and the signed-in user's client; pages fetch with `useQuery` in components, not loaders. Why: row rules apply per user and the server render has no user token.
- The service-role client is used only to resolve shared catalog ingredients, look up a recipient by username, write profiles and recipe deliveries, and delete an account. Why: the shared catalog holds names other users typed, which must never reach another user's browser.
- Sign-in is Lovable Auth (`lovable.auth`); never call `supabase.auth`. Signed-in pages live under `src/routes/_authenticated/`, whose layout also asks new users for a username. Why: recipe sharing is addressed by username.
- AI calls go through `generateJson` in `src/lib/ai.server.ts` with no automatic retries and no timeout; every AI recipe passes `validateRecipe` before display or saving. Why: the original spec forbids showing unchecked recipes or retrying silently.
- Page styling is plain class rules in `src/styles.css` below the Tailwind setup, coloured only through the tokens in `:root`; pages reuse those classes (`card`, `button`, `segmented`, `recipe`, ...) instead of ad-hoc utility colours. Why: one place restyles every page.
- On phones the pantry page shows either the pantry or the meals column, chosen by the URL hash (`#recipes`/`#ai` = meals) via `usePantryView` in `Shell.tsx`; the bottom tab bar links to those hashes. Why: both columns stay one route and one query.
- Integer IDs are kept for catalog, pantry and recipe tables. Why: records exported from the original database keep their IDs on import.
