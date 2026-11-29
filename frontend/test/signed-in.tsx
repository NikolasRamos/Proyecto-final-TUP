import type { ReactNode } from "react";

import { AuthContext } from "../src/auth/auth-session";

export const testToken = "token-de-prueba";

export function SignedInTestProvider({
  children,
  role = "organizador",
}: {
  children: ReactNode;
  role?: "administrador" | "participante" | "organizador";
}) {
  return (
    <AuthContext.Provider
      value={{
        session: {
          status: "signedIn",
          token: testToken,
          user: {
            idUsuario: 1,
            nombre: "Usuario de prueba",
            email: "usuario@example.test",
            idRol: role === "administrador" ? 1 : role === "organizador" ? 2 : 3,
            role,
          },
        },
        async signIn() {},
        signOut() {},
        retry() {},
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
