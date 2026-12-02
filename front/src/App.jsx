import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import { useAuth } from "./auth.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RoomsPage from "./pages/RoomsPage.jsx";
import ReservationsPage from "./pages/ReservationsPage.jsx";
import CancelledPage from "./pages/CancelledPage.jsx";
import AdminPage from "./pages/AdminPage.jsx";

function RequireAuth() {
  const { user, booting } = useAuth();
  const location = useLocation();

  if (booting) return <p className="loading page-loading">Carregando…</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

function RequireAdmin() {
  const { isAdmin, booting } = useAuth();
  if (booting) return <p className="loading page-loading">Carregando…</p>;
  if (!isAdmin) return <Navigate to="/quartos" replace />;
  return <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<Layout />}>
          <Route index element={<Navigate to="/quartos" replace />} />
          <Route path="/quartos" element={<RoomsPage />} />
          <Route path="/reservas" element={<ReservationsPage />} />
          <Route path="/canceladas" element={<CancelledPage />} />
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<AdminPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/quartos" replace />} />
    </Routes>
  );
}
