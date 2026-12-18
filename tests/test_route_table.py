"""Route-table snapshot — the safety net for the src/app.py → routers refactor.

The split moves each route handler out of app.py into a per-resource APIRouter
one PR at a time. A code-move must not add, drop, or rename any route, so this
test freezes the full set of registered (path, method) pairs and fails loudly
if the surface changes. Update EXPECTED_ROUTES only for a *deliberate* route
change, never to paper over an accidental one during the migration.

HEAD is excluded: FastAPI auto-pairs it with every GET, so tracking it adds
noise without catching anything a GET wouldn't already catch.
"""

from typing import Any

import app

# (path, method) pairs. Each @app.get/@router.post/etc. registers one Route, so
# a path serving two verbs appears as two entries. Generated from app.app.routes.
EXPECTED_ROUTES = {
    ("/", "GET"),
    ("/accounts", "GET"),
    ("/accounts/{aid}", "GET"),
    ("/budget", "GET"),
    ("/what-if", "GET"),
    ("/api/accounts", "GET"),
    ("/api/accounts", "POST"),
    ("/api/accounts/{aid}", "DELETE"),
    ("/api/accounts/{aid}", "PUT"),
    ("/api/accounts/{aid}/activity", "GET"),
    ("/api/accounts/{aid}/balance", "POST"),
    ("/api/accounts/{aid}/history", "GET"),
    ("/api/accounts/{aid}/projection", "GET"),
    ("/api/auth/login", "POST"),
    ("/api/auth/logout", "POST"),
    ("/api/auth/me", "DELETE"),
    ("/api/auth/me", "GET"),
    ("/api/auth/password", "PUT"),
    ("/api/auth/register", "POST"),
    ("/api/budget", "GET"),
    ("/api/budget/groups", "POST"),
    ("/api/budget/groups/{gid}", "DELETE"),
    ("/api/budget/groups/{gid}", "PUT"),
    ("/api/budget/envelopes", "POST"),
    ("/api/budget/envelopes/{eid}", "DELETE"),
    ("/api/budget/apply-what-if", "POST"),
    ("/api/budget/envelopes/{eid}", "PUT"),
    ("/api/budget/income", "POST"),
    ("/api/budget/income/{iid}", "DELETE"),
    ("/api/cashflow/baseline", "GET"),
    ("/api/budget/income/{iid}", "PUT"),
    ("/api/categories", "GET"),
    ("/api/categories", "POST"),
    ("/api/categories/{cid}", "DELETE"),
    ("/api/docs/{slug}", "GET"),
    ("/api/export", "GET"),
    ("/api/goals", "GET"),
    ("/api/goals", "POST"),
    ("/api/goals/{gid}", "DELETE"),
    ("/api/goals/{gid}", "PUT"),
    ("/api/history/all", "GET"),
    ("/api/history/networth", "GET"),
    ("/api/openapi.json", "GET"),
    ("/api/prefs", "GET"),
    ("/api/prefs", "PUT"),
    ("/api/projections", "GET"),
    ("/api/rates", "GET"),
    ("/api/rates", "PUT"),
    ("/api/subscriptions", "GET"),
    ("/api/subscriptions", "POST"),
    ("/api/subscriptions/occurrences", "GET"),
    ("/api/subscriptions/post-due", "POST"),
    ("/api/subscriptions/{sid}", "DELETE"),
    ("/api/subscriptions/{sid}", "PUT"),
    ("/api/subscriptions/{sid}/post", "POST"),
    ("/api/subscriptions/{sid}/postings/{date}", "DELETE"),
    ("/api/subscriptions/{sid}/skip", "POST"),
    ("/api/summary", "GET"),
    ("/api/tokens", "GET"),
    ("/api/tokens", "POST"),
    ("/api/tokens/{token_id}", "DELETE"),
    ("/api/transactions", "GET"),
    ("/api/transactions", "POST"),
    ("/api/transactions/import/commit", "POST"),
    ("/api/transactions/import/preview", "POST"),
    ("/api/transactions/{tid}", "DELETE"),
    ("/api/transactions/{tid}", "PUT"),
    ("/api/transfers", "POST"),
    ("/docs", "GET"),
    ("/goals", "GET"),
    ("/guide", "GET"),
    ("/healthz", "GET"),
    ("/icons/{name}", "GET"),
    ("/login", "GET"),
    ("/manifest.json", "GET"),
    ("/overview", "GET"),
    ("/redoc", "GET"),
    ("/scheduled", "GET"),
    ("/settings", "GET"),
    ("/subscriptions", "GET"),
    ("/transactions", "GET"),
}


def _flatten(routes: list[Any]) -> list[Any]:
    # Since FastAPI 0.165, include_router() keeps each router as a wrapper in
    # app.routes instead of copying its routes in; the wrapper resolves its
    # routes (with the include prefix applied) via effective_candidates().
    # Older FastAPI has no wrappers, so this is a plain pass-through there.
    flat: list[Any] = []
    for r in routes:
        if hasattr(r, "effective_candidates"):
            flat.extend(_flatten(r.effective_candidates()))
        else:
            flat.append(r)
    return flat


def _registered_routes() -> set[tuple[str, str]]:
    return {
        (r.path, m)
        for r in _flatten(app.app.routes)
        if getattr(r, "methods", None)
        for m in r.methods
        if m != "HEAD"
    }


def test_route_walk_finds_included_router_routes() -> None:
    # Guards the helper above: if a FastAPI upgrade changes how included
    # routers are stored again, the snapshot would otherwise fail with an
    # empty set rather than pointing at the cause.
    assert ("/api/accounts", "GET") in _registered_routes()


def test_route_table_matches_snapshot() -> None:
    assert _registered_routes() == EXPECTED_ROUTES
