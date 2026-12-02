import "./style.css";
import { ApiError, HotelApi } from "./api.js";

const api = new HotelApi();
const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const isoDate = (date) => date.toISOString().slice(0, 10);
const tomorrow = new Date();
tomorrow.setDate(tomorrow.getDate() + 1);
const fiveDays = new Date();
fiveDays.setDate(fiveDays.getDate() + 5);

const state = {
  user: null,
  health: "checking",
  tab: "rooms",
  authMode: "login",
  rooms: [],
  roomsMode: "all",
  reservations: [],
  notice: null,
  guestForm: null,
  checkIn: isoDate(tomorrow),
  checkOut: isoDate(fiveDays),
  roomType: "",
};

const app = document.querySelector("#app");

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[char]);
}

function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR").format(new Date(`${value}T00:00:00`));
}

function isStaff() {
  return ["ADMIN", "RECEPCIONISTA"].includes(state.user?.role);
}

function notify(type, message) {
  state.notice = { type, message };
  render();
}

function noticeTemplate() {
  if (!state.notice) return "";
  return `<div class="notice ${state.notice.type}" role="status">
    <span>${escapeHtml(state.notice.message)}</span>
    <button class="icon-button" data-action="dismiss-notice" aria-label="Fechar">×</button>
  </div>`;
}

function authTemplate() {
  const login = state.authMode === "login";
  return `<section class="auth-card">
    <div>
      <p class="eyebrow">Bem-vindo</p>
      <h2>${login ? "Acesse sua conta" : "Crie sua conta de hóspede"}</h2>
      <p class="muted">A sessão usa cookie HttpOnly. Se o navegador bloquear cookies de terceiro, o token Bearer assume automaticamente.</p>
    </div>
    <div class="auth-switch">
      <button class="${login ? "active" : ""}" data-auth-mode="login">Entrar</button>
      <button class="${!login ? "active" : ""}" data-auth-mode="register">Cadastrar</button>
    </div>
    ${login ? `
      <form id="login-form" class="form-grid">
        <label>E-mail<input name="email" type="email" autocomplete="username" required placeholder="admin@hotel.com"></label>
        <label>Senha<input name="password" type="password" autocomplete="current-password" required minlength="6"></label>
        <button class="primary" type="submit">Entrar</button>
      </form>` : `
      <form id="register-form" class="form-grid">
        <label>Nome<input name="name" autocomplete="name" required></label>
        <label>E-mail<input name="email" type="email" autocomplete="username" required></label>
        <label>Senha<input name="password" type="password" autocomplete="new-password" required minlength="6"></label>
        <button class="primary" type="submit">Criar conta</button>
      </form>`}
  </section>`;
}

function roomCard(room) {
  return `<article class="room-card">
    <div class="room-card-header">
      <div><span class="room-number">Quarto ${escapeHtml(room.number)}</span>
      <span class="badge">${escapeHtml(room.type)}</span></div>
      <strong class="status ${String(room.status).toLowerCase()}">${escapeHtml(room.status)}</strong>
    </div>
    <p class="price">${money.format(Number(room.dailyRate))}<small> / diária</small></p>
    <p class="muted">Capacidade: ${room.capacity} hóspede(s) · ${room.bookings?.length || 0} reserva(s)</p>
    <button class="secondary" data-action="reserve" data-room-id="${escapeHtml(room.id)}"
      ${room.status === "MANUTENCAO" ? "disabled" : ""}>Reservar neste período</button>
  </article>`;
}

