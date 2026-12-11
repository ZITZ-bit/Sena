"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { getSession, LoginPage, saveSession } from "@sena/auth";
import { login } from "@/lib/auth";
import { adminPanelUrl } from "@/lib/urls";

function isManagementRole(roles: unknown): boolean {
  return (
    Array.isArray(roles) &&
    roles.some(
      (role) =>
        typeof role === "string" &&
        ["programador", "administrador", "profesor"].includes(
          role.toLowerCase(),
        ),
    )
  );
}

export default function Page() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    getSession().then((usuario) => {
      if (!active) {
        return;
      }
      if (!usuario || !isManagementRole(usuario.roles)) {
        return;
      }
      window.location.assign(adminPanelUrl);
    });
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <LoginPage
      onLogin={async (credentials) =>
        login(credentials.cedula, credentials.password)
      }

      onSuccess={(data) => {
        if (data.usuario) {
          saveSession(data.usuario);
        }
        const roles = data.usuario?.roles;
        const isProgramador =
          Array.isArray(roles) &&
          roles.some(
            (role) =>
              typeof role === "string" && role.toLowerCase() === "programador",
          );
        const isManagementUser = isManagementRole(roles);

        setTimeout(
          () => {
            if (isManagementUser) {
              window.location.assign(adminPanelUrl);
              return;
            }
            router.push("/ui/DashboardEstudiantes");
          },
          isProgramador ? 1800 : 800,
        );
      }}
    />
  );
}
