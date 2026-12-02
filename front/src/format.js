export const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const formatMoney = (value) =>
  value == null || value === "" ? "—" : money.format(Number(value));

export const isoDate = (date) => date.toISOString().slice(0, 10);

export const addDays = (date, days) => {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
};

export const formatDate = (value) => {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR").format(new Date(`${value}T00:00:00`));
};

/** Numero do quarto a partir do id, com fallback legivel quando o quarto nao existe mais. */
export const roomLabel = (roomId, roomById) => {
  const room = roomById?.get(roomId);
  if (room) return room.number;
  if (!roomId) return "—";
  return `#${String(roomId).slice(-6)}`;
};