function roomsTemplate() {
  return `<section class="panel">
    <div class="section-heading">
      <div><p class="eyebrow">Disponibilidade</p><h2>Quartos</h2></div>
      <button class="ghost" data-action="all-rooms">Atualizar lista</button>
    </div>
    <form id="availability-form" class="filters">
      <label>Check-in<input type="date" name="checkIn" value="${state.checkIn}" required></label>
      <label>Check-out<input type="date" name="checkOut" value="${state.checkOut}" required></label>
      <label>Tipo<select name="type">
        <option value="">Todos</option>
        ${["SOLTEIRO", "CASAL", "SUITE"].map((type) =>
          `<option value="${type}" ${state.roomType === type ? "selected" : ""}>${type}</option>`).join("")}
      </select></label>
      <button class="primary" type="submit">Consultar livres</button>
    </form>
    <p class="muted">${state.roomsMode === "available"
      ? `Quartos livres entre ${formatDate(state.checkIn)} e ${formatDate(state.checkOut)}.`
      : "Todos os quartos. Escolha as datas e consulte os livres antes de reservar."}</p>
    <div class="room-grid">
      ${state.rooms.length ? state.rooms.map(roomCard).join("") : `<p class="empty">Nenhum quarto encontrado.</p>`}
    </div>
  </section>`;
}

function reservationTemplate(reservation) {
  const canCancel = ["PENDENTE", "CONFIRMADA"].includes(reservation.status);
  const editableGuests = ["CONFIRMADA", "CHECKIN"].includes(reservation.status);
  return `<article class="reservation-card">
    <div class="reservation-header">
      <div><span class="eyebrow">Reserva #${escapeHtml(reservation.id.slice(-8))}</span>
        <h3>${formatDate(reservation.checkIn)} → ${formatDate(reservation.checkOut)}</h3></div>
      <span class="status ${reservation.status.toLowerCase()}">${escapeHtml(reservation.status)}</span>
    </div>
    <div class="reservation-meta">
      <span>Quarto: <strong>${escapeHtml(reservation.roomId)}</strong></span>
      <span>Total: <strong>${reservation.totalValue == null ? "calculando…" : money.format(Number(reservation.totalValue))}</strong></span>
      <span>Capacidade: <strong>${reservation.roomCapacity ?? "—"}</strong></span>
    </div>
    <div class="guests">
      <strong>Hóspedes (${reservation.guests?.length || 0})</strong>
      ${reservation.guests?.length ? `<ul>${reservation.guests.map((guest) =>
        `<li><span>${escapeHtml(guest.name)} · ${escapeHtml(guest.document)}</span>
          ${isStaff() && editableGuests ? `<button class="link-danger" data-action="remove-guest"
            data-reservation-id="${reservation.id}" data-guest-id="${guest.id}">remover</button>` : ""}
        </li>`).join("")}</ul>` : `<p class="muted">Nenhum hóspede cadastrado.</p>`}
    </div>
    <div class="actions">
      ${canCancel ? `<button class="ghost" data-action="cancel" data-id="${reservation.id}">Cancelar</button>` : ""}
      ${isStaff() && reservation.status === "CONFIRMADA"
        ? `<button class="secondary" data-action="check-in" data-id="${reservation.id}">Check-in</button>` : ""}
      ${isStaff() && reservation.status === "CHECKIN"
        ? `<button class="secondary" data-action="check-out" data-id="${reservation.id}">Check-out</button>` : ""}
      ${isStaff() && editableGuests
        ? `<button class="ghost" data-action="guest-form" data-id="${reservation.id}">Adicionar hóspede</button>` : ""}
    </div>
    ${state.guestForm === reservation.id ? `
      <form id="guest-form" class="guest-form" data-id="${reservation.id}">
        <input type="hidden" name="id" value="${reservation.id}">
        <label>Nome<input name="name" required></label>
        <label>Documento<input name="document" required></label>
        <button class="primary" type="submit">Salvar hóspede</button>
      </form>` : ""}
  </article>`;
}

function reservationsTemplate() {
  return `<section class="panel">
    <div class="section-heading">
      <div><p class="eyebrow">Estadias</p><h2>${isStaff() ? "Todas as reservas" : "Minhas reservas"}</h2></div>
      <button class="ghost" data-action="refresh-reservations">Atualizar</button>
    </div>
    <div class="reservation-list">
      ${state.reservations.length
        ? state.reservations.map(reservationTemplate).join("")
        : `<p class="empty">Nenhuma reserva encontrada.</p>`}
    </div>
  </section>`;
}

