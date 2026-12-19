import { registerIpc } from "./helper";
import { AuthenticationService } from "../services/auth.service";

function withoutToken<T extends { sessionToken: string }>(value: T): Omit<T, "sessionToken"> {
  const copy: Partial<T> = { ...value };
  delete copy.sessionToken;
  return copy as Omit<T, "sessionToken">;
}

export function registerAuthIpc(): void {
  registerIpc("auth:getSetupStatus", () => AuthenticationService.getSetupStatus());
  // The session token stays in the main process; the renderer never needs it.
  registerIpc("auth:setupInitialAdmin", async (input: unknown) =>
    withoutToken(await AuthenticationService.setupInitialAdmin(input, { desktop: true }))
  );
  registerIpc("auth:login", async (input: unknown) =>
    withoutToken(await AuthenticationService.login(input, { desktop: true }))
  );
  registerIpc("auth:logout", () => AuthenticationService.logout());
  registerIpc("auth:getCurrentUser", () => AuthenticationService.getSession());
  registerIpc("auth:requestPasswordReset", (input: unknown) => AuthenticationService.requestPasswordReset(input));
  registerIpc("auth:resetPassword", (input: unknown) => AuthenticationService.resetPasswordWithToken(input));
  registerIpc("auth:regenerateRecoveryKey", () => AuthenticationService.regenerateRecoveryKey());
  registerIpc("auth:listUsers", () => AuthenticationService.listUsers());
  registerIpc("auth:createUser", (input: unknown) => AuthenticationService.createUser(input));
  registerIpc("auth:toggleUserActive", (userId: string) => AuthenticationService.toggleUserActive(userId));
  registerIpc("auth:changePassword", (input: unknown) => AuthenticationService.changePassword(input));
}
