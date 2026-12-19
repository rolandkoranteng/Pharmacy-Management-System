import { ipcMain } from "electron";
import { ZodError } from "zod";
import { ServiceError, toSafeInternalError } from "../services/context";

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; error: string };

export function registerIpc<TArgs extends unknown[], TResult>(
  channel: string,
  handler: (...args: TArgs) => Promise<TResult> | TResult
): void {
  ipcMain.removeHandler(channel);
  ipcMain.handle(channel, async (_event, ...args: unknown[]): Promise<IpcResult<TResult>> => {
    try {
      const data = await handler(...(args as TArgs));
      return { ok: true, data };
    } catch (err) {
      if (err instanceof ServiceError) {
        return { ok: false, code: err.code, error: err.message };
      }
      if (err instanceof ZodError) {
        const msg = err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
        return { ok: false, code: "VALIDATION_ERROR", error: msg };
      }
      const safe = toSafeInternalError(err, `ipc:${channel}`);
      return { ok: false, code: safe.code, error: safe.message };
    }
  });
}