function adminTemplate() {
  if (state.user.role !== "ADMIN") {
    return `<section class="panel"><h2>Administração</h2>
      <p class="muted">Seu perfil ${escapeHtml(state.user.role)} pode consultar quartos e gerenciar reservas.</p></section>`;
  }
  return `<section class="panel">
    <p class="eyebrow">Administração</p><h2>Cadastrar quarto</h2>
    <form id="room-form" class="room-form">
      <label>Número<input name="number" required placeholder="101"></label>
      <label>Tipo<select name="type">${["SOLTEIRO", "CASAL", "SUITE"].map((type) =>
        `<option value="${type}">${type}</option>`).join("")}</select></label>
      <label>Diária (R$)<input name="dailyRate" type="number" min="0.01" step="0.01" required></label>
      <label>Capacidade<input name="capacity" type="number" min="1" step="1" required></label>
      <label>Status<select name="status">${["DISPONIVEL", "OCUPADO", "MANUTENCAO"].map((status) =>
        `<option value="${status}">${status}</option>`).join("")}</select></label>
      <button class="primary" type="submit">Criar quarto</button>
    </form>
  </section>`;
}

function dashboardTemplate() {
  return `<section class="welcome">
    <div><p class="eyebrow">Painel</p><h2>Olá, ${escapeHtml(state.user.name)}</h2>
      <p class="muted">Perfil ${escapeHtml(state.user.role)} · API ${escapeHtml(api.base)}</p></div>
    <span class="health ${state.health}">API ${state.health === "up" ? "online" : state.health === "checking" ? "verificando" : "indisponível"}</span>
  </section>
  <nav class="tabs">
    <button class="${state.tab === "rooms" ? "active" : ""}" data-tab="rooms">Quartos</button>
    <button class="${state.tab === "reservations" ? "active" : ""}" data-tab="reservations">Reservas</button>
    <button class="${state.tab === "admin" ? "active" : ""}" data-tab="admin">Administração</button>
  </nav>
  ${state.tab === "rooms" ? roomsTemplate() : state.tab === "reservations" ? reservationsTemplate() : adminTemplate()}`;
}

function render() {
  app.innerHTML = `<header class="topbar">
    <a class="brand" href="/"><span>SH</span> Spring Hotel</a>
    ${state.user ? `<div class="session"><span>${escapeHtml(state.user.name)}</span>
      <button class="ghost" data-action="logout">Sair</button></div>` : ""}
  </header>
  <main>${noticeTemplate()}${state.user ? dashboardTemplate() : authTemplate()}</main>
  <footer>Spring Hotel · Gateway <code>${escapeHtml(api.base)}</code> · Cookie HttpOnly + fallback Bearer</footer>`;
}

async function loadRooms() {
  state.rooms = await api.rooms();
  state.roomsMode = "all";
}

async function loadReservations() {
  state.reservations = await api.reservations();
}

async function loadDashboard() {
  const results = await Promise.allSettled([loadRooms(), loadReservations(), api.health()]);
  if (results[2].status === "fulfilled") state.health = results[2].value?.status === "UP" ? "up" : "down";
  else state.health = "down";
  const failed = results.find((result) => result.status === "rejected");
  if (failed) notify("error", failed.reason?.message || "Falha ao carregar os dados.");
  else render();
}

async function handleLogin(form) {
  const data = new FormData(form);
  try {
    const result = await api.login(data.get("email"), data.get("password"));
    api.setToken(result.token);
    state.user = { id: result.userId, name: result.name, role: result.role };
    state.notice = { type: "success", message: "Login realizado com sucesso." };
    await loadDashboard();
  } catch (error) {
    notify("error", error.message);
  }
}

