type RuntimeBindings = Record<string, unknown> & { DB?: D1Database };

let workerBindingsPromise: Promise<RuntimeBindings | null> | null = null;

export async function getD1Binding(): Promise<D1Database> {
  const binding = (await getWorkerBindings())?.DB;
  if (!binding) {
    throw new RuntimeBindingError(
      "D1 binding `DB` is unavailable for the case service.",
    );
  }
  return binding;
}

export async function readRuntimeString(
  name: string,
): Promise<string | undefined> {
  const workerValue = (await getWorkerBindings())?.[name];
  if (typeof workerValue === "string") return workerValue;

  const processValue = process.env[name];
  return typeof processValue === "string" ? processValue : undefined;
}

export async function isDemoMode(): Promise<boolean> {
  return (await readRuntimeString("NEXTSIGNAL_DEMO_MODE")) === "true";
}

async function getWorkerBindings(): Promise<RuntimeBindings | null> {
  if (!workerBindingsPromise) {
    workerBindingsPromise = import("cloudflare:workers")
      .then(({ env }) => env as unknown as RuntimeBindings)
      .catch(() => null);
  }
  return workerBindingsPromise;
}

export class RuntimeBindingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RuntimeBindingError";
  }
}
