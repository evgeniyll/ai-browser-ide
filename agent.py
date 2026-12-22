#!/usr/bin/env python3
"""Free cloud AI agent.

Tries several free providers in order and prints the first successful answer.
No paid keys are required for GitHub Models (uses gh token), LLM7 or Pollinations.
Groq and Gemini are used only when their API keys are present in the environment.

Usage:
    python agent.py "your prompt"
    python agent.py --provider groq "your prompt"
    python agent.py --out answer.txt "your prompt"
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.request

TIMEOUT = 60


def http_post(url, headers, body):
    data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        raise RuntimeError("HTTP {} {}: {}".format(e.code, e.reason, body[:300]))


def http_get(url, headers=None):
    req = urllib.request.Request(url, headers=headers or {})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return r.status, r.read().decode("utf-8", "replace")


def parse_answer(raw):
    """Accept either a JSON chat-completion or a plain-text body."""
    raw = raw.strip()
    if raw.startswith("{"):
        try:
            d = json.loads(raw)
            if "choices" in d:
                msg = d["choices"][0].get("message", {})
                return (msg.get("content") or msg.get("reasoning")
                        or d["choices"][0].get("text") or "").strip()
            if "candidates" in d:
                return d["candidates"][0]["content"]["parts"][0].get("text", "").strip()
            if "content" in d:
                return str(d["content"]).strip()
        except Exception:
            pass
    return raw


def gh_token():
    t = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if t:
        return t
    try:
        import subprocess
        out = subprocess.check_output(["gh", "auth", "token"], text=True, stderr=subprocess.DEVNULL)
        return out.strip()
    except Exception:
        return None


def provider_github_models(prompt, model):
    token = gh_token()
    if not token:
        raise RuntimeError("no GitHub token (run: gh auth login)")
    url = "https://models.github.ai/inference/chat/completions"
    headers = {"Authorization": "Bearer " + token, "Content-Type": "application/json",
               "Accept": "application/json"}
    body = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 512}
    status, raw = http_post(url, headers, body)
    return parse_answer(raw)


def groq_keys():
    keys = []
    v = os.environ.get("GROQ_API_KEYS") or os.environ.get("GROQ_API_KEY")
    if v:
        keys.extend([k.strip() for k in v.split(",") if k.strip()])
    try:
        p = os.path.join(os.path.expanduser("~"), ".free-agent", "groq_keys.txt")
        if os.path.exists(p):
            with open(p) as f:
                keys.extend([l.strip() for l in f if l.strip()])
    except Exception:
        pass
    out, seen = [], set()
    for k in keys:
        if k not in seen:
            seen.add(k); out.append(k)
    return out


def provider_groq(prompt, model):
    keys = groq_keys()
    if not keys:
        raise RuntimeError("no Groq keys (set GROQ_API_KEY or GROQ_API_KEYS)")
    last = None
    for key in keys:
        try:
            url = "https://api.groq.com/openai/v1/chat/completions"
            headers = {"Authorization": "Bearer " + key, "Content-Type": "application/json"}
            body = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 512}
            status, raw = http_post(url, headers, body)
            ans = parse_answer(raw)
            if ans:
                return ans
        except Exception as e:
            last = e
            continue
    raise last or RuntimeError("all Groq keys failed")


def gemini_keys():
    keys = []
    for var in ("GEMINI_API_KEYS", "GEMINI_API_KEY", "GOOGLE_API_KEY"):
        v = os.environ.get(var)
        if v:
            keys.extend([k.strip() for k in v.split(",") if k.strip()])
    # also read from a local file if present
    try:
        p = os.path.join(os.path.expanduser("~"), ".free-agent", "gemini_keys.txt")
        if os.path.exists(p):
            with open(p) as f:
                keys.extend([l.strip() for l in f if l.strip()])
    except Exception:
        pass
    # de-duplicate preserving order
    out, seen = [], set()
    for k in keys:
        if k not in seen:
            seen.add(k); out.append(k)
    return out


def provider_gemini(prompt, model):
    keys = gemini_keys()
    if not keys:
        raise RuntimeError("no Gemini keys (set GEMINI_API_KEY or GEMINI_API_KEYS)")
    last = None
    for key in keys:
        try:
            url = "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}".format(model, key)
            headers = {"Content-Type": "application/json"}
            body = {"contents": [{"parts": [{"text": prompt}]}]}
            status, raw = http_post(url, headers, body)
            ans = parse_answer(raw)
            if ans:
                return ans
        except Exception as e:
            last = e
            continue
    raise last or RuntimeError("all Gemini keys failed")


def provider_llm7(prompt, model):
    url = "https://api.llm7.io/v1/chat/completions"
    headers = {"Content-Type": "application/json"}
    body = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 512}
    status, raw = http_post(url, headers, body)
    return parse_answer(raw)


def provider_pollinations(prompt, model):
    url = "https://text.pollinations.ai/openai"
    headers = {"Content-Type": "application/json"}
    body = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 512}
    status, raw = http_post(url, headers, body)
    return parse_answer(raw)


def _openai_compatible(url, prompt, model, headers=None):
    h = {"Content-Type": "application/json"}
    if headers:
        h.update(headers)
    body = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 512}
    status, raw = http_post(url, h, body)
    return parse_answer(raw)


def provider_blockrun(prompt, model):
    return _openai_compatible("https://blockrun.ai/api/v1/chat/completions", prompt, model)


def provider_jarvisclaw(prompt, model):
    return _openai_compatible("https://api.jarvisclaw.ai/v1/chat/completions", prompt, model)


def provider_kilo(prompt, model):
    return _openai_compatible("https://ai-gateway.kilo.ai/api/v1/chat/completions", prompt, model)


def provider_ovh(prompt, model):
    return _openai_compatible("https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions", prompt, model)


def openrouter_keys():
    keys = []
    v = os.environ.get("OPENROUTER_API_KEYS") or os.environ.get("OPENROUTER_API_KEY")
    if v:
        keys.extend([k.strip() for k in v.split(",") if k.strip()])
    try:
        p = os.path.join(os.path.expanduser("~"), ".free-agent", "openrouter_keys.txt")
        if os.path.exists(p):
            with open(p) as f:
                keys.extend([l.strip() for l in f if l.strip()])
    except Exception:
        pass
    out, seen = [], set()
    for k in keys:
        if k not in seen:
            seen.add(k); out.append(k)
    return out


def provider_openrouter(prompt, model):
    keys = openrouter_keys()
    if not keys:
        raise RuntimeError("no OpenRouter keys (set OPENROUTER_API_KEY, free at openrouter.ai)")
    last = None
    for key in keys:
        try:
            url = "https://openrouter.ai/api/v1/chat/completions"
            headers = {"Authorization": "Bearer " + key, "Content-Type": "application/json",
                       "HTTP-Referer": "https://github.com/evgeniyll/free-ai-agent", "X-Title": "free-ai-agent"}
            body = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 512}
            status, raw = http_post(url, headers, body)
            ans = parse_answer(raw)
            if ans:
                return ans
        except Exception as e:
            last = e
            continue
    raise last or RuntimeError("all OpenRouter keys failed")


def zai_keys():
    keys = []
    v = os.environ.get("ZAI_API_KEYS") or os.environ.get("ZAI_API_KEY")
    if v:
        keys.extend([k.strip() for k in v.split(",") if k.strip()])
    try:
        p = os.path.join(os.path.expanduser("~"), ".free-agent", "zai_keys.txt")
        if os.path.exists(p):
            with open(p) as f:
                keys.extend([l.strip() for l in f if l.strip()])
    except Exception:
        pass
    out, seen = [], set()
    for k in keys:
        if k not in seen:
            seen.add(k); out.append(k)
    return out


def freemodel_keys():
    keys = []
    v = os.environ.get("FREEMODEL_API_KEYS") or os.environ.get("FREEMODEL_API_KEY")
    if v:
        keys.extend([k.strip() for k in v.split(",") if k.strip()])
    try:
        p = os.path.join(os.path.expanduser("~"), ".free-agent", "freemodel_keys.txt")
        if os.path.exists(p):
            with open(p) as f:
                keys.extend([l.strip() for l in f if l.strip()])
    except Exception:
        pass
    out, seen = [], set()
    for k in keys:
        if k not in seen:
            seen.add(k); out.append(k)
    return out


def provider_freemodel(prompt, model):
    keys = freemodel_keys()
    if not keys:
        raise RuntimeError("no FreeModel keys (set FREEMODEL_API_KEY, free at freemodel.in)")
    last = None
    for key in keys:
        try:
            url = "https://freemodel.in/v1/chat/completions"
            headers = {"Authorization": "Bearer " + key, "Content-Type": "application/json"}
            body = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 512}
            status, raw = http_post(url, headers, body)
            ans = parse_answer(raw)
            if ans:
                return ans
        except Exception as e:
            last = e
            continue
    raise last or RuntimeError("all FreeModel keys failed")


def provider_zai(prompt, model):
    keys = zai_keys()
    if not keys:
        raise RuntimeError("no Z.AI keys (set ZAI_API_KEY)")
    last = None
    for key in keys:
        try:
            url = "https://api.z.ai/api/paas/v4/chat/completions"
            headers = {"Authorization": "Bearer " + key, "Content-Type": "application/json"}
            body = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 512}
            status, raw = http_post(url, headers, body)
            ans = parse_answer(raw)
            if ans:
                return ans
        except Exception as e:
            last = e
            continue
    raise last or RuntimeError("all Z.AI keys failed")


def nvidia_keys():
    keys = []
    v = os.environ.get("NVIDIA_API_KEYS") or os.environ.get("NVIDIA_API_KEY")
    if v:
        keys.extend([k.strip() for k in v.split(",") if k.strip()])
    try:
        p = os.path.join(os.path.expanduser("~"), ".free-agent", "nvidia_keys.txt")
        if os.path.exists(p):
            with open(p) as f:
                keys.extend([l.strip() for l in f if l.strip()])
    except Exception:
        pass
    out, seen = [], set()
    for k in keys:
        if k not in seen:
            seen.add(k); out.append(k)
    return out


def provider_nvidia(prompt, model):
    keys = nvidia_keys()
    if not keys:
        raise RuntimeError("no NVIDIA keys (set NVIDIA_API_KEY, free at build.nvidia.com)")
    last = None
    for key in keys:
        try:
            url = "https://integrate.api.nvidia.com/v1/chat/completions"
            headers = {"Authorization": "Bearer " + key, "Content-Type": "application/json"}
            body = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 512}
            status, raw = http_post(url, headers, body)
            ans = parse_answer(raw)
            if ans:
                return ans
        except Exception as e:
            last = e
            continue
    raise last or RuntimeError("all NVIDIA keys failed")


def provider_grexlabs(prompt, model):
    # Keyless free endpoint (no key, no signup). Chinese models: glm, kimi, deepseek, ernie, ling.
    url = "https://www.grexlabs.in/api/v1/chat/completions"
    headers = {"Content-Type": "application/json"}
    body = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 512}
    status, raw = http_post(url, headers, body)
    return parse_answer(raw)


PROVIDERS = [
    ("blockrun", provider_blockrun, "nvidia/nemotron-3.5-lightning"),
    ("jarvisclaw", provider_jarvisclaw, "auto/free"),
    ("kilo", provider_kilo, "kilo-auto/free"),
    ("ovh", provider_ovh, "Qwen3.8-27B"),
    ("freemodel", provider_freemodel, "gpt-6.2-astra"),
    ("gemini", provider_gemini, "gemini-3.5-flash"),
    ("github-models", provider_github_models, "openai/gpt-4.1"),
    ("openrouter", provider_openrouter, "deepseek/deepseek-r1:free"),
    ("groq", provider_groq, "openai/gpt-oss-120b"),
    ("nvidia-nim", provider_nvidia, "z-ai/glm-5.3-flash"),
    ("zai-glm", provider_zai, "glm-4.7-flash"),
    ("grexlabs", provider_grexlabs, "zhipu/glm-5.3:free"),
    ("llm7", provider_llm7, "gpt-oss:20b"),
    ("pollinations", provider_pollinations, "openai-fast"),
]

FALLBACKS = {
    "blockrun": ["nvidia/nemotron-3.5-lightning"],
    "jarvisclaw": ["auto/free"],
    "kilo": ["kilo-auto/free"],
    "ovh": ["gpt-oss-120b", "Qwen3.6-27B"],
    "freemodel": ["gpt-6-luna", "grok-4.7", "claude-haiku-5.5", "glm-5.3-flash", "deepseek-v4.1-flash-1017"],
    "gemini": ["gemini-2.5-pro", "gemini-2.5-flash", "gemini-3.6-flash", "gemini-3.7-flash", "gemini-3.8-flash"],
    "github-models": ["openai/o4-mini", "openai/gpt-4o", "meta/Llama-4-Scout-17B-16E-Instruct", "deepseek/DeepSeek-V3-0324"],
    "openrouter": ["meta-llama/llama-3.3-70b-instruct:free", "qwen/qwen-2.5-72b-instruct:free", "google/gemini-2.0-flash-exp:free", "z-ai/glm-4.5-air:free"],
    "groq": ["llama-3.3-70b-versatile", "qwen/qwen3.8-27b"],
    "nvidia-nim": ["minimaxai/minimax-m3.1-flash", "deepseek-ai/deepseek-v4.1-flash", "nvidia/nemotron-3.5-super-vl-120b-a12b"],
    "zai-glm": ["glm-4.5-flash", "glm-4.6v-flash"],
    "grexlabs": ["moonshotai/kimi-k4:free", "deepseek/deepseek-v4:free", "deepseek/deepseek-r2:free", "baidu/ernie-5.5-flash-preview:free", "inclusionai/ling-3.2-flash:free", "auto:free"],
    "llm7": ["gemma4:31b", "mistral-Nemo-Instruct-2407"],
    "pollinations": [],
}


def try_provider(name, fn, primary, prompt):
    models = [primary] + FALLBACKS.get(name, [])
    last_err = None
    for m in models:
        try:
            ans = fn(prompt, m)
            if not ans:
                raise RuntimeError("empty answer")
            return m, ans
        except Exception as e:
            print("[{}] {} FAILED: {}".format(name, m, str(e)[:200]), file=sys.stderr)
            last_err = e
            continue
    raise last_err


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("prompt", nargs="+", help="prompt text")
    ap.add_argument("--provider", default="auto", help="auto or one of: " + ",".join(p[0] for p in PROVIDERS))
    ap.add_argument("--out", help="write answer to file")
    ap.add_argument("--list", action="store_true", help="list providers and exit")
    args = ap.parse_args()

    if args.list:
        for name, _, model in PROVIDERS:
            print("{:18} default model: {}".format(name, model))
        return 0

    prompt = " ".join(args.prompt)

    if args.provider != "auto":
        chosen = [p for p in PROVIDERS if p[0] == args.provider]
        if not chosen:
            print("unknown provider: " + args.provider, file=sys.stderr)
            return 2
        order = chosen
    else:
        order = PROVIDERS

    for name, fn, primary in order:
        print("[{}] trying {} ...".format(name, primary), file=sys.stderr)
        try:
            model, ans = try_provider(name, fn, primary, prompt)
            print("[{}] OK (model={})".format(name, model), file=sys.stderr)
            print(ans)
            if args.out:
                with open(args.out, "w", encoding="utf-8") as f:
                    f.write(ans)
            return 0
        except Exception as e:
            print("[{}] FAILED: {}".format(name, e), file=sys.stderr)
            continue

    print("all providers failed", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
