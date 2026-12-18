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


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript",
        ".mjs": "application/javascript",
        ".css": "text/css",
        ".html": "text/html",
    }

    def log_message(self, format, *args):
        # Suppress console noise in windowed mode
        pass


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


def main():
    base_dir = get_base_dir()
    handler = functools.partial(QuietHandler, directory=base_dir)
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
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
