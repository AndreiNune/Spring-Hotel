import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";

export default function LoginPage() {
  const { user, booting, login, register, fail, notice, dismissNotice } = useAuth();
  const [mode, setMode] = useState("login");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/quartos";

  if (booting) return <p className="loading">Carregando…</p>;
  if (user) return <Navigate to={redirectTo} replace />;

  const submit = async (event) => {
    event.preventDefault();
    // Guardar o formulario antes do await: depois da resposta o React ja
    // limpou event.currentTarget, e usar o evento retardado quebra a tela.
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    try {
      if (mode === "login") {
        await login(data.get("email"), data.get("password"));
        navigate(redirectTo, { replace: true });
      } else {
        await register(data.get("name"), data.get("email"), data.get("password"));
        form.reset();
        setMode("login");
      }
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-wrap">
      <header className="topbar">
        <span className="brand">
          <span>SH</span> Spring Hotel
        </span>
      </header>

      <section className="auth-card">
        {notice && (
          <div className={`notice ${notice.type}`} role="status">
            <span>{notice.message}</span>
            <button className="icon-button" type="button" aria-label="Fechar" onClick={dismissNotice}>
              ×
            </button>
          </div>
        )}

        <p className="eyebrow">Primavera no Spring Hotel</p>
        <h1>{mode === "login" ? "Acesse sua conta" : "Crie sua conta de hóspede"}</h1>
        <p className="muted">
          {mode === "login"
            ? "Que tal florescer em outro lugar por alguns dias? Entre e escolha o quarto onde a sua próxima estação começa."
            : "Comece a sua temporada: crie sua conta e reserve um cantinho iluminado para os dias de sol."}
        </p>

        <div className="auth-switch">
          <button type="button" className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>
            Entrar
          </button>
          <button type="button" className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>
            Cadastrar
          </button>
        </div>

        <form className="form-grid" onSubmit={submit}>
          {mode === "register" && (
            <label>
              Nome
              <input name="name" autoComplete="name" required />
            </label>
          )}
          <label>
            E-mail
            <input
              name="email"
              type="email"
              autoComplete="username"
              required
              placeholder="admin@hotel.com"
            />
          </label>
          <label>
            Senha
            <input
              name="password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={6}
              required
            />
          </label>
          <button className="primary" type="submit" disabled={busy}>
            {busy ? "Enviando…" : mode === "login" ? "Entrar" : "Criar conta"}
          </button>
        </form>

        <p className="muted small">Primeira visita? Crie a sua conta de hóspede em poucos segundos.</p>
      </section>
    </main>
  );
}
