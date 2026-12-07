import { Client } from "pg";
import { workerLog } from "./logger";

const channel = "golden_website_jobs";
const reconnectBaseDelayMs = 1_000;
const reconnectMaxDelayMs = 30_000;

function reconnectDelay(attempt: number) {
  const ceiling = Math.min(reconnectMaxDelayMs, reconnectBaseDelayMs * 2 ** Math.min(attempt - 1, 10));
  return Math.floor(ceiling * (0.5 + Math.random() * 0.5));
}

export class JobNotificationListener {
  private running = false;
  private loopPromise: Promise<void> | null = null;
  private currentClient: Client | null = null;
  private disconnectCurrent: (() => void) | null = null;
  private retryWaitResolve: (() => void) | null = null;
  private retryTimer: NodeJS.Timeout | null = null;
  private resolveFirstAttempt: (() => void) | null = null;
  private readonly firstAttempt = new Promise<void>((resolve) => {
    this.resolveFirstAttempt = resolve;
  });

  constructor(
    private readonly connectionString: string,
    private readonly onWake: () => void,
    private readonly onConnectionChange: (connected: boolean) => void,
    private readonly workerId: string
  ) {}

  async start() {
    if (this.running) return;
    this.running = true;
    this.loopPromise = this.run();
    await this.firstAttempt;
  }

  async close() {
    this.running = false;
    this.disconnectCurrent?.();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const resolveRetryWait = this.retryWaitResolve;
    this.retryWaitResolve = null;
    resolveRetryWait?.();

    if (this.currentClient) {
      await this.currentClient.end().catch(() => undefined);
    }

    await this.loopPromise;
  }

  private async run() {
    let attempt = 0;

    while (this.running) {
      let client: Client | null = null;
      let connected = false;
      let disconnect: () => void = () => {};

      try {
        client = new Client({
          connectionString: this.connectionString,
          connectionTimeoutMillis: 5_000,
          query_timeout: 15_000,
          statement_timeout: 15_000,
          keepAlive: true,
          keepAliveInitialDelayMillis: 10_000
        });

        const disconnected = new Promise<void>((resolve) => {
          disconnect = resolve;
        });
        this.currentClient = client;
        this.disconnectCurrent = disconnect;
        let connectionErrorLogged = false;

        client.on("notification", (notification) => {
          if (!this.running || notification.channel !== channel) return;
          this.onWake();
        });
        client.on("error", () => {
          if (!connectionErrorLogged) {
            connectionErrorLogged = true;
            workerLog("warn", "listener_connection_lost", {
              workerId: this.workerId,
              code: "LISTENER_CONNECTION_ERROR"
            });
          }
          disconnect();
        });
        client.on("end", () => disconnect());

        await client.connect();
        if (!this.running) {
          disconnect();
          break;
        }

        await client.query("LISTEN golden_website_jobs");
        connected = true;
        attempt = 0;
        this.onConnectionChange(true);
        workerLog("info", "listener_connected", { workerId: this.workerId, channel });
        this.onWake();
        this.resolveFirstAttempt?.();
        this.resolveFirstAttempt = null;

        await disconnected;
      } catch {
        if (this.running) {
          workerLog("warn", "listener_reconnect_scheduled", {
            workerId: this.workerId,
            code: "LISTENER_UNAVAILABLE",
            attempt: attempt + 1
          });
        }
      } finally {
        if (this.currentClient === client) this.currentClient = null;
        if (this.disconnectCurrent === disconnect) this.disconnectCurrent = null;
        if (client) await client.end().catch(() => undefined);
        if (connected || this.running) this.onConnectionChange(false);
        this.resolveFirstAttempt?.();
        this.resolveFirstAttempt = null;
      }

      if (!this.running) break;
      attempt += 1;
      await new Promise<void>((resolve) => {
        this.retryWaitResolve = resolve;
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          this.retryWaitResolve = null;
          resolve();
        }, reconnectDelay(attempt));
      });
    }
  }
}
