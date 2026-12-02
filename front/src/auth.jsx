import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { HotelApi, ApiError } from "./api.js";

export const api = new HotelApi();

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [notice, setNotice] = useState(null);

  const notify = useCallback((type, message) => {
    setNotice({ type, message, at: Date.now() });
  }, []);

  const dismissNotice = useCallback(() => setNotice(null), []);

  /** Trata erro de chamada: 401 derruba a sessao local, o resto vira aviso. */
  const fail = useCallback(
    (error) => {
      const message = error?.message || "Falha ao falar com a API.";
      if (error instanceof ApiError && error.status === 401) {
        api.setToken(null);
        setUser(null);
        notify("error", "Sessão expirada. Entre novamente.");
        return;
      }
      notify("error", message);
    },
    [notify],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await api.me();
        if (active) setUser(me);
      } catch {
        api.setToken(null);
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (email, password) => {
      const result = await api.login(email, password);
      api.setToken(result.token);
      setUser({ id: result.userId, name: result.name, email: result.email, role: result.role });
      notify("success", "Login realizado com sucesso.");
    },
    [notify],
  );

  const register = useCallback(
    async (name, email, password) => {
      await api.register(name, email, password);
      notify("success", "Conta criada! Agora entre com o seu e-mail e senha.");
    },
    [notify],
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // mesmo offline, a sessao local precisa ser encerrada
    }
    api.setToken(null);
    setUser(null);
    setNotice(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      booting,
      notice,
      notify,
      fail,
      dismissNotice,
      login,
      register,
      logout,
      isStaff: user ? ["ADMIN", "RECEPCIONISTA"].includes(user.role) : false,
      isAdmin: user?.role === "ADMIN",
    }),
    [user, booting, notice, notify, fail, dismissNotice, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth precisa estar dentro de AuthProvider");
  return context;
}
