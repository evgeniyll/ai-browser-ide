// Chrome DevTools Protocol helper. Uses a WebSocket URL from Chrome.
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class CdpClient {
  private ws: WebSocket | null = null;
  private id = 0;
  private pending = new Map<number, (v: any) => void>();

  async connect(wsUrl: string): Promise<void> {
    this.ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      if (!this.ws) return reject(new Error("no socket"));
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(e);
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        this.pending.get(msg.id)!(msg.result);
        this.pending.delete(msg.id);
      }
    };
  }

  async send(method: string, params: Record<string, any> = {}): Promise<any> {
    if (!this.ws) throw new Error("not connected");
    const id = ++this.id;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.ws!.send(JSON.stringify({ id, method, params }));
    });
  }

  async navigate(url: string): Promise<void> {
    await this.send("Page.navigate", { url });
    await sleep(300 + Math.random() * 700);
  }

  async click(selector: string): Promise<void> {
    await sleep(100 + Math.random() * 300);
    await this.send("Runtime.evaluate", {
      expression: `document.querySelector(${JSON.stringify(selector)})?.click()`,
    });
  }

  async type(selector: string, text: string): Promise<void> {
    await sleep(100 + Math.random() * 200);
    for (const ch of text) {
      await this.send("Runtime.evaluate", {
        expression: `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (el) { el.value += ${JSON.stringify(ch)}; el.dispatchEvent(new Event('input', {bubbles:true})); } })()`,
      });
      await sleep(30 + Math.random() * 90);
    }
  }

  async screenshot(): Promise<string> {
    const r = await this.send("Page.captureScreenshot", { format: "png" });
    return r.data as string;
  }
}