// One foreground connection per app. Frames invalidate REST data, never carry chat content.
export type LiveEvent = 'ready' | 'message' | 'read' | 'offline';
type Ticket = { account: string; ticket: string };
type Listener = (event: LiveEvent) => void;
export const RECONCILE_MS = 300_000;

export class CompanionLive {
  private listeners = new Set<Listener>();
  private connected = false;

  get online() { return this.connected; }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private emit(event: LiveEvent) {
    this.connected = event !== 'offline';
    for (const listener of this.listeners) listener(event);
  }

  connect(base: string, account: string, ticket: (signal: AbortSignal) => Promise<Ticket>) {
    let disposed = false;
    let failures = 0;
    let socket: WebSocket | undefined;
    let request: AbortController | undefined;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let burst: ReturnType<typeof setTimeout> | undefined;
    let next: 'read' | 'message' | undefined;

    const reset = () => {
      clearTimeout(watchdog);
      clearTimeout(burst);
      burst = undefined;
      clearTimeout(retry);
      next = undefined;
      request?.abort();
      const previous = socket;
      socket = undefined;
      previous?.close();
      if (this.online) this.emit('offline');
    };
    const reconnect = () => {
      reset();
      if (disposed) return;
      const delay = Math.min(60_000, 1000 * 2 ** Math.min(failures++, 6));
      retry = setTimeout(start, delay + Math.random() * delay / 3);
    };
    const start = async () => {
      const controller = new AbortController();
      request = controller;
      watchdog = setTimeout(reconnect, 15000);
      try {
        const auth = await ticket(controller.signal);
        if (disposed || controller.signal.aborted) return;
        if (auth.account !== account || !auth.ticket) return reconnect();
        const url = base.replace(/^http/, 'ws').replace(/\/$/, '') + '/companion/live';
        const current = new WebSocket(url);
        socket = current;
        current.onopen = () => {
          if (socket === current) current.send(auth.ticket);
        };
        current.onclose = current.onerror = () => { if (socket === current) reconnect(); };
        current.onmessage = ({ data }) => {
          if (socket !== current) return;
          clearTimeout(watchdog);
          watchdog = setTimeout(reconnect, 75000);
          if (data === 'ready') {
            failures = 0;
            this.emit('ready');
          } else if (this.online && (data === 'message' || data === 'read')) {
            if (!next || data === 'message') next = data;
            burst ??= setTimeout(() => {
              burst = undefined;
              if (next) this.emit(next);
              next = undefined;
            }, 150);
          }
        };
      } catch {
        if (!controller.signal.aborted) reconnect();
      }
    };
    void start();
    return () => { disposed = true; reset(); };
  }
}

export const companionLive = new CompanionLive();
