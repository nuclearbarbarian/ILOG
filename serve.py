"""
Local dev server with HTTP Range Request support (required for PMTiles).

Python's built-in http.server does NOT support Range headers, so PMTiles
files fail to load. This server adds that support.

Usage:
    python3 serve.py          # serves on port 8080
    python3 serve.py 9000     # custom port
"""

import http.server
import os
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
DIRECTORY = os.path.dirname(os.path.abspath(__file__))


class RangeHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    """SimpleHTTPRequestHandler with Range header support."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def do_GET(self):
        range_header = self.headers.get('Range')
        if not range_header:
            return super().do_GET()

        # Parse Range: bytes=START-END
        try:
            path = self.translate_path(self.path)
            if not os.path.isfile(path):
                self.send_error(404)
                return

            file_size = os.path.getsize(path)
            range_spec = range_header.replace('bytes=', '')
            parts = range_spec.split('-')
            start = int(parts[0]) if parts[0] else 0
            end = int(parts[1]) if parts[1] else file_size - 1
            end = min(end, file_size - 1)
            length = end - start + 1

            self.send_response(206)
            ctype = self.guess_type(path)
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Range', f'bytes {start}-{end}/{file_size}')
            self.send_header('Content-Length', str(length))
            self.send_header('Accept-Ranges', 'bytes')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()

            with open(path, 'rb') as f:
                f.seek(start)
                self.wfile.write(f.read(length))

        except Exception:
            self.send_error(500)

    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Accept-Ranges', 'bytes')
        super().end_headers()


if __name__ == '__main__':
    with http.server.HTTPServer(('', PORT), RangeHTTPRequestHandler) as httpd:
        print(f'Serving {DIRECTORY} on http://localhost:{PORT}')
        print('Range requests enabled (required for PMTiles)')
        httpd.serve_forever()
