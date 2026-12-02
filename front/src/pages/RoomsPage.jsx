import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, useAuth } from "../auth.jsx";
import { formatDate, formatMoney, isoDate, addDays } from "../format.js";

const ROOM_TYPES = ["SOLTEIRO", "CASAL", "SUITE"];

export default function RoomsPage() {
  const { fail } = useAuth();
  const navigate = useNavigate();
  const [checkIn, setCheckIn] = useState(isoDate(addDays(new Date(), 1)));
  const [checkOut, setCheckOut] = useState(isoDate(addDays(new Date(), 5)));
  const [type, setType] = useState("");
  const [rooms, setRooms] = useState([]);
  const [mode, setMode] = useState("all");
  const [busy, setBusy] = useState(false);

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

  return (
    <section className="panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Disponibilidade</p>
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
        {mode === "available"
          ? `Quartos livres entre ${formatDate(checkIn)} e ${formatDate(checkOut)}.`
          : "Todos os quartos. Escolha as datas e consulte os livres antes de reservar."}
      </p>

      <div className="room-grid">
        {rooms.length === 0 && <p className="empty">Nenhum quarto encontrado.</p>}
        {rooms.map((room) => (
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
            <p className="muted">
              Capacidade: {room.capacity} hóspede(s) · {room.bookings?.length || 0} reserva(s)
            </p>
            {bookedPeriods(room).length > 0 && (
              <p className="booked">
                Reservado em: {bookedPeriods(room).join(" · ")}
              </p>
            )}
            <button
              className="secondary"
              type="button"
              onClick={() => reserve(room)}
              disabled={room.status === "MANUTENCAO" || overlapsPeriod(room)}
              title={overlapsPeriod(room) ? "O quarto já tem reserva nesse período" : undefined}
            >
              {overlapsPeriod(room) ? "Indisponível neste período" : "Reservar neste período"}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
