import type { DesktopUser, IpcResponse } from "@/types/pharma-api";

async function postJson<T>(url: string, body: unknown): Promise<IpcResponse<T>> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await res.json()) as IpcResponse<T>;
  } catch (err) {
    return {
      ok: false,
      code: "NETWORK_ERROR",
      error: err instanceof Error ? err.message : "Failed to reach local auth server.",
    };
  }
}

async function getJson<T>(url: string): Promise<IpcResponse<T>> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    return (await res.json()) as IpcResponse<T>;
  } catch (err) {
    return {
      ok: false,
      code: "NETWORK_ERROR",
      error: err instanceof Error ? err.message : "Failed to reach local auth server.",
    };
  }
}

export const authClient = {
  getSetupStatus(): Promise<IpcResponse<{ needsSetup: boolean; userCount: number }>> {
    if (typeof window !== "undefined" && window.pharmaAPI) {
      return window.pharmaAPI.auth.getSetupStatus();
    }
    return getJson("/api/auth/status");
  },

  setupInitialAdmin(input: {
    fullName: string;
    username: string;
    password: string;
    pharmacyName?: string;
    rememberMe?: boolean;
  }): Promise<IpcResponse<DesktopUser & { recoveryKey: string; sessionToken: string }>> {
    if (typeof window !== "undefined" && window.pharmaAPI) {
      return window.pharmaAPI.auth.setupInitialAdmin(input);
    }
    return postJson("/api/auth/setup", input);
  },

  login(input: {
    username: string;
    password: string;
    rememberMe?: boolean;
  }): Promise<IpcResponse<DesktopUser & { sessionToken: string }>> {
    if (typeof window !== "undefined" && window.pharmaAPI) {
      return window.pharmaAPI.auth.login(input);
    }
    return postJson("/api/auth/login", input);
  },

  logout(): Promise<IpcResponse<{ ok: true }>> {
    if (typeof window !== "undefined" && window.pharmaAPI) {
      return window.pharmaAPI.auth.logout();
    }
    return postJson("/api/auth/logout", {});
  },

  getCurrentUser(): Promise<IpcResponse<DesktopUser | null>> {
    if (typeof window !== "undefined" && window.pharmaAPI) {
      return window.pharmaAPI.auth.getCurrentUser();
    }
    return getJson("/api/auth/me");
  },

  requestPasswordReset(input: {
    username: string;
    recoveryKey: string;
  }): Promise<IpcResponse<{ resetToken: string; username: string }>> {
    if (typeof window !== "undefined" && window.pharmaAPI) {
      return window.pharmaAPI.auth.requestPasswordReset(input);
    }
    return postJson("/api/auth/forgot-password", input);
  },

  resetPassword(input: {
    username: string;
    token: string;
    newPassword: string;
  }): Promise<IpcResponse<{ ok: true }>> {
    if (typeof window !== "undefined" && window.pharmaAPI) {
      return window.pharmaAPI.auth.resetPassword(input);
    }
    return postJson("/api/auth/reset-password", input);
  },

  changePassword(input: { currentPassword: string; newPassword: string }): Promise<IpcResponse<{ ok: true }>> {
    if (typeof window !== "undefined" && window.pharmaAPI) {
      return window.pharmaAPI.auth.changePassword(input);
    }
    return postJson("/api/auth/security", { action: "changePassword", ...input });
  },

  regenerateRecoveryKey(): Promise<IpcResponse<{ recoveryKey: string }>> {
    if (typeof window !== "undefined" && window.pharmaAPI) {
      return window.pharmaAPI.auth.regenerateRecoveryKey();
    }
    return postJson("/api/auth/security", { action: "regenerateRecoveryKey" });
  },

  listUsers(): Promise<IpcResponse<DesktopUser[]>> {
    if (typeof window !== "undefined" && window.pharmaAPI) {
      return window.pharmaAPI.auth.listUsers();
    }
    return getJson("/api/auth/users");
  },

  createUser(input: {
    fullName: string;
    username: string;
    password: string;
    role: DesktopUser["role"];
  }): Promise<IpcResponse<DesktopUser & { recoveryKey: string }>> {
    if (typeof window !== "undefined" && window.pharmaAPI) {
      return window.pharmaAPI.auth.createUser(input);
    }
    return postJson("/api/auth/users", input);
  },

  async toggleUserActive(userId: string): Promise<IpcResponse<DesktopUser>> {
    if (typeof window !== "undefined" && window.pharmaAPI) {
      return window.pharmaAPI.auth.toggleUserActive(userId);
    }
    try {
      const res = await fetch("/api/auth/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      return (await res.json()) as IpcResponse<DesktopUser>;
    } catch (err) {
      return {
        ok: false,
        code: "NETWORK_ERROR",
        error: err instanceof Error ? err.message : "Failed to reach local auth server.",
      };
    }
  },
};
