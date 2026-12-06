// SPDX-License-Identifier: Apache-2.0
import Keycloak from "keycloak-js";

const REFRESH_EVERY = 30_000;
const RETRY_AFTER = 5_000;
const HOME = `${location.origin}/apps/kpi/`;
const SILENT_CHECK = `${HOME}silent-check-sso.html`;

export const ACCOUNT_PAGE = `${location.origin}/auth/realms/saigonos/account/`;

export const keycloak = new Keycloak({ url: `${location.origin}/auth`, realm: "saigonos", clientId: "kpi" });

const listeners = new Set<() => void>();
let expired = false;

export function onExpired(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function expire(): void {
  if (!expired) {
    expired = true;
    listeners.forEach((listener) => listener());
  }
}

async function refresh(retry: boolean): Promise<void> {
  try {
    await keycloak.updateToken(-1);
  } catch {
    if (retry && keycloak.authenticated) {
      setTimeout(() => void refresh(false), RETRY_AFTER);
    } else {
      expire();
    }
  }
}

export async function start(anonymous: boolean): Promise<boolean> {
  const signedIn = await keycloak.init({
    onLoad: "check-sso",
    silentCheckSsoRedirectUri: SILENT_CHECK,
    pkceMethod: "S256",
    checkLoginIframe: false,
  });
  if (!signedIn) {
    if (anonymous) {
      return false;
    }
    await keycloak.login({ redirectUri: location.href });
    await new Promise(() => undefined);
  }
  setInterval(() => void refresh(true), REFRESH_EVERY);
  return true;
}

export async function token(): Promise<string> {
  try {
    await keycloak.updateToken(30);
  } catch {
    expire();
  }
  return keycloak.token ?? "";
}

export const APP_ROLES = ["kpi.cong-chuc", "kpi.truong-phong", "kpi.to-chuc-can-bo", "kpi.lanh-dao", "kpi.cap-tren"];

export function roles(): string[] {
  return keycloak.tokenParsed?.realm_access?.roles ?? [];
}

export function hasAppRole(): boolean {
  return roles().some((role) => APP_ROLES.includes(role));
}

export function username(): string {
  return (keycloak.tokenParsed?.preferred_username as string | undefined) ?? "";
}

export function login(): void {
  void keycloak.login({ redirectUri: HOME });
}

export function logout(): void {
  void keycloak.logout({ redirectUri: HOME });
}
