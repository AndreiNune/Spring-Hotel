const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const TOKEN_KEY = "hotel_token";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function storageGet() {
  try {
    return window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function storageSet(value) {
  try {
    if (value) window.sessionStorage.setItem(TOKEN_KEY, value);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Navegadores em modo privado podem bloquear storage; o cookie segue valendo.
  }
}

function apiBases() {
  const runtime = window.__HOTEL_CONFIG__?.apiBaseUrls;
  const configured = runtime || import.meta.env.VITE_API_BASE_URLS || "/api";
  const bases = String(configured)
    .split(",")
    .map((value) => value.trim().replace(/\/$/, ""))
    .filter(Boolean);
  return [...new Set(bases.length ? bases : ["/api"])];
}

function joinUrl(base, path) {
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

async function parseResponse(response) {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

// O corpo de um erro de infraestrutura costuma vir em HTML (Vercel, Render, proxy).
// Nesse caso traduzimos o status em algo acionavel em vez de mostrar "Erro HTTP 404".
const HINTS_POR_STATUS = {
  404: "A API não foi encontrada neste endereço. Confira o destino do /api no deploy.",
  502: "O backend não respondeu. Se estiver no plano gratuito, aguarde um minuto e tente de novo.",
  503: "Serviço indisponível no momento. Tente novamente em instantes.",
  504: "O backend demorou demais para responder. Tente novamente.",
};

function mensagemDeErro(status, data) {
  if (data && typeof data === "object" && (data.error || data.message)) {
    return data.error || data.message;
  }
  if (typeof data === "string" && data.trim() && data.trim().length < 200 && !data.includes("<")) {
    return data.trim();
  }
  return HINTS_POR_STATUS[status] || `Erro HTTP ${status}`;
}

export class ApiError extends Error {
  constructor(message, { status = 0, url = "", details = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.url = url;
    this.details = details;
  }
}

/**
 * Cliente HTTP com:
 * - cookie HttpOnly (credentials=include) como autenticacao principal;
 * - Bearer em sessionStorage como fallback para bloqueio de cookie de terceiro;
 * - retry com backoff para GET/HEAD/OPTIONS;
 * - fallback entre URLs de API configuradas em VITE_API_BASE_URLS.
 *
 * POST de reserva nao e repetido automaticamente para evitar reserva duplicada.
 */
export class HotelApi {
  constructor() {
    this.bases = apiBases();
    this.base = this.bases[0];
    this.token = storageGet();
  }

  setToken(token) {
    this.token = token || null;
    storageSet(this.token);
  }

  async request(path, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const safe = SAFE_METHODS.has(method);
    const retry = options.retry ?? safe;
    const allowFallback = options.fallback ?? safe;
    const orderedBases = [
      this.base,
      ...(allowFallback ? this.bases.filter((base) => base !== this.base) : []),
    ];

    let lastError;
    for (let baseIndex = 0; baseIndex < orderedBases.length; baseIndex++) {
      const base = orderedBases[baseIndex];
      const attempts = retry ? 3 : 1;

      for (let attempt = 0; attempt < attempts; attempt++) {
        const url = joinUrl(base, path);
        try {
          const headers = {
            Accept: "application/json",
            ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
            ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
            ...options.headers,
          };

          const response = await fetch(url, {
            method,
            headers,
            body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
            credentials: "include",
            signal: options.signal,
          });
          const data = await parseResponse(response);

          if (!response.ok) {
            const error = new ApiError(
              mensagemDeErro(response.status, data),
              { status: response.status, url, details: data },
            );

            if (retry && RETRYABLE_STATUS.has(response.status) && attempt + 1 < attempts) {
              await sleep(250 * 2 ** attempt);
              continue;
            }
            if (allowFallback && RETRYABLE_STATUS.has(response.status) && baseIndex + 1 < orderedBases.length) {
              lastError = error;
              break;
            }
            throw error;
          }

          this.base = base;
          return data;
        } catch (error) {
          if (error instanceof ApiError) throw error;

          const networkError = new ApiError(
            "Nao foi possivel conectar a API. Verifique sua conexao ou tente outra URL.",
            { url, details: error },
          );
          lastError = networkError;

          if (retry && attempt + 1 < attempts) {
            await sleep(250 * 2 ** attempt);
            continue;
          }
          if (allowFallback && baseIndex + 1 < orderedBases.length) break;
          throw networkError;
        }
      }
    }

    throw lastError || new ApiError("Falha ao chamar a API.");
  }

  login(email, password) {
    return this.request("/auth/login", {
      method: "POST",
      body: { email, password },
      retry: false,
      fallback: true,
    });
  }

  register(name, email, password) {
    return this.request("/auth/register", {
      method: "POST",
      body: { name, email, password },
      retry: false,
      fallback: true,
    });
  }

  logout() {
    return this.request("/auth/logout", {
      method: "POST",
      retry: false,
      fallback: true,
    });
  }

  me() {
    return this.request("/auth/me");
  }

  health() {
    return this.request("/actuator/health", { retry: true, fallback: true });
  }

  rooms() {
    return this.request("/rooms");
  }

  availableRooms(checkIn, checkOut, type) {
    const query = new URLSearchParams({ checkIn, checkOut });
    if (type) query.set("type", type);
    return this.request(`/rooms/available?${query}`);
  }

  createRoom(room) {
    return this.request("/rooms", {
      method: "POST",
      body: room,
      retry: false,
      fallback: false,
    });
  }

  reservations() {
    return this.request("/reservations");
  }

  reservation(id) {
    return this.request(`/reservations/${id}`);
  }

  createReservation(roomId, checkIn, checkOut) {
    return this.request("/reservations", {
      method: "POST",
      body: { roomId, checkIn, checkOut },
      retry: false,
      fallback: false,
    });
  }

  reservationAction(id, action) {
    return this.request(`/reservations/${id}/${action}`, {
      method: "POST",
      retry: false,
      fallback: false,
    });
  }

  addGuest(id, name, document) {
    return this.request(`/reservations/${id}/guests`, {
      method: "POST",
      body: { name, document },
      retry: false,
      fallback: false,
    });
  }

  removeGuest(id, guestId) {
    return this.request(`/reservations/${id}/guests/${guestId}`, {
      method: "DELETE",
      retry: false,
      fallback: false,
    });
  }
}
