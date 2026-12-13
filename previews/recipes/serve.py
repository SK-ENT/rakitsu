"""Serve the read-only catalog and privacy-preserving daily recipe counters."""
import argparse
from contextlib import closing
from datetime import datetime, timedelta, timezone
from functools import partial
from html import escape
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sqlite3
import os
from urllib.parse import parse_qs, unquote, urlsplit

EVENTS = ("view", "preview", "download")


def engagement_chart(days, engagement):
    today = datetime.now(timezone.utc).date()
    dates = [(today - timedelta(days=offset)).isoformat() for offset in reversed(range(days))]
    series = [(day, [engagement.get((day, event), 0) for event in EVENTS]) for day in dates]
    peak = max(1, *(max(values) for _, values in series))
    colors = ("#176b56", "#3465a4", "#a85116")
    labels = ("Views", "Preview clicks", "Downloads")
    width = 690 / days
    bars, ticks, rows = [], [], []
    for index, (day, values) in enumerate(series):
        x = 55 + index * width
        for series_index, (value, color) in enumerate(zip(values, colors)):
            height = 158 * value / peak
            bars.append(f'<rect x="{x + width * series_index / 4:.2f}" y="{184 - height:.2f}" '
                        f'width="{width / 5:.2f}" height="{height:.2f}" fill="{color}"/>')
        if index in {0, days // 2, days - 1}:
            ticks.append(f'<text x="{x + width / 4:.1f}" y="209" text-anchor="middle">{day[5:]}</text>')
        rows.append(f'<tr><th scope="row">{day}</th>' + "".join(f"<td>{n}</td>" for n in values) + "</tr>")
    legend = " · ".join(f'<strong style="color:{color}">{label}</strong>' for color, label in zip(colors, labels))
    return (
        f'<h2>Daily engagement</h2><p>{legend}</p>'
        '<svg viewBox="0 0 760 220" role="img" aria-label="Daily recipe engagement chart; exact data below">'
        '<path d="M45 26V184H745" fill="none" stroke="#84958d"/>'
        f'<text x="40" y="31" text-anchor="end">{peak}</text><text x="40" y="189" text-anchor="end">0</text>'
        + "".join(bars + ticks) + '</svg><details><summary>Daily values (UTC)</summary>'
        '<table><thead><tr><th>Date</th><th>Views</th><th>Preview clicks</th><th>Downloads</th></tr></thead><tbody>'
        + "".join(rows) + '</tbody></table></details>'
    )


class CatalogHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".txt": "text/plain; charset=utf-8"}

    def log_message(self, *_args):
        # The default handler logs the client IP and raw request URL.
        pass

    def end_headers(self):
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def list_directory(self, _path):
        self.send_error(404, "Not found")
        return None

    def _asset_allowed(self, path):
        """Only expose catalog assets and packaged downloads, never source files."""
        relative = Path(unquote(urlsplit(path).path).lstrip("/"))
        if relative == Path("."):
            relative = Path("index.html")
        if not relative.parts or any(part in ("", ".", "..") or part.startswith(".") for part in relative.parts):
            return False
        if relative.parts[0] == "downloads":
            return len(relative.parts) == 2 and relative.suffix == ".zip"
        if relative.parts[0] == "recipes":
            return len(relative.parts) == 3 and relative.name in {
                "README.md", "example-output.md", "settings-preview.json", "workflow.svg", "problem-story.svg"
            }
        return len(relative.parts) == 1 and relative.name in {
            "index.html", "app.js", "ja.js", "style.css", "catalog.json", "stories.json", "replays.json", "LICENSE-RECIPES.txt", "rakitsu-logo.svg"
        }

    def translate_path(self, path):
        if self.server.mode == "dgx":
            return super().translate_path(path)
        if self.server.mode == "dashboard" or not self._asset_allowed(path):
            return str(Path(self.directory) / "__not_found__")
        return super().translate_path(path)

    def send_error(self, code, message=None, explain=None):
        # Some default error messages include the caller's input.
        super().send_error(code, self.responses.get(code, ("Error",))[0])

    def recipes(self):
        with (Path(self.directory) / "catalog.json").open() as source:
            return {row["id"]: row["title"] for row in json.load(source)}

    def counters(self, recipe=None, event=None, *, days=30):
        today = datetime.now(timezone.utc).date()
        with closing(sqlite3.connect(self.server.database)) as db, db:
            db.execute("""
                CREATE TABLE IF NOT EXISTS counts (
                    day TEXT, recipe TEXT, event TEXT, total INTEGER,
                    PRIMARY KEY (day, recipe, event)
                )
            """)
            db.execute("DELETE FROM counts WHERE day < ?", (str(today - timedelta(days=29)),))
            if recipe is not None:
                db.execute("""
                    INSERT INTO counts VALUES (?, ?, ?, 1)
                    ON CONFLICT (day, recipe, event) DO UPDATE SET total = total + 1
                """, (str(today), recipe, event))
                return None
            return {
                (day, recipe, event): total for day, recipe, event, total in db.execute(
                    "SELECT day, recipe, event, total FROM counts WHERE day >= ?",
                    (str(today - timedelta(days=days - 1)),)
                )
            }

    def firestore_counters(self, recipe=None, event=None, *, days=30):
        """Read/write daily counters in Firestore when running in Cloud Run."""
        client = self.server.firestore
        today = datetime.now(timezone.utc).date()
        if recipe is not None:
            from google.cloud.firestore_v1 import Increment
            client.collection(self.server.firestore_collection).document(
                f"{today.isoformat()}__{recipe}__{event}"
            ).set({"day": today.isoformat(), "recipe": recipe, "event": event,
                   "total": Increment(1),
                   "expireAt": datetime.combine(today + timedelta(days=30), datetime.min.time(), timezone.utc)},
                  merge=True)
            return None
        cutoff = today - timedelta(days=days - 1)
        result = {}
        recipes = self.recipes()
        for row in client.collection(self.server.firestore_collection).where(
            "day", ">=", cutoff.isoformat()
        ).stream():
            value = row.to_dict()
            key = (value.get("day"), value.get("recipe"), value.get("event"))
            if key[1] in recipes and key[2] in EVENTS:
                result[key] = result.get(key, 0) + int(value.get("total", 0))
        return result

    def record_or_read_counters(self, recipe=None, event=None, *, days=30):
        if self.server.firestore is not None:
            return self.firestore_counters(recipe, event, days=days)
        return self.counters(recipe, event, days=days)

    def do_POST(self):
        if self.path != "/analytics/event" or self.server.mode not in {"public", "dgx"}:
            self.send_error(404)
            return
        if self.headers.get("Sec-Fetch-Site") != "same-origin":
            self.send_error(403)
            return
        length = self.headers.get("Content-Length", "")
        if self.headers.get("Content-Type") != "application/json" or length not in {
            str(size) for size in range(1, 257)
        }:
            self.send_error(400)
            return
        try:
            payload = json.loads(self.rfile.read(int(length)))
        except (ValueError, RecursionError):
            self.send_error(400)
            return
        if (not isinstance(payload, dict) or payload.keys() != {"recipe", "event"}
                or not isinstance(payload["recipe"], str) or payload["recipe"] not in self.recipes()
                or payload["event"] not in EVENTS):
            self.send_error(400)
            return
        self.record_or_read_counters(payload["recipe"], payload["event"])
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        if self.path == "/healthz":
            self.send_response(200)
            self.send_header("Content-Length", "2")
            self.end_headers()
            self.wfile.write(b"OK")
            return
        url = urlsplit(self.path)
        if url.path != "/analytics":
            super().do_GET()
            return
        if self.server.mode not in {"dashboard", "dgx"}:
            self.send_error(404)
            return
        selected = parse_qs(url.query).get("days", ["30"])[0]
        days = int(selected) if selected in {"7", "14", "30"} else 30
        recipes = self.recipes()
        daily = self.record_or_read_counters(days=days)
        totals = {}
        engagement = {}
        for (day, recipe, event), count in daily.items():
            if recipe in recipes and event in EVENTS:
                totals[recipe, event] = totals.get((recipe, event), 0) + count
                engagement[day, event] = engagement.get((day, event), 0) + count
        rows = []
        for recipe, title in recipes.items():
            cells = "".join(f"<td>{totals.get((recipe, event), 0)}</td>" for event in EVENTS)
            rows.append(f'<tr id="{escape(recipe)}"><th scope="row">{escape(title)}</th>{cells}</tr>')
        ranges = " ".join(
            f'<a href="?days={n}" aria-current="page">{n} days</a>' if n == days
            else f'<a href="?days={n}">{n} days</a>'
            for n in (7, 14, 30)
        )
        chart = engagement_chart(days, engagement)
        metrics_url = os.environ.get("RECIPES_METRICS_URL", "")
        operations = (
            f'<p><a href="{escape(metrics_url)}">Google Cloud service metrics</a>'
            ' for HTTP requests, errors, and latency. Requests include assets and automated traffic.</p>'
            if self.server.mode == "dashboard" and metrics_url.startswith("https://") else ""
        )
        back = '<a href="/">Back to recipes</a>' if self.server.mode == "dgx" else ""
        body = ("""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rakitsu Recipes analytics</title>
<style>
body{font:1rem/1.5 system-ui;max-width:58rem;margin:2rem auto;padding:0 1rem}
table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #bbb;padding:.5rem;text-align:left}
td{text-align:right;font-variant-numeric:tabular-nums}
nav a{display:inline-block;padding:.35rem .65rem}
nav a[aria-current]{background:#165844;color:#fff;border-radius:.35rem}
svg{display:block;width:100%;height:auto;margin:.5rem 0}
details{margin:1rem 0 2rem}
</style>
""" + back + """
<h1>Rakitsu Recipes analytics</h1>
<p>Last """ + str(days) + """ UTC days. Views count explicit opens. Preview clicks include workflows,
configuration selections and reports. Downloads count ZIP clicks.</p>
<p>Only daily totals by recipe are stored.</p>
<nav aria-label="Time range">""" + ranges + """</nav>
""" + chart + operations + """
<h2>Totals by recipe</h2>
<table><thead><tr><th>Recipe</th><th>Views</th><th>Preview clicks</th><th>Downloads</th></tr></thead>
<tbody>""" + "".join(rows) + "</tbody></table></html>").encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8818)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--directory", type=Path, required=True)
    parser.add_argument("--database", type=Path)
    parser.add_argument("--mode", choices=("public", "dashboard", "dgx"), default="dgx")
    parser.add_argument("--firestore-project", default=os.environ.get("GOOGLE_CLOUD_PROJECT"))
    parser.add_argument("--firestore-database", default=os.environ.get("RECIPES_FIRESTORE_DATABASE", "(default)"))
    parser.add_argument("--firestore-collection", default=os.environ.get("RECIPES_FIRESTORE_COLLECTION", "rakitsu-recipes-daily"))
    args = parser.parse_args()
    if args.database and args.database.resolve().is_relative_to(args.directory.resolve()):
        parser.error("The database must be outside the served directory")
    handler = partial(CatalogHandler, directory=args.directory)
    with ThreadingHTTPServer((args.host, args.port), handler) as server:
        server.database = args.database
        server.mode = args.mode
        server.firestore = None
        server.firestore_collection = args.firestore_collection
        if args.mode != "dgx" and args.firestore_project:
            try:
                from google.cloud import firestore
                server.firestore = firestore.Client(project=args.firestore_project, database=args.firestore_database)
            except ImportError as exc:
                parser.error(f"Firestore mode requires google-cloud-firestore: {exc}")
        if server.firestore is None and args.mode != "dgx":
            parser.error("Cloud Run mode requires --firestore-project or GOOGLE_CLOUD_PROJECT")
        if server.firestore is None and not args.database:
            parser.error("DGX mode requires --database")
        server.serve_forever()