async function handleRegister(form) {
  const data = new FormData(form);
  try {
    await api.register(data.get("name"), data.get("email"), data.get("password"));
    state.authMode = "login";
    notify("success", "Conta criada. Entre com seu e-mail e senha.");
  } catch (error) {
    notify("error", error.message);
  }
}

async function runAction(action, element) {
  try {
    if (action === "logout") {
      try { await api.logout(); } catch { /* limpa a sessao local mesmo offline */ }
      api.setToken(null);
      state.user = null;
      state.notice = null;
      state.tab = "rooms";
      render();
      return;
    }
    if (action === "dismiss-notice") {
      state.notice = null;
      render();
      return;
    }
    if (action === "all-rooms") {
      await loadRooms();
      render();
      return;
    }
    if (action === "refresh-reservations") {
      await loadReservations();
      render();
      return;
    }
    if (action === "reserve") {
      await api.createReservation(element.dataset.roomId, state.checkIn, state.checkOut);
      state.notice = { type: "success", message: "Reserva solicitada. A confirmação é assíncrona." };
      state.tab = "reservations";
      await loadReservations();
      render();
      window.setTimeout(async () => {
        try { await loadReservations(); render(); } catch { /* polling eventual */ }
      }, 1800);
      return;
    }
    if (["cancel", "check-in", "check-out"].includes(action)) {
      await api.reservationAction(element.dataset.id, action);
      await loadReservations();
      notify("success", "Operação realizada com sucesso.");
      return;
    }
    if (action === "guest-form") {
      state.guestForm = state.guestForm === element.dataset.id ? null : element.dataset.id;
      render();
      return;
    }
    if (action === "remove-guest") {
      await api.removeGuest(element.dataset.reservationId, element.dataset.guestId);
      await loadReservations();
      notify("success", "Hóspede removido.");
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      api.setToken(null);
      state.user = null;
    }
    notify("error", error.message);
  }
}

app.addEventListener("click", (event) => {
  const authButton = event.target.closest("[data-auth-mode]");
  if (authButton) {
    state.authMode = authButton.dataset.authMode;
    state.notice = null;
    render();
    return;
  }

  const tab = event.target.closest("[data-tab]");
  if (tab) {
    state.tab = tab.dataset.tab;
    render();
    return;
  }

  const button = event.target.closest("[data-action]");
  if (button) runAction(button.dataset.action, button);
});

app.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;

  if (form.id === "login-form") return handleLogin(form);
  if (form.id === "register-form") return handleRegister(form);

  try {
    if (form.id === "availability-form") {
      const data = new FormData(form);
      state.checkIn = data.get("checkIn");
      state.checkOut = data.get("checkOut");
      state.roomType = data.get("type");
      state.rooms = await api.availableRooms(state.checkIn, state.checkOut, state.roomType);
      state.roomsMode = "available";
      render();
      return;
    }

    if (form.id === "room-form") {
      const data = new FormData(form);
      await api.createRoom({
        number: data.get("number"),
        type: data.get("type"),
        dailyRate: Number(data.get("dailyRate")),
        capacity: Number(data.get("capacity")),
        status: data.get("status"),
      });
      await loadRooms();
      notify("success", "Quarto criado com sucesso.");
      return;
    }

    if (form.id === "guest-form") {
      const data = new FormData(form);
      await api.addGuest(data.get("id"), data.get("name"), data.get("document"));
      state.guestForm = null;
      await loadReservations();
      notify("success", "Hóspede adicionado.");
    }
  } catch (error) {
    notify("error", error.message);
  }
});

async function boot() {
  render();
  try {
    const health = await api.health();
    state.health = health?.status === "UP" ? "up" : "down";
  } catch {
    state.health = "down";
  }

  try {
    state.user = await api.me();
    await loadDashboard();
  } catch {
    api.setToken(null);
    state.user = null;
    render();
  }
}

boot();
