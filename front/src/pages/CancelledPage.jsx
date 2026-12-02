import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, useAuth } from "../auth.jsx";
import { formatDate, formatMoney, roomLabel } from "../format.js";

/** Historico separado: apenas reservas CANCELADAS. */
export default function CancelledPage() {
  const { user, isStaff, fail } = useAuth();
  const [reservations, setReservations] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scope, setScope] = useState("mine");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [reservationList, roomList] = await Promise.all([api.reservations(), api.rooms()]);
      setReservations(Array.isArray(reservationList) ? reservationList : []);
      setRooms(Array.isArray(roomList) ? roomList : []);
      if (isStaff) {
        try {
          const userList = await api.request("/auth/users");
          setUsers(Array.isArray(userList) ? userList : []);
        } catch {
          setUsers([]);
        }
      }
    } catch (error) {
      fail(error);
    } finally {
      setLoading(false);
    }
  }, [fail, isStaff]);

  useEffect(() => {
    load();
  }, [load]);

  const roomById = useMemo(() => new Map(rooms.map((room) => [room.id, room])), [rooms]);
  const userById = useMemo(() => new Map(users.map((item) => [item.id, item])), [users]);

  const cancelled = reservations.filter((reservation) => reservation.status === "CANCELADA");
  const visible = scope === "mine"
    ? cancelled.filter((reservation) => reservation.userId === user?.id)
    : cancelled;

  const ownerLabel = (reservation) => {
    if (reservation.userId === user?.id) return "você";
    const owner = userById.get(reservation.userId);
    if (owner) return owner.name || owner.email;
    return `Hóspede #${String(reservation.userId || "").slice(-6)}`;
  };

  return (
    <section className="panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Histórico</p>
          <h1>Reservas canceladas</h1>
        </div>
        <div className="heading-actions">
          {isStaff && (
            <div className="scope-switch" role="group" aria-label="Escopo das reservas canceladas">
              <button type="button" className={scope === "mine" ? "active" : ""} onClick={() => setScope("mine")}>
                Minhas
              </button>
              <button type="button" className={scope === "all" ? "active" : ""} onClick={() => setScope("all")}>
                Todas
              </button>
            </div>
          )}
          <button className="ghost" type="button" onClick={load} disabled={loading}>
            Atualizar
          </button>
        </div>
      </div>

      <p className="muted">
        Reservas que foram canceladas ficam separadas das ativas, para não misturar com as estadias em andamento.
      </p>

      <div className="reservation-list">
        {loading && <p className="loading">Carregando histórico…</p>}

        {!loading && visible.length === 0 && (
          <p className="empty">
            Nenhuma reserva cancelada. As reservas ativas ficam em <Link to="/reservas">Reservas</Link>.
          </p>
        )}

        {visible.map((reservation) => (
          <article className="reservation-card cancelled" key={reservation.id}>
            <div className="reservation-header">
              <div>
                <span className="eyebrow">Reserva #{reservation.id.slice(-8)}</span>
                <h3>
                  {formatDate(reservation.checkIn)} → {formatDate(reservation.checkOut)}
                </h3>
              </div>
              <span className="status cancelada">{reservation.status}</span>
            </div>

            <div className="reservation-meta">
              <span>
                Quarto: <strong>{roomLabel(reservation.roomId, roomById)}</strong>
              </span>
              <span>
                Total: <strong>{reservation.totalValue == null ? "—" : formatMoney(reservation.totalValue)}</strong>
              </span>
              <span>
                Reservada por: <strong>{ownerLabel(reservation)}</strong>
              </span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
