// Promise-based access to the engine worker.
import type {
  Draw,
  Action,
  Contract,
  ContractInfo,
  DealSummary,
  EngineState,
  Request,
  SavedGame,
  Seat,
  StepResult,
} from "./protocol";

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };

export class EngineClient {
  private worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  private nextId = 1;
  private pending = new Map<number, Pending>();
  /** Shape of the loaded network, or null when the Medium bots must fall back. */
  model: string | null = null;

  constructor() {
    this.worker.onmessage = (msg: MessageEvent) => {
      const { id, ok, error } = msg.data as { id: number; ok?: unknown; error?: string };
      const p = this.pending.get(id);
      if (!p) return;
      this.pending.delete(id);
      if (error !== undefined) p.reject(new Error(error));
      else p.resolve(ok);
    };
  }

  private post<T>(message: object): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.worker.postMessage({ id, ...message });
    });
  }

  async init(): Promise<void> {
    const base = import.meta.env.BASE_URL;
    const abs = (p: string) => new URL(base + p, location.href).href;
    const { model } = await this.post<{ model: string | null }>({
      kind: "init",
      wasmUrl: abs("engine/lagrande.wasm"),
      modelUrl: abs("models/bot.lgw"),
    });
    this.model = model;
  }

  private call<T>(request: Request): Promise<T> {
    return this.post<T>({ kind: "call", request });
  }

  contracts = () => this.call<ContractInfo[]>({ cmd: "contracts" });
  draw = (seed: number) => this.call<Draw>({ cmd: "draw", seed });
  newMatch = (seed: number, human: Seat, bots: string[], firstMaster: Seat, quick = false, opening?: Contract) =>
    this.call<EngineState>({ cmd: "new", seed, human, bots, first_master: firstMaster, quick, opening });
  restore = (saved: SavedGame) => this.call<EngineState>({ cmd: "restore", saved });
  state = () => this.call<EngineState>({ cmd: "state" });
  act = (action: Action) => this.call<StepResult>({ cmd: "act", action });
  botStep = () => this.call<StepResult>({ cmd: "bot_step" });
  hint = () => this.call<Action>({ cmd: "hint" });
  history = () => this.call<DealSummary[]>({ cmd: "history" });
  save = () => this.call<SavedGame>({ cmd: "save" });
}
