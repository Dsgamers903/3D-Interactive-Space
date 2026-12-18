import functools
import http.server
import os
import socketserver
import sys
import threading
import webview


def get_base_dir() -> str:
    """Return the directory containing bundled web assets."""
    if hasattr(sys, "_MEIPASS"):
        return sys._MEIPASS
    return os.path.dirname(os.path.abspath(__file__))


def get_save_path() -> str:
    """Return a persistent per-user path for saved scenes."""
    app_data = os.environ.get("APPDATA") or os.path.expanduser("~")
    save_dir = os.path.join(app_data, "3DInteractiveSpace")
    os.makedirs(save_dir, exist_ok=True)
    return os.path.join(save_dir, "scene.json")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript",
        ".mjs": "application/javascript",
        ".css": "text/css",
        ".html": "text/html",
    }

    def do_GET(self):
        if self.path == "/api/scene":
            save_path = get_save_path()
            if not os.path.exists(save_path):
                self.send_response(204)
                self.end_headers()
                return
            with open(save_path, "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().do_GET()

    def do_POST(self):
        if self.path == "/api/scene":
            length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(length)
            with open(get_save_path(), "wb") as f:
                f.write(body)
            resp = b'{"ok":true}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(resp)))
            self.end_headers()
            self.wfile.write(resp)
            return
        self.send_error(404)

    def log_message(self, format, *args):
        # Suppress console noise in windowed mode
        pass


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


def create_server(handler):
    for port in (48123, 0):
        try:
            return ThreadingHTTPServer(("127.0.0.1", port), handler)
        except OSError:
            continue
    raise RuntimeError("Unable to bind local server")


def main():
    base_dir = get_base_dir()
    handler = functools.partial(QuietHandler, directory=base_dir)
    server = create_server(handler)
    port = server.server_address[1]

    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()

    try:
        webview.create_window(
            "3D Interactive Space",
            f"http://127.0.0.1:{port}/index.html",
            width=1280,
            height=800,
            min_size=(800, 600),
        )
        webview.start()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
