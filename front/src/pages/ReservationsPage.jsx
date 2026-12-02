import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, useAuth } from "../auth.jsx";
import { formatDate, formatMoney, roomLabel } from "../format.js";

const CANCELLABLE = ["PENDENTE", "CONFIRMADA"];
const GUEST_EDITABLE = ["CONFIRMADA", "CHECKIN"];

export default function ReservationsPage() {
  const { user, isStaff, fail, notify } = useAuth();
  const [params] = useSearchParams();
  const roomId = params.get("quarto");
  const checkIn = params.get("checkIn");
  const checkOut = params.get("checkOut");

  const [reservations, setReservations] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [guestFormFor, setGuestFormFor] = useState(null);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const [reservationList, roomList] = await Promise.all([api.reservations(), api.rooms()]);
        setReservations(Array.isArray(reservationList) ? reservationList : []);
        setRooms(Array.isArray(roomList) ? roomList : []);
      } catch (error) {
        fail(error);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [fail],
  );

  useEffect(() => {
    load();
  }, [load, roomId]);

  const roomById = useMemo(() => new Map(rooms.map((room) => [room.id, room])), [rooms]);
  const selectedRoom = roomId ? roomById.get(roomId) : null;

  // Somente as reservas do quarto escolhido quando a pagina vem do botao "Reservar".
  const visible = roomId ? reservations.filter((reservation) => reservation.roomId === roomId) : reservations;

  const book = async () => {
    if (!roomId || !checkIn || !checkOut) return;
    setBusy(true);
    try {
      await api.createReservation(roomId, checkIn, checkOut);
      notify("success", "Reserva solicitada. A confirmação é assíncrona.");
      await load({ silent: true });
      // o status muda para CONFIRMADA quando o room-service responde
      [1500, 3000, 5000].forEach((delay) => {
        window.setTimeout(() => load({ silent: true }), delay);
      });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const act = async (reservation, action, successMessage) => {
    try {
      await api.reservationAction(reservation.id, action);
      await load({ silent: true });
      notify("success", successMessage);
    } catch (error) {
      fail(error);
    }
  };

  const addGuest = async (event, reservation) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      await api.addGuest(reservation.id, data.get("name"), data.get("document"));
      setGuestFormFor(null);
      await load({ silent: true });
      notify("success", "Hóspede adicionado.");
    } catch (error) {
      fail(error);
    }
  };

  const removeGuest = async (reservation, guest) => {
    try {
      await api.removeGuest(reservation.id, guest.id);
      await load({ silent: true });
      notify("success", "Hóspede removido.");
    } catch (error) {
      fail(error);
    }
  };

  const title = roomId
    ? `Reservas do quarto ${selectedRoom?.number ?? roomLabel(roomId, roomById)}`
    : isStaff
      ? "Todas as reservas"
      : "Minhas reservas";

  return (
    <section className="panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Estadias</p>
          <h1>{title}</h1>
        </div>
        <button className="ghost" type="button" onClick={() => load()} disabled={loading}>
          Atualizar
        </button>
      </div>

      {roomId && (
        <div className="booking-panel">
          {checkIn && checkOut ? (
            <>
              <div>
                <p className="eyebrow">Nova reserva</p>
                <h2>
                  Quarto {selectedRoom?.number ?? roomLabel(roomId, roomById)} · {formatDate(checkIn)} a{" "}
                  {formatDate(checkOut)}
                </h2>
                <p className="muted">
                  Período selecionado em <Link to="/quartos">Quartos</Link>. A confirmação é assíncrona: a reserva
                  nasce PENDENTE e vira CONFIRMADA quando o quarto aceita.
                </p>
              </div>
              <button className="primary" type="button" onClick={book} disabled={busy}>
                {busy ? "Reservando…" : "Confirmar reserva"}
              </button>
            </>
          ) : (
            <div>
              <p className="muted">
                Escolha as datas em <Link to="/quartos">Quartos</Link> para reservar este quarto.
              </p>
            </div>
          )}
        </div>
      )}

      <div className="reservation-list">
        {loading && <p className="loading">Carregando reservas…</p>}
        {!loading && visible.length === 0 && (
          <p className="empty">
            {roomId ? "Nenhuma reserva para este quarto." : "Nenhuma reserva encontrada."}
          </p>
        )}

        {visible.map((reservation) => {
          const owner = isStaff || reservation.userId === user?.id;
          const canCancel = owner && CANCELLABLE.includes(reservation.status);
          const canEditGuests = isStaff && GUEST_EDITABLE.includes(reservation.status);

          return (
            <article className="reservation-card" key={reservation.id}>
              <div className="reservation-header">
                <div>
                  <span className="eyebrow">Reserva #{reservation.id.slice(-8)}</span>
                  <h3>
                    {formatDate(reservation.checkIn)} → {formatDate(reservation.checkOut)}
                  </h3>
                </div>
                <span className={`status ${reservation.status.toLowerCase()}`}>{reservation.status}</span>
              </div>

              <div className="reservation-meta">
                <span>
                  Quarto: <strong>{roomLabel(reservation.roomId, roomById)}</strong>
                </span>
                <span>
                  Total:{" "}
                  <strong>{reservation.totalValue == null ? "calculando…" : formatMoney(reservation.totalValue)}</strong>
                </span>
                <span>
                  Capacidade: <strong>{reservation.roomCapacity ?? "—"}</strong>
                </span>
              </div>

              <div className="guests">
                <strong>Hóspedes ({reservation.guests?.length || 0})</strong>
                {reservation.guests?.length ? (
                  <ul>
                    {reservation.guests.map((guest) => (
                      <li key={guest.id}>
                        <span>
                          {guest.name} · {guest.document}
                        </span>
                        {canEditGuests && (
                          <button
                            className="link-danger"
                            type="button"
                            onClick={() => removeGuest(reservation, guest)}
                          >
                            remover
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">Nenhum hóspede cadastrado.</p>
                )}
              </div>

              <div className="actions">
                {canCancel && (
                  <button
                    className="ghost"
                    type="button"
                    onClick={() => act(reservation, "cancel", "Reserva cancelada.")}
                  >
                    Cancelar
                  </button>
                )}
                {isStaff && reservation.status === "CONFIRMADA" && (
                  <button
                    className="secondary"
                    type="button"
                    onClick={() => act(reservation, "check-in", "Check-in realizado.")}
                  >
                    Check-in
                  </button>
                )}
                {isStaff && reservation.status === "CHECKIN" && (
                  <button
                    className="secondary"
                    type="button"
                    onClick={() => act(reservation, "check-out", "Check-out realizado.")}
                  >
                    Check-out
                  </button>
                )}
                {canEditGuests && (
                  <button
                    className="ghost"
                    type="button"
                    onClick={() => setGuestFormFor(guestFormFor === reservation.id ? null : reservation.id)}
                  >
                    Adicionar hóspede
                  </button>
                )}
              </div>

              {guestFormFor === reservation.id && (
                <form className="guest-form" onSubmit={(event) => addGuest(event, reservation)}>
                  <label>
                    Nome
                    <input name="name" required />
                  </label>
                  <label>
                    Documento
                    <input name="document" required />
                  </label>
                  <button className="primary" type="submit">
                    Salvar hóspede
                  </button>
                </form>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
