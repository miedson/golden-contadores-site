import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export type HealthState = "starting" | "running" | "reconnecting" | "degraded" | "stopping" | "stopped";

export class WorkerHealth {
  private state: HealthState = "starting";
  private database: "connecting" | "connected" | "reconnecting" = "connecting";
  private scheduler: "starting" | "running" | "degraded" | "stopping" = "starting";

  constructor(private readonly path = "/tmp/golden-contadores-worker-health.json") {
    this.write();
  }

  setDatabaseConnected(connected: boolean) {
    this.database = connected ? "connected" : "reconnecting";
    this.refreshState();
    this.write();
  }

  setSchedulerState(state: "running" | "degraded" | "stopping") {
    this.scheduler = state;
    this.refreshState();
    this.write();
  }

  heartbeat() {
    this.refreshState();
    this.write();
  }

  private refreshState() {
    if (this.scheduler === "stopping") {
      this.state = "stopping";
    } else if (this.scheduler === "degraded") {
      this.state = "degraded";
    } else if (this.database !== "connected") {
      this.state = "reconnecting";
    } else if (this.scheduler === "running") {
      this.state = "running";
    }
  }

  private write() {
    try {
      mkdirSync(dirname(this.path), { recursive: true });
      const temporaryPath = `${this.path}.tmp`;
      writeFileSync(temporaryPath, JSON.stringify({
        state: this.state,
        database: this.database,
        scheduler: this.scheduler,
        lastLoopAt: new Date().toISOString()
      }));
      renameSync(temporaryPath, this.path);
    } catch {
      // Health reporting is advisory and must not stop task processing.
    }
  }
}
