"use client"

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { getSession, LoginPage, saveSession } from "@sena/auth";
import { login } from "@/lib/auth";
import { programadorUrl } from "@/lib/urls";

export default function Page() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    getSession().then((usuario) => {
      if (!active) {
        return;
      }
      const roles = usuario?.roles;
      if (!Array.isArray(roles)) {
        return;
      }

      const isProgramador = roles.some(
        (role) => typeof role === "string" && role.toLowerCase() === "programador",
      );
      if (isProgramador) {
        window.location.assign(programadorUrl);
        return;
      }
      router.replace("/ui/DashboardEstudiantes");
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
              typeof role === "string" &&
              role.toLowerCase() === "programador",
          );

        setTimeout(() => {
          if (isProgramador) {
            window.location.assign(programadorUrl);
            return;
          }
          router.push("/ui/DashboardEstudiantes");
        }, isProgramador ? 1800 : 800);
      }}
    />
  );
}
