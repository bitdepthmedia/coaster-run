"""Serve only game assets and the browser modules."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import argparse

ROOT = Path(__file__).resolve().parents[1]

class GameHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        path = urlsplit(self.path).path
        if path == "/" or path.endswith((".html", ".js", ".css")):
            self.send_header("Cache-Control", "no-cache, must-revalidate")
        super().end_headers()

    def translate_path(self, path):
        route = urlsplit(path).path
        # Serve the same self-contained build on web and file launches. A cached
        # module from an earlier game cannot be paired with a newer end screen.
        if route in ("/", "/index.html"):
            return str(ROOT / "Coaster Run.html")
        if route in ("/game.js", "/engine.js", "/cast.js", "/sound.js", "/feed.js", "/online.js"):
            return str(ROOT / "src" / route[1:])
        return super().translate_path(path)

    def list_directory(self, path):
        self.send_error(404)
        return None

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=4185)
    args = parser.parse_args()
    handler = partial(GameHandler, directory=str(ROOT / "public"))
    ThreadingHTTPServer(("0.0.0.0", args.port), handler).serve_forever()
