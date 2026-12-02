import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, useAuth } from "../auth.jsx";
import Modal from "../components/Modal.jsx";
import { formatDate, formatMoney, isoDate, addDays } from "../format.js";

const ROOM_TYPES = ["SOLTEIRO", "CASAL", "SUITE"];

export default function RoomsPage() {
  const { fail, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [checkIn, setCheckIn] = useState(isoDate(addDays(new Date(), 1)));
  const [checkOut, setCheckOut] = useState(isoDate(addDays(new Date(), 5)));
  const [type, setType] = useState("");
  const [rooms, setRooms] = useState([]);
  const [mode, setMode] = useState("all");
  const [busy, setBusy] = useState(false);
  const [historyRoom, setHistoryRoom] = useState(null);
  const [allReservations, setAllReservations] = useState(null);
  const [users, setUsers] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setBusy(true);
    try {
      const data = await api.rooms();
      setRooms(Array.isArray(data) ? data : []);
      setMode("all");
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }, [fail]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const search = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await api.availableRooms(checkIn, checkOut, type);
      setRooms(Array.isArray(data) ? data : []);
      setMode("available");
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const bookedPeriods = (room) =>
    (room.bookings || []).map((booking) => `${formatDate(booking.checkIn)} → ${formatDate(booking.checkOut)}`);

  const overlapsPeriod = (room) =>
    (room.bookings || []).some((booking) => booking.checkIn < checkOut && booking.checkOut > checkIn);

  const reserve = (room) => {
    const query = new URLSearchParams({ quarto: room.id, checkIn, checkOut });
    navigate(`/reservas?${query}`);
  };

  const openHistory = async (room) => {
    setHistoryRoom(room);
    if (allReservations) return;
    setHistoryLoading(true);
    try {
      const [reservationList, userList] = await Promise.all([
        api.reservations(),
        api.request("/auth/users").catch(() => []),
      ]);
      setAllReservations(Array.isArray(reservationList) ? reservationList : []);
      setUsers(Array.isArray(userList) ? userList : []);
    } catch (error) {
      fail(error);
    } finally {
      setHistoryLoading(false);
    }
  };

  const ownerLabel = (reservation) => {
    const owner = users.find((item) => item.id === reservation.userId);
    if (owner) return owner.name || owner.email;
    return `Hóspede #${String(reservation.userId || "").slice(-6)}`;
  };

  /** Historico do quarto: todas as reservas daquele quarto, mais recentes primeiro. */
  const roomHistory = useMemo(() => {
    if (!historyRoom || !allReservations) return [];
    return allReservations
      .filter((reservation) => reservation.roomId === historyRoom.id)
      .sort((a, b) => (a.checkIn < b.checkIn ? 1 : -1));
  }, [historyRoom, allReservations]);

  const occupancy = (room) => {
    if (room.status === "OCUPADO") return { label: "Ocupado agora", tone: "ocupado" };
    if ((room.bookings?.length || 0) > 0) return { label: `Reservado (${room.bookings.length})`, tone: "confirmada" };
    if (room.status === "MANUTENCAO") return { label: "Manutenção", tone: "manutencao" };
    return { label: "Livre", tone: "disponivel" };
  };

  return (
    <section className="panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{isAdmin ? "Inventário" : "Disponibilidade"}</p>
          <h1>Quartos</h1>
        </div>
        <button className="ghost" type="button" onClick={loadAll} disabled={busy}>
          Atualizar lista
        </button>
      </div>

      <form className="filters" onSubmit={search}>
        <label>
          Check-in
          <input
            type="date"
            value={checkIn}
            min={isoDate(new Date())}
            onChange={(event) => setCheckIn(event.target.value)}
            required
          />
        </label>
        <label>
          Check-out
          <input
            type="date"
            value={checkOut}
            min={checkIn}
            onChange={(event) => setCheckOut(event.target.value)}
            required
          />
        </label>
        <label>
          Tipo
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">Todos</option>
            {ROOM_TYPES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <button className="primary" type="submit" disabled={busy}>
          {busy ? "Consultando…" : "Consultar livres"}
        </button>
      </form>

      <p className="muted">
        {isAdmin
          ? "Visão do inventário: todos os quartos cadastrados, a ocupação atual e o histórico de reservas de cada quarto."
          : mode === "available"
            ? `Quartos livres entre ${formatDate(checkIn)} e ${formatDate(checkOut)}.`
            : "Todos os quartos. Escolha as datas e consulte os livres antes de reservar."}
      </p>

      <div className="room-grid">
        {rooms.length === 0 && <p className="empty">Nenhum quarto encontrado.</p>}
        {rooms.map((room) => {
          const state = occupancy(room);
          return (
            <article className="room-card" key={room.id}>
              <div className="room-card-header">
                <div>
                  <span className="room-number">Quarto {room.number}</span>{" "}
                  <span className="badge">{room.type}</span>
                </div>
                <strong className={`status ${String(room.status).toLowerCase()}`}>{room.status}</strong>
              </div>

              <p className="price">
                {formatMoney(room.dailyRate)}
                <small> / diária</small>
              </p>

              <p className="room-occupancy">
                <span className={`status ${state.tone}`}>{state.label}</span>
                <span className="muted">{room.capacity} hóspede(s)</span>
              </p>

              {bookedPeriods(room).length > 0 && (
                <p className="booked">Reservado em: {bookedPeriods(room).join(" · ")}</p>
              )}

              {isAdmin ? (
                <button className="ghost" type="button" onClick={() => openHistory(room)}>
                  Ver histórico
                </button>
              ) : (
                <button
                  className="secondary"
                  type="button"
                  onClick={() => reserve(room)}
                  disabled={room.status === "MANUTENCAO" || overlapsPeriod(room)}
                  title={overlapsPeriod(room) ? "O quarto já tem reserva nesse período" : undefined}
                >
                  {overlapsPeriod(room) ? "Indisponível neste período" : "Reservar neste período"}
                </button>
              )}
            </article>
          );
        })}
      </div>

      <Modal
        open={Boolean(historyRoom)}
        tone="info"
        size="wide"
        title={`Histórico do quarto ${historyRoom?.number ?? ""}`}
        message="Todas as reservas deste quarto, das mais recentes para as mais antigas."
        onClose={() => setHistoryRoom(null)}
      >
        <div className="history-list">
          {historyLoading && <p className="muted">Carregando histórico…</p>}
          {!historyLoading && roomHistory.length === 0 && (
            <p className="muted">Nenhuma reserva registrada para este quarto.</p>
          )}
          {roomHistory.map((reservation) => (
            <div className="history-item" key={reservation.id}>
              <header>
                <strong>
                  {formatDate(reservation.checkIn)} → {formatDate(reservation.checkOut)}
                </strong>
                <span className={`status ${reservation.status.toLowerCase()}`}>{reservation.status}</span>
              </header>
              <small>Reserva #{reservation.id.slice(-8)}</small>
              <small>Reservada por: {ownerLabel(reservation)}</small>
              <small>
                Total: {reservation.totalValue == null ? "—" : formatMoney(reservation.totalValue)} · Hóspedes:{" "}
                {reservation.guests?.length || 0}
              </small>
              {reservation.rejectionReason && <small>Recusa: {reservation.rejectionReason}</small>}
            </div>
          ))}
        </div>
      </Modal>
    </section>
  );
}
