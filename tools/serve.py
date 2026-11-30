"""Dev server: like `python3 -m http.server`, but sends Cache-Control: no-store so edited
modules are never served stale. Usage: python3 tools/serve.py [port]

Dev only (never deployed): `PUT /__save/og/<name>` writes the request body into assets/og/ so the
page can export the link-preview image it renders itself. Localhost only."""
import functools, http.server, os, sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OG = os.path.join(ROOT, 'assets', 'og')

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, *a):  # quiet
        pass
    def do_PUT(self):
        if self.client_address[0] not in ('127.0.0.1', '::1') or not self.path.startswith('/__save/og/'):
            return self.send_error(403)
        name = os.path.basename(self.path.split('?')[0])
        if not name or not name.lower().endswith(('.jpg', '.png', '.webp')):
            return self.send_error(400, 'bad name')
        n = int(self.headers.get('Content-Length', 0))
        if n <= 0 or n > 20 * 1024 * 1024:
            return self.send_error(413)
        os.makedirs(OG, exist_ok=True)
        with open(os.path.join(OG, name), 'wb') as f:
            f.write(self.rfile.read(n))
        self.send_response(201); self.send_header('Content-Type', 'text/plain'); self.end_headers()
        self.wfile.write(f'saved assets/og/{name} ({n} bytes)'.encode())

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8741
http.server.ThreadingHTTPServer(('', port), functools.partial(Handler, directory=ROOT)).serve_forever()
