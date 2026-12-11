import type { AuthUser } from "./auth.types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
const LEGACY_COOKIE = "sena_session";
const LOGOUT_COOKIE = "sena_logged_out";

/**
 * La sesión vive en una cookie HttpOnly emitida por el backend (JWT).
 * El frontend ya no guarda tokens ni datos de sesión en localStorage.
 */
export async function getSession(): Promise<AuthUser | null> {
  try {
    const response = await fetch(`${API_URL}/auth/me`, {
      credentials: "include",
      cache: "no-store",
    });
    if (!response.ok) {
      return null;
    }
    const data: unknown = await response.json();
    if (typeof data === "object" && data !== null && "usuario" in data) {
      const usuario = (data as { usuario?: unknown }).usuario;
      if (typeof usuario === "object" && usuario !== null) {
        return usuario as AuthUser;
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Compatibilidad: la cookie HttpOnly la establece el servidor al autenticar.
 * Se mantiene como no-op para no romper importaciones existentes.
 */
export function saveSession(_user: AuthUser): void {
  /* no-op: el backend establece la cookie de sesión */
}

export async function clearSession(): Promise<void> {
  const response = await fetch(`${API_URL}/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error("No se pudo cerrar la sesión. Inténtalo nuevamente.");
  }
  document.cookie = `${LEGACY_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
  document.cookie = `${LOGOUT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}