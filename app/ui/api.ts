import type { Step } from "../api/demo/route";

export type { Step };
export type Result = { steps?: Step[]; offline?: boolean; error?: string };

export async function call(action: string, args: Record<string, unknown> = {}): Promise<Result> {
  try {
    const res = await fetch("/api/demo", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, ...args }),
    });
    return (await res.json()) as Result;
  } catch {
    return { offline: true };
  }
}
