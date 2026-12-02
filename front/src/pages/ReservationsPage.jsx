import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, useAuth } from "../auth.jsx";
import Modal from "../components/Modal.jsx";
import { formatDate, formatMoney, roomLabel } from "../format.js";

const CANCELLABLE = ["PENDENTE", "CONFIRMADA"];
const GUEST_EDITABLE = ["CONFIRMADA", "CHECKIN"];

export default function ReservationsPage() {
  const { user, isStaff, isAdmin, fail, notify } = useAuth();
  const [params] = useSearchParams();
  const roomId = params.get("quarto");
  const checkIn = params.get("checkIn");
  const checkOut = params.get("checkOut");

  const [reservations, setReservations] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [guestFormFor, setGuestFormFor] = useState(null);
  const [modal, setModal] = useState(null);
  // Filtro unico da lista: minhas, todas, canceladas, check-in ou check-out
  const [filter, setFilter] = useState(() => params.get("filtro") || (isStaff ? "all" : "mine"));
  const [users, setUsers] = useState([]);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const [reservationList, roomList] = await Promise.all([api.reservations(), api.rooms()]);
        setReservations(Array.isArray(reservationList) ? reservationList : []);
        setRooms(Array.isArray(roomList) ? roomList : []);

        if (isAdmin) {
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
        if (!silent) setLoading(false);
      }
    },
    [fail, isAdmin],
  );

  useEffect(() => {
    load();
  }, [load, roomId]);

  useEffect(() => {
    const fromUrl = params.get("filtro");
    if (fromUrl) setFilter(fromUrl);
  }, [params]);

  const roomById = useMemo(() => new Map(rooms.map((room) => [room.id, room])), [rooms]);
  const selectedRoom = roomId ? roomById.get(roomId) : null;

  const userById = useMemo(() => new Map(users.map((item) => [item.id, item])), [users]);

  /** Quem fez a reserva e o dono dela, nao o quarto. */
  const ownerLabel = (reservation) => {
    if (reservation.userId === user?.id) return "você";
    const owner = userById.get(reservation.userId);
    if (owner) return owner.name || owner.email;
    return `Hóspede #${String(reservation.userId || "").slice(-6)}`;
  };

  /** Cada filtro combina o dono (quando "minhas") com o status pedido. */
  const byFilter = useMemo(() => {
    const onlyMine = (reservation) => reservation.userId === user?.id;
    switch (filter) {
      case "mine":
        return reservations.filter(onlyMine);
      case "cancelled":
        return reservations.filter((reservation) => reservation.status === "CANCELADA");
      case "checkin":
        return reservations.filter((reservation) => reservation.status === "CHECKIN");
      case "checkout":
        return reservations.filter((reservation) => reservation.status === "CHECKOUT");
      default:
        return reservations;
    }
  }, [reservations, filter, user]);

  // Somente as reservas do quarto escolhido quando a pagina vem do botao "Reservar".
  const visible = roomId ? byFilter.filter((reservation) => reservation.roomId === roomId) : byFilter;

  /** Espera a resposta assincrona do room-service (CONFIRMADA ou RECUSADA). */
  const waitForResult = async (id) => {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      try {
        const current = await api.reservation(id);
        if (current.status === "CONFIRMADA" || current.status === "RECUSADA") return current;
      } catch {
        // segue tentando enquanto o saga nao termina
      }
    }
    return null;
  };

  const book = async () => {
    if (!roomId || !checkIn || !checkOut) return;
    setBusy(true);
    const roomNumber = selectedRoom?.number ?? roomLabel(roomId, roomById);
    try {
      const created = await api.createReservation(roomId, checkIn, checkOut);
      notify("info", "Reserva enviada. Aguardando a confirmação do quarto…");
      const result = await waitForResult(created.id);
      await load({ silent: true });

      if (!result) {
        setModal({
          tone: "info",
          title: "Reserva em processamento",
          message:
            "O quarto ainda não respondeu. Atualize a lista em alguns segundos para ver o resultado.",
          details: [
            { label: "Quarto", value: roomNumber },
            { label: "Período", value: `${formatDate(checkIn)} → ${formatDate(checkOut)}` },
          ],
        });
      } else if (result.status === "CONFIRMADA") {
        setModal({
          tone: "success",
          title: "Reserva concluída",
          message: "O quarto aceitou a reserva e ela já está confirmada.",
          details: [
            { label: "Quarto", value: roomNumber },
            { label: "Período", value: `${formatDate(checkIn)} → ${formatDate(checkOut)}` },
            { label: "Total", value: formatMoney(result.totalValue) },
            { label: "Reserva", value: `#${result.id.slice(-8)}` },
          ],
        });
      } else {
        setModal({
          tone: "error",
          title: "Reserva recusada",
          message: result.rejectionReason || "O quarto recusou a reserva.",
          details: [
            { label: "Quarto", value: roomNumber },
            { label: "Período", value: `${formatDate(checkIn)} → ${formatDate(checkOut)}` },
          ],
        });
      }
    } catch (error) {
      fail(error);
      setModal({
        tone: "error",
        title: "Não foi possível reservar",
        message: error?.message || "Falha ao falar com a API.",
      });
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

  const FILTERS = [
    { id: "mine", label: "Minhas reservas" },
    { id: "all", label: "Todas", staffOnly: true },
    { id: "cancelled", label: "Canceladas" },
    { id: "checkin", label: "Check-in" },
    { id: "checkout", label: "Check-out" },
  ].filter((item) => !item.staffOnly || isStaff);

  const TITLES = {
    mine: "Minhas reservas",
    all: "Todas as reservas",
    cancelled: "Reservas canceladas",
    checkin: "Reservas em check-in",
    checkout: "Reservas em check-out",
  };

  const title = roomId
    ? `Quarto ${selectedRoom?.number ?? roomLabel(roomId, roomById)} · ${TITLES[filter] ?? "Reservas"}`
    : TITLES[filter] ?? "Reservas";

  return (
    <section className="panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Estadias</p>
          <h1>{title}</h1>
        </div>
        <div className="heading-actions">
          <div className="scope-switch filter-chips" role="group" aria-label="Filtrar reservas">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={filter === item.id ? "active" : ""}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button className="ghost" type="button" onClick={() => load()} disabled={loading}>
            Atualizar
          </button>
        </div>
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
            {roomId
              ? "Nenhuma reserva para este quarto com este filtro."
              : filter === "mine"
                ? "Você ainda não fez reservas."
                : "Nenhuma reserva encontrada com este filtro."}
          </p>
        )}

        {visible.map((reservation) => {
          const owner = isStaff || reservation.userId === user?.id;
          const canCancel = owner && CANCELLABLE.includes(reservation.status);
          // o dono da reserva tambem pode cadastrar os acompanhantes da propria estadia
          const canEditGuests = owner && GUEST_EDITABLE.includes(reservation.status);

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
                {filter !== "mine" && (
                  <span>
                    Reservada por: <strong>{ownerLabel(reservation)}</strong>
                  </span>
                )}
                <span>
                  Total:{" "}
                  <strong>{reservation.totalValue == null ? "calculando…" : formatMoney(reservation.totalValue)}</strong>
                </span>
                <span>
                  Capacidade: <strong>{reservation.roomCapacity ?? "—"}</strong>
                </span>
              </div>

              {reservation.status === "RECUSADA" && reservation.rejectionReason && (
                <p className="rejection-reason">
                  <strong>Motivo da recusa:</strong> {reservation.rejectionReason}
                </p>
              )}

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

      <Modal
        open={Boolean(modal)}
        tone={modal?.tone}
        title={modal?.title}
        message={modal?.message}
        details={modal?.details}
        onClose={() => setModal(null)}
      />
    </section>
  );
}
