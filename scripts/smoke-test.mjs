#!/usr/bin/env node
// Teste de fumaca dos endpoints pelo gateway, sem bash/curl/jq.
// Uso: node scripts/smoke-test.mjs [http://localhost:8080]
// Requer Node.js 18+ (fetch nativo).

const BASE_URL = (process.argv[2] || 'http://localhost:8080').replace(/\/+$/, '');

// Origem usada no teste de CORS: troque com SMOKE_ORIGIN=https://seu-front.vercel.app
const SMOKE_ORIGIN = (process.env.SMOKE_ORIGIN || 'http://localhost:5173').replace(/\/+$/, '');

const ADMIN_EMAIL = 'admin@hotel.com';
const ADMIN_PASSWORD = 'admin123';

let failures = 0;
let cookieHeader = '';

function log(message) {
  console.log(`\n==> ${message}`);
}

function fail(message) {
  throw new Error(message);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readSetCookies(response) {
  if (typeof response.headers.getSetCookie === 'function') {
    return response.headers.getSetCookie();
  }
  const raw = response.headers.get('set-cookie');
  return raw ? [raw] : [];
}

function cookiePairs(setCookies) {
  return setCookies
    .map((entry) => entry.split(';')[0].trim())
    .filter((entry) => entry && !entry.endsWith('='));
}

async function request(method, path, options = {}) {
  const { token, cookie, body, headers = {}, raw } = options;

  const finalHeaders = { ...headers };
  if (body !== undefined) finalHeaders['Content-Type'] = 'application/json';
  if (token) finalHeaders.Authorization = `Bearer ${token}`;
  if (cookie) finalHeaders.Cookie = cookie;

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: finalHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const text = raw ? '' : await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  return {
    status: response.status,
    headers: response.headers,
    setCookies: readSetCookies(response),
    text,
    json,
  };
}

async function waitForGateway() {
  log(`Aguardando gateway em ${BASE_URL}`);
  for (let attempt = 1; attempt <= 60; attempt += 1) {
    try {
      const health = await request('GET', '/actuator/health');
      if (health.status === 200) {
        assert(health.json?.status === 'UP', 'Gateway nao esta UP');
        return;
      }
    } catch {
      // gateway ainda nao subiu
    }
    if (attempt === 60) fail('Gateway nao respondeu a tempo');
    await sleep(3000);
  }
}

function unique(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

function isoDate(offsetDays) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

async function main() {
  await waitForGateway();

  log('POST /auth/login (admin) e cookie de sessao');
  const login = await request('POST', '/auth/login', {
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  assert(login.status === 200, `Login deveria retornar 200, retornou ${login.status}`);
  const token = login.json?.token;
  const userId = login.json?.userId;
  assert(token && userId, 'Login sem token/userId');

  const loginCookie = login.setCookies.find((entry) => entry.toLowerCase().startsWith('hotel_auth='));
  assert(loginCookie, 'Cookie hotel_auth ausente');
  assert(/HttpOnly/i.test(loginCookie), 'Cookie sem HttpOnly');
  cookieHeader = cookiePairs(login.setCookies).join('; ');

  log('GET /auth/me usando somente o cookie');
  const me = await request('GET', '/auth/me', { cookie: cookieHeader });
  assert(me.status === 200, `/auth/me deveria retornar 200, retornou ${me.status}`);
  assert(me.json?.id === userId, '/auth/me nao corresponde ao usuario');

  log('POST /auth/register + GET /auth/users (autorizacao)');
  const guestEmail = `${unique('hospede')}@hotel.com`;
  const register = await request('POST', '/auth/register', {
    body: { name: 'Hospede Teste', email: guestEmail, password: '123456' },
  });
  assert(register.status >= 200 && register.status < 300, `Cadastro deveria retornar 2xx, retornou ${register.status}`);

  const users = await request('GET', '/auth/users', { token });
  assert(users.status === 200, `/auth/users deveria retornar 200, retornou ${users.status}`);
  assert(
    Array.isArray(users.json) && users.json.some((user) => user.email === guestEmail),
    'Usuario nao listado',
  );

  const staff = await request('POST', '/auth/users', {
    token,
    body: {
      name: 'Recepcao Teste',
      email: `${unique('recep')}@hotel.com`,
      password: '123456',
      role: 'RECEPCIONISTA',
    },
  });
  assert(staff.status >= 200 && staff.status < 300, `Criacao administrativa de usuario retornou ${staff.status}`);
  assert(staff.json?.role === 'RECEPCIONISTA', 'Criacao administrativa de usuario falhou');

  log('POST /rooms, GET /rooms, GET /rooms/{id}, PUT /rooms/{id}');
  const number = unique('T');
  const room = await request('POST', '/rooms', {
    token,
    body: { number, type: 'CASAL', dailyRate: 200, capacity: 2, status: 'DISPONIVEL' },
  });
  assert(room.status >= 200 && room.status < 300, `Criacao de quarto retornou ${room.status}`);
  const roomId = room.json?.id;
  assert(room.json?.number === number, 'Quarto nao criado');

  const roomList = await request('GET', '/rooms', { token });
  assert(
    roomList.status === 200 && Array.isArray(roomList.json) && roomList.json.some((item) => item.id === roomId),
    'Quarto nao listado',
  );

  const roomDetail = await request('GET', `/rooms/${roomId}`, { token });
  assert(roomDetail.status === 200 && roomDetail.json?.capacity === 2, 'GET quarto falhou');

  const roomUpdate = await request('PUT', `/rooms/${roomId}`, {
    token,
    body: { number, type: 'CASAL', dailyRate: 220, capacity: 2, status: 'DISPONIVEL' },
  });
  assert(roomUpdate.status === 200 && roomUpdate.json?.dailyRate === 220, 'PUT quarto falhou');

  const checkIn = isoDate(10);
  const checkOut = isoDate(12);

  log('GET /rooms/availability e /rooms/available');
  const availability = await request(
    'GET',
    `/rooms/availability?checkIn=${checkIn}&checkOut=${checkOut}&type=CASAL`,
    { token },
  );
  assert(
    availability.status === 200 && (availability.json?.available ?? 0) >= 1,
    'Disponibilidade nao retornou o quarto',
  );

  const available = await request('GET', `/rooms/available?checkIn=${checkIn}&checkOut=${checkOut}&type=CASAL`, {
    token,
  });
  assert(
    available.status === 200 && Array.isArray(available.json) && available.json.some((item) => item.id === roomId),
    'Quarto livre nao listado',
  );

  log('POST /reservations (202) e confirmacao assincrona');
  const reservation = await request('POST', '/reservations', {
    token,
    body: { roomId, checkIn, checkOut },
  });
  assert(reservation.status === 202, `Reserva deveria retornar 202, retornou ${reservation.status}`);
  const reservationId = reservation.json?.id;
  assert(reservation.json?.status === 'PENDENTE', 'Reserva nao nasceu PENDENTE');

  let reservationStatus = '';
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    const detail = await request('GET', `/reservations/${reservationId}`, { token });
    reservationStatus = detail.json?.status;
    if (reservationStatus === 'CONFIRMADA') break;
    if (reservationStatus === 'RECUSADA') fail('Room-service recusou a reserva');
    await sleep(1000);
  }
  assert(reservationStatus === 'CONFIRMADA', `Reserva nao confirmou (status=${reservationStatus})`);

  const reservationList = await request('GET', '/reservations', { token });
  assert(
    reservationList.status === 200 &&
      Array.isArray(reservationList.json) &&
      reservationList.json.some((item) => item.id === reservationId),
    'Reserva nao listada',
  );

  log('POST /reservations/{id}/guests e DELETE de hospede');
  const withGuest = await request('POST', `/reservations/${reservationId}/guests`, {
    token,
    body: { name: 'Maria Teste', document: 'DOC-1' },
  });
  assert(withGuest.status >= 200 && withGuest.status < 300, `Inclusao de hospede retornou ${withGuest.status}`);

  const withSecondGuest = await request('POST', `/reservations/${reservationId}/guests`, {
    token,
    body: { name: 'Joao Teste', document: 'DOC-2' },
  });
  const secondGuest = withSecondGuest.json?.guests?.find((guest) => guest.document === 'DOC-2');
  assert(secondGuest, 'Segundo hospede nao adicionado');

  const afterDelete = await request('DELETE', `/reservations/${reservationId}/guests/${secondGuest.id}`, { token });
  assert(
    afterDelete.status >= 200 &&
      afterDelete.status < 300 &&
      afterDelete.json?.guests?.length === 1,
    'Remocao de hospede falhou',
  );

  log('POST /reservations/{id}/check-in e /check-out');
  const checkin = await request('POST', `/reservations/${reservationId}/check-in`, { token });
  assert(checkin.status === 200 && checkin.json?.status === 'CHECKIN', 'Check-in falhou');

  const checkout = await request('POST', `/reservations/${reservationId}/check-out`, { token });
  assert(checkout.status === 200 && checkout.json?.status === 'CHECKOUT', 'Check-out falhou');

  log('POST /reservations/{id}/cancel');
  const second = await request('POST', '/reservations', {
    token,
    body: { roomId, checkIn: isoDate(20), checkOut: isoDate(22) },
  });
  assert(second.status === 202, `Segunda reserva retornou ${second.status}`);
  const cancel = await request('POST', `/reservations/${second.json.id}/cancel`, { token });
  assert(cancel.status === 200 && cancel.json?.status === 'CANCELADA', 'Cancelamento falhou');

  log('DELETE /rooms/{id} em quarto sem reservas');
  const tempRoom = await request('POST', '/rooms', {
    token,
    body: { number: unique('D'), type: 'SOLTEIRO', dailyRate: 100, capacity: 1 },
  });
  assert(tempRoom.status >= 200 && tempRoom.status < 300, `Quarto temporario retornou ${tempRoom.status}`);
  const removeRoom = await request('DELETE', `/rooms/${tempRoom.json.id}`, { token, raw: true });
  assert(removeRoom.status === 204, `DELETE quarto retornou ${removeRoom.status}`);

  log('POST /auth/logout expira o cookie');
  const logout = await request('POST', '/auth/logout', { cookie: cookieHeader, raw: true });
  assert(logout.status === 204, `Logout deveria retornar 204, retornou ${logout.status}`);
  const clearedCookie = logout.setCookies.find((entry) => entry.toLowerCase().startsWith('hotel_auth='));
  assert(clearedCookie, 'Logout nao enviou hotel_auth');
  assert(/hotel_auth=\s*;/.test(clearedCookie), 'Logout nao limpou o cookie');

  log('CORS preflight com credenciais');
  const preflight = await request('OPTIONS', '/rooms', {
    headers: {
      Origin: SMOKE_ORIGIN,
      'Access-Control-Request-Method': 'GET',
    },
    raw: true,
  });
  const allowOrigin = preflight.headers.get('access-control-allow-origin');
  const allowCredentials = preflight.headers.get('access-control-allow-credentials');
  assert(
    allowOrigin && allowOrigin.toLowerCase().includes(SMOKE_ORIGIN.toLowerCase()),
    `CORS sem origem permitida (${SMOKE_ORIGIN})`,
  );
  assert(
    allowCredentials && allowCredentials.toLowerCase() === 'true',
    'CORS sem credenciais',
  );

  log('Fallback do gateway para servico inexistente (/reports)');
  const fallback = await request('GET', '/reports/teste', { token });
  assert(fallback.status === 503, `Fallback deveria retornar 503, retornou ${fallback.status}`);
  assert(fallback.json?.status === 503, 'Fallback sem JSON esperado');

  log('401 sem token e 403 com HOSPEDE');
  const anonymous = await request('GET', '/rooms');
  assert(anonymous.status === 401, `GET /rooms sem token deveria retornar 401, retornou ${anonymous.status}`);

  const guestLogin = await request('POST', '/auth/login', {
    body: { email: guestEmail, password: '123456' },
  });
  assert(guestLogin.status === 200, `Login do hospede retornou ${guestLogin.status}`);
  const guestToken = guestLogin.json?.token;

  const forbidden = await request('POST', '/rooms', {
    token: guestToken,
    body: { number: 'X', type: 'CASAL', dailyRate: 10, capacity: 1 },
  });
  assert(forbidden.status === 403, `POST /rooms como HOSPEDE deveria retornar 403, retornou ${forbidden.status}`);

  const guestRooms = await request('GET', '/rooms', { token: guestToken });
  assert(guestRooms.status === 200, 'HOSPEDE deveria listar quartos');

  log('HOSPEDE reserva quarto e confirma de forma assincrona');
  const guestRoom = await request('POST', '/rooms', {
    token,
    body: { number: unique('G'), type: 'CASAL', dailyRate: 150, capacity: 2 },
  });
  assert(guestRoom.status >= 200 && guestRoom.status < 300, `Quarto para o hospede retornou ${guestRoom.status}`);
  const guestRoomId = guestRoom.json.id;

  const guestReservation = await request('POST', '/reservations', {
    token: guestToken,
    body: { roomId: guestRoomId, checkIn: isoDate(40), checkOut: isoDate(42) },
  });
  assert(guestReservation.status === 202, `Reserva do HOSPEDE deveria retornar 202, retornou ${guestReservation.status}`);
  assert(guestReservation.json?.status === 'PENDENTE', 'Reserva do HOSPEDE nao nasceu PENDENTE');
  const guestReservationId = guestReservation.json.id;

  let guestStatus = '';
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    const detail = await request('GET', `/reservations/${guestReservationId}`, { token: guestToken });
    guestStatus = detail.json?.status;
    if (guestStatus === 'CONFIRMADA') break;
    if (guestStatus === 'RECUSADA') fail('Room-service recusou a reserva do HOSPEDE');
    await sleep(1000);
  }
  assert(guestStatus === 'CONFIRMADA', `Reserva do HOSPEDE nao confirmou (status=${guestStatus})`);

  const guestList = await request('GET', '/reservations', { token: guestToken });
  assert(guestList.status === 200, `Reservas do HOSPEDE retornaram ${guestList.status}`);
  assert(
    Array.isArray(guestList.json) && guestList.json.some((item) => item.id === guestReservationId),
    'Reserva do HOSPEDE nao aparece na lista',
  );
  assert(
    guestList.json.every((item) => item.userId === guestLogin.json.userId),
    'HOSPEDE nao deveria ver reservas de outros usuarios',
  );

  log('Equipe cadastra acompanhante; hospede ve o documento mascarado');
  const staffAdded = await request('POST', `/reservations/${guestReservationId}/guests`, {
    token,
    body: { name: 'Acompanhante Teste', document: '123.456.789-00' },
  });
  assert(staffAdded.status === 201, `Equipe deveria incluir acompanhante, retornou ${staffAdded.status}`);
  const fullGuest = staffAdded.json?.guests?.find((guest) => guest.name === 'Acompanhante Teste');
  assert(fullGuest?.document === '123.456.789-00', 'Equipe deveria ver o documento completo');

  const guestView = await request('GET', `/reservations/${guestReservationId}`, { token: guestToken });
  const maskedGuest = guestView.json?.guests?.find((guest) => guest.name === 'Acompanhante Teste');
  assert(maskedGuest, 'Hospede deveria ver o acompanhante na lista');
  assert(
    maskedGuest.document.includes('*'),
    `Documento deveria vir mascarado para o hospede, veio ${maskedGuest.document}`,
  );

  log('HOSPEDE nao pode incluir acompanhante (403)');
  const guestAttempt = await request('POST', `/reservations/${guestReservationId}/guests`, {
    token: guestToken,
    body: { name: 'Nao Pode', document: '000' },
  });
  assert(
    guestAttempt.status === 403,
    `Hospede deveria receber 403 ao incluir acompanhante, retornou ${guestAttempt.status}`,
  );

  log('Outro hospede nao pode mexer na reserva alheia');
  const intruderEmail = `${unique('intruso')}@hotel.com`;
  await request('POST', '/auth/register', {
    body: { name: 'Intruso Teste', email: intruderEmail, password: '123456' },
  });
  const intruderLogin = await request('POST', '/auth/login', {
    body: { email: intruderEmail, password: '123456' },
  });
  const intruderToken = intruderLogin.json?.token;
  const intruderAttempt = await request('POST', `/reservations/${guestReservationId}/guests`, {
    token: intruderToken,
    body: { name: 'Nao Deveria', document: '999' },
  });
  assert(
    intruderAttempt.status === 403,
    `Terceiro deveria receber 403 ao incluir acompanhante, retornou ${intruderAttempt.status}`,
  );

  log('Reserva duplicada no mesmo periodo e recusada com motivo');
  const duplicated = await request('POST', '/reservations', {
    token: guestToken,
    body: { roomId: guestRoomId, checkIn: isoDate(40), checkOut: isoDate(42) },
  });
  assert(duplicated.status === 202, `Reserva duplicada deveria retornar 202, retornou ${duplicated.status}`);
  let duplicateStatus = '';
  let duplicateReason = null;
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    const detail = await request('GET', `/reservations/${duplicated.json.id}`, { token: guestToken });
    duplicateStatus = detail.json?.status;
    duplicateReason = detail.json?.rejectionReason;
    if (duplicateStatus === 'RECUSADA' || duplicateStatus === 'CONFIRMADA') break;
    await sleep(1000);
  }
  assert(duplicateStatus === 'RECUSADA', `Reserva duplicada deveria ser RECUSADA, ficou ${duplicateStatus}`);
  assert(
    typeof duplicateReason === 'string' && duplicateReason.trim().length > 0,
    'Recusa sem motivo (rejectionReason vazio)',
  );

  log('Todos os endpoints implementados passaram no teste de fumaca.');
}

main().catch((error) => {
  failures += 1;
  console.error(`\nERRO: ${error.message}`);
  process.exit(1);
});
