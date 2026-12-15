# Comments embed — signed-out `/api/auth/user` console noise (PCD-267)

## What visitors see

On writing and notes pages, the Replit discuss iframe (`PUBLIC_COMMENTS_ORIGIN`, default `https://astro-discuss--dh-design.replit.app`) loads and requests `GET /api/auth/user` with cookies. Signed-out visitors get **HTTP 401** and DevTools logs a red error such as:

`Failed to load resource: the server responded with a status of 401 ()`

The comments UI still works; this is session-probe noise.

## Why `davidhoang-web` cannot fix this safely

- The request runs **inside the third-party iframe origin** (Replit discuss), not on davidhoang.com.
- `CommentsSection.astro` only mounts the sandboxed iframe; it cannot catch or rewrite cross-origin fetch/console behavior.
- Proxying the whole discuss app onto davidhoang.com would couple session cookies and auth to our domain and risks changing login/sign-in behavior.

## Where to fix

In the **discuss host** (Replit `astro-discuss` / `dh-design` codebase):

1. **Preferred:** `GET /api/auth/user` returns **200** with an explicit signed-out body (e.g. `null` or `{}`) instead of **401** when no session exists.
2. **Alternative:** the embed’s React Query auth probe uses the existing `on401: "returnNull"` query helper for `["/api/auth/user"]` only (the bundle already supports `returnNull`; the default auth query uses `on401: "throw"`).

Auth behavior for signed-in users (session cookie, `/api/login`, comment POST) should stay unchanged.

## How to verify

1. Open a writing post with comments in a signed-out browser (no discuss session cookies).
2. Scroll the Discussion section into view and wait for the iframe to load.
3. DevTools console should show **no red 401** for `/api/auth/user`.
4. Confirm comments still list, sign-in still opens `/api/login`, and posting still works when signed in.