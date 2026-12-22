# Terminal client for colab_server.py.
# Usage:
#   python colab_client.py <URL> <TOKEN> "nvidia-smi"
#   python colab_client.py <URL> <TOKEN>          # interactive mode

import json
import sys
import urllib.request


def send(url, token, command, timeout=120):
    body = json.dumps({"command": command, "timeout": timeout}).encode("utf-8")
    req = urllib.request.Request(
        url.rstrip("/") + "/run",
        data=body,
        headers={"Content-Type": "application/json", "X-Token": token},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout + 30) as r:
        return json.loads(r.read().decode("utf-8"))


def main():
    if len(sys.argv) < 3:
        print("Usage: python colab_client.py <URL> <TOKEN> [command]")
        return
    url, token = sys.argv[1], sys.argv[2]
    if len(sys.argv) > 3:
        res = send(url, token, " ".join(sys.argv[3:]))
        print(res.get("stdout", ""), end="")
        if res.get("stderr"):
            print(res["stderr"], end="", file=sys.stderr)
        sys.exit(res.get("returncode", 0))
    print("Connected. Type a command, or 'exit'.")
    while True:
        try:
            cmd = input("colab> ")
        except EOFError:
            break
        if cmd.strip() in ("exit", "quit"):
            break
        if not cmd.strip():
            continue
        res = send(url, token, cmd)
        print(res.get("stdout", ""), end="")
        if res.get("stderr"):
            print(res["stderr"], end="", file=sys.stderr)


if __name__ == "__main__":
    main()