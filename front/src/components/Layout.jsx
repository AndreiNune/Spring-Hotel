import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";

export default function Layout() {
  const { user, isAdmin, logout, notice, dismissNotice } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <>
      <header className="topbar">
        <NavLink className="brand" to="/quartos">
          <span>SH</span> Spring Hotel
        </NavLink>

        <nav className="nav">
          <NavLink to="/quartos" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
            Quartos
          </NavLink>
          <NavLink to="/reservas" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
            Reservas
          </NavLink>
          <NavLink to="/canceladas" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
            Canceladas
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
              Administração
            </NavLink>
          )}
        </nav>

        <div className="session">
          <span className="session-name">
            {user?.name}
            <small>{user?.role}</small>
          </span>
          <button className="ghost" type="button" onClick={handleLogout}>
            Sair
          </button>
        </div>
      </header>

      <main>
        {notice && (
          <div className={`notice ${notice.type}`} role="status">
            <span>{notice.message}</span>
            <button className="icon-button" type="button" aria-label="Fechar" onClick={dismissNotice}>
              ×
            </button>
          </div>
        )}
        <Outlet />
      </main>

      <footer>
        Spring Hotel <span className="heart">✿</span> floresça um dia de cada vez
        <br />
        <small>API: <code>{apiLabel}</code></small>
      </footer>
    </>
  );
}

const apiLabel =
  (typeof window !== "undefined" && window.__HOTEL_CONFIG__?.apiBaseUrls) ||
  import.meta.env.VITE_API_BASE_URLS ||
  "/api";
