import { useCallback, useEffect, useState } from "react";
import { api, useAuth } from "../auth.jsx";
import { formatMoney } from "../format.js";
import Modal from "../components/Modal.jsx";

const ROOM_TYPES = ["SOLTEIRO", "CASAL", "SUITE"];
const ROOM_STATUS = ["DISPONIVEL", "OCUPADO", "MANUTENCAO"];

export default function AdminPage() {
  const { fail, notify } = useAuth();
  const [rooms, setRooms] = useState([]);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await api.rooms();
      setRooms(Array.isArray(data) ? data : []);
    } catch (error) {
      fail(error);
    }
  }, [fail]);

  useEffect(() => {
    load();
  }, [load]);

  const createRoom = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const room = {
      number: data.get("number"),
      type: data.get("type"),
      dailyRate: Number(data.get("dailyRate")),
      capacity: Number(data.get("capacity")),
      status: data.get("status"),
    };

    setBusy(true);
    try {
      const created = await api.createRoom(room);
      form.reset();
      await load();
      setModal({
        tone: "success",
        title: "Quarto criado",
        message: "O quarto já está disponível na listagem e para reservas.",
        details: [
          { label: "Número", value: created?.number ?? room.number },
          { label: "Tipo", value: created?.type ?? room.type },
          { label: "Diária", value: formatMoney(created?.dailyRate ?? room.dailyRate) },
          { label: "Capacidade", value: created?.capacity ?? room.capacity },
          { label: "Status", value: created?.status ?? room.status },
        ],
      });
    } catch (error) {
      setModal({
        tone: "error",
        title: "Quarto não cadastrado",
        message: error?.message || "Falha ao falar com a API.",
        details: [
          { label: "Número", value: room.number },
          { label: "Tipo", value: room.type },
        ],
      });
      if (error?.status === 401) fail(error);
    } finally {
      setBusy(false);
    }
  };

  const removeRoom = async (room) => {
    try {
      await api.request(`/rooms/${room.id}`, { method: "DELETE", retry: false, fallback: false });
      await load();
      notify("success", `Quarto ${room.number} removido.`);
    } catch (error) {
      fail(error);
    }
  };

  return (
    <>
      <section className="panel">
        <p className="eyebrow">Administração</p>
        <h1>Cadastrar quarto</h1>
        <form className="room-form" onSubmit={createRoom}>
          <label>
            Número
            <input name="number" required placeholder="101" />
          </label>
          <label>
            Tipo
            <select name="type" defaultValue="CASAL">
              {ROOM_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <label>
            Diária (R$)
            <input name="dailyRate" type="number" min="0.01" step="0.01" required />
          </label>
          <label>
            Capacidade
            <input name="capacity" type="number" min="1" step="1" required />
          </label>
          <label>
            Status
            <select name="status" defaultValue="DISPONIVEL">
              {ROOM_STATUS.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
          <button className="primary" type="submit" disabled={busy}>
            {busy ? "Criando…" : "Criar quarto"}
          </button>
        </form>
      </section>

      <Modal
        open={Boolean(modal)}
        tone={modal?.tone}
        title={modal?.title}
        message={modal?.message}
        details={modal?.details}
        onClose={() => setModal(null)}
      />

      <section className="panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Inventário</p>
            <h2>Quartos cadastrados</h2>
          </div>
          <button className="ghost" type="button" onClick={load}>
            Atualizar
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Número</th>
                <th>Tipo</th>
                <th>Diária</th>
                <th>Capacidade</th>
                <th>Status</th>
                <th>Reservas</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rooms.map((room) => (
                <tr key={room.id}>
                  <td>{room.number}</td>
                  <td>{room.type}</td>
                  <td>{formatMoney(room.dailyRate)}</td>
                  <td>{room.capacity}</td>
                  <td>
                    <span className={`status ${String(room.status).toLowerCase()}`}>{room.status}</span>
                  </td>
                  <td>{room.bookings?.length || 0}</td>
                  <td>
                    <button className="link-danger" type="button" onClick={() => removeRoom(room)}>
                      remover
                    </button>
                  </td>
                </tr>
              ))}
              {rooms.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted">
                    Nenhum quarto cadastrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
