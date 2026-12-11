export const loginUrl =
  process.env.NEXT_PUBLIC_LOGIN_URL || "http://localhost:3005/estudiante";

export const adminPanelUrl =
  process.env.NEXT_PUBLIC_ADMIN_URL ||
  process.env.NEXT_PUBLIC_PROGRAMADOR_URL ||
  "http://localhost:3003/administrador/programador";

export const programadorUrl = adminPanelUrl;

export const webUrl =
  process.env.NEXT_PUBLIC_WEB_URL || "http://localhost:3001";
