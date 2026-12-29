from pathlib import Path

import httpx
from fastapi import FastAPI, Request, Response
from fastapi.responses import FileResponse, RedirectResponse

BASE_DIR = Path(__file__).parent
API_URL = "http://localhost:8001"

app = FastAPI()

PUBLIC_PAGES = {
    "index", "offer", "privacy", "terms", "admin-panel", "404",
    "genshin", "hsr", "wuwa", "zzz", "silver-palace", "petit-planet", "endfield", "brawl-stars",
    "love-and-deepspace", "aniimo", "identity-v", "afk-journey", "silver-and-blood", "light-and-night",
    "where-winds-meet", "farlight-84", "marvel-rivals", "mobile-legends", "pubg-mobile", "arena-breakout",
    "blood-strike", "state-of-survival", "delta-force", "honor-of-kings", "zepeto", "new-state-mobile",
}
PUBLIC_FILES = {"main.js", "game-covers.css", "shop-game.js", "product-art.js", "components.js", "game-catalog.js", "checkout-form.js", "sw.js", "styles.css",
                "game-styles.css", "uid.css", "favicon.svg", "robots.txt", "sitemap.xml", "manifest.json"}
PUBLIC_FILES.update(f"static/images/{game}-motion-v1.mp4" for game in ("paimon", "hsr", "wuwa", "zzz"))
PUBLIC_ASSET_TYPES = {".png", ".webp", ".jpg", ".jpeg", ".gif", ".svg", ".ico", ".woff", ".woff2"}


@app.api_route(
    "/api/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
)
async def proxy(path: str, request: Request):
    url = f"{API_URL}/api/{path}"

    # trust_env=False — не ходить через системный прокси Windows (с включённым
    # VPN он перехватывал даже localhost и отдавал 503)
    async with httpx.AsyncClient(follow_redirects=True, trust_env=False) as client:
        resp = await client.request(
            method=request.method,
            url=url,
            headers={k: v for k, v in request.headers.items() if k.lower() != "host"},
            params=request.query_params,
            content=await request.body(),
        )

    return Response(
        content=resp.content,
        status_code=resp.status_code,
        headers=dict(resp.headers),
    )


# Кэш браузера: картинки меняются редко — сутки; css/js — 5 минут (обновы доезжают быстро)
CACHE_RULES = {
    (".webp", ".png", ".jpg", ".svg", ".ico"): "public, max-age=86400",
    (".css", ".js"): "public, max-age=300",
}


def _cache_header(filename: str) -> str | None:
    for exts, value in CACHE_RULES.items():
        if filename.lower().endswith(exts):
            return value
    return None


@app.get("/{path:path}")
async def static(path: str):
    path = path.removeprefix("assets/")
    if not path:
        return FileResponse(BASE_DIR / "index.html")
    parts = path.split("/")
    page = path.removesuffix(".html")
    asset = (parts[0] in ("static", "images") and
             all(part and not part.startswith(".") for part in parts) and
             Path(path).suffix.lower() in PUBLIC_ASSET_TYPES)
    if page not in PUBLIC_PAGES and path not in PUBLIC_FILES and not asset:
        return FileResponse(BASE_DIR / "404.html", status_code=404)

    # Чистые URL: /genshin.html → 301 на /genshin (одна каноничная ссылка)
    if path.endswith(".html"):
        clean = path[:-5]
        return RedirectResponse("/" if clean == "index" else f"/{clean}", status_code=301)

    file = (BASE_DIR / path).resolve()
    base = BASE_DIR.resolve()

    # Защита от выхода за пределы директории (по границе каталога, не по префиксу строки)
    if base != file and base not in file.parents:
        return FileResponse(BASE_DIR / "404.html", status_code=404)

    # Чистые URL: /genshin → genshin.html
    if not file.is_file():
        html_file = file.with_name(file.name + ".html")
        if html_file.is_file():
            file = html_file

    if file.is_file():
        cache = _cache_header(file.name)
        headers = {"Cache-Control": cache} if cache else None
        return FileResponse(file, headers=headers)

    return FileResponse(BASE_DIR / "404.html", status_code=404)
