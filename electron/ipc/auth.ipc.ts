import { registerIpc } from "./helper";
import { AuthenticationService } from "../services/auth.service";

export function registerAuthIpc(): void {
  registerIpc("auth:getSetupStatus", () => AuthenticationService.getSetupStatus());
  registerIpc("auth:setupInitialAdmin", (input: unknown) => AuthenticationService.setupInitialAdmin(input));
  registerIpc("auth:login", (input: unknown) => AuthenticationService.login(input));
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
