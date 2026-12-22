# Colab/Kaggle terminal server.
# Run in a notebook cell:
#   !pip install -q requests
#   !python colab_server.py
# It prints a public URL and a one-time token. Use them with colab_client.py.

import json
import os
import secrets
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("COLAB_PORT", "8000"))
TOKEN = secrets.token_urlsafe(24)


class Handler(BaseHTTPRequestHandler):
    def _json(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._json(200, {"ok": True})
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/run":
            self._json(404, {"error": "not found"})
            return
        if self.headers.get("X-Token") != TOKEN:
            self._json(403, {"error": "bad token"})
            return
        length = int(self.headers.get("Content-Length", "0"))
        data = json.loads(self.rfile.read(length) or b"{}")
        command = data.get("command", "")
        timeout = int(data.get("timeout", 120))
        try:
            p = subprocess.run(
                command,
                shell=True,
                capture_output=True,
                text=True,
                timeout=timeout,
            )
            self._json(200, {"returncode": p.returncode, "stdout": p.stdout, "stderr": p.stderr})
        except subprocess.TimeoutExpired:
            self._json(200, {"returncode": -1, "stdout": "", "stderr": "timeout"})
        except Exception as e:
            self._json(200, {"returncode": -1, "stdout": "", "stderr": str(e)})


def start_tunnel():
    url = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64"
    if not os.path.exists("cloudflared"):
        subprocess.run(["wget", "-q", url, "-O", "cloudflared"], check=False)
        subprocess.run(["chmod", "+x", "cloudflared"], check=False)
    if not os.path.exists("cloudflared"):
        return None
    proc = subprocess.Popen(
        ["./cloudflared", "tunnel", "--url", f"http://localhost:{PORT}"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
    )
    for _ in range(80):
        line = proc.stderr.readline()
        if not line:
            break
        if "trycloudflare.com" in line:
            import re
            m = re.search(r"https://[a-zA-Z0-9.-]+\.trycloudflare\.com", line)
            if m:
                return m.group(0)
    return None


def main():
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    print(f"LOCAL_URL=http://localhost:{PORT}")
    print(f"TOKEN={TOKEN}")
    if "--tunnel" in sys.argv:
        public = start_tunnel()
        print(f"PUBLIC_URL={public or 'tunnel failed'}")
    print("Server is running. Send commands with colab_client.py")
    try:
        while True:
            import time
            time.sleep(3600)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()