#!/usr/bin/env bash
# Teste de fumaca dos endpoints pelo gateway. Requer curl e jq.
set -euo pipefail

BASE_URL="${1:-http://localhost:8080}"
# Origem do teste de CORS: SMOKE_ORIGIN=https://seu-front.vercel.app bash scripts/smoke-test.sh URL
SMOKE_ORIGIN="${SMOKE_ORIGIN:-http://localhost:5173}"
TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT
COOKIE_JAR="$TMPDIR/cookies.txt"

log() { printf '\n==> %s\n' "$*"; }
fail() { printf 'ERRO: %s\n' "$*" >&2; exit 1; }
json() { jq -er "$1" <<<"$2"; }

log "Aguardando gateway em $BASE_URL"
for attempt in $(seq 1 60); do
  if curl -fsS "$BASE_URL/actuator/health" >"$TMPDIR/health.json" 2>/dev/null; then
    jq -e '.status == "UP"' "$TMPDIR/health.json" >/dev/null || fail "Gateway nao esta UP"
    break
  fi
  if [ "$attempt" = 60 ]; then fail "Gateway nao respondeu a tempo"; fi
  sleep 3
done

log "POST /auth/login (admin) e cookie de sessao"
curl -fsS -D "$TMPDIR/login.headers" -c "$COOKIE_JAR" \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@hotel.com","password":"admin123"}' \
  "$BASE_URL/auth/login" >"$TMPDIR/login.json"
TOKEN="$(json '.token' "$(cat "$TMPDIR/login.json")")"
USER_ID="$(json '.userId' "$(cat "$TMPDIR/login.json")")"
[ -n "$TOKEN" ] && [ -n "$USER_ID" ] || fail "Login sem token/userId"
grep -qi '^set-cookie: hotel_auth=' "$TMPDIR/login.headers" || fail "Cookie hotel_auth ausente"
grep -qi '^set-cookie:.*HttpOnly' "$TMPDIR/login.headers" || fail "Cookie sem HttpOnly"
AUTH=(-H "Authorization: Bearer $TOKEN")
JSON=(-H 'Content-Type: application/json')

log "GET /auth/me usando somente o cookie"
ME="$(curl -fsS -b "$COOKIE_JAR" "$BASE_URL/auth/me")"
[ "$(json '.id' "$ME")" = "$USER_ID" ] || fail "/auth/me nao corresponde ao usuario"

log "POST /auth/register + GET /auth/users (autorizacao)"
EMAIL="hospede-$(date +%s%N)@hotel.com"
curl -fsS "${JSON[@]}" -d "{\"name\":\"Hospede Teste\",\"email\":\"$EMAIL\",\"password\":\"123456\"}" \
  "$BASE_URL/auth/register" >"$TMPDIR/register.json"
curl -fsS "${AUTH[@]}" "$BASE_URL/auth/users" >"$TMPDIR/users.json"
jq -e --arg email "$EMAIL" 'any(.[]; .email == $email)' "$TMPDIR/users.json" >/dev/null || fail "Usuario nao listado"
STAFF_EMAIL="recep-$(date +%s%N)@hotel.com"
curl -fsS "${AUTH[@]}" "${JSON[@]}" \
  -d "{\"name\":\"Recepcao Teste\",\"email\":\"$STAFF_EMAIL\",\"password\":\"123456\",\"role\":\"RECEPCIONISTA\"}" \
  "$BASE_URL/auth/users" | jq -e '.role == "RECEPCIONISTA"' >/dev/null || fail "Criacao administrativa de usuario falhou"

log "POST /rooms, GET /rooms, GET /rooms/{id}, PUT /rooms/{id}"
NUMBER="T$(date +%s%N)"
ROOM="$(curl -fsS "${AUTH[@]}" "${JSON[@]}" \
  -d "{\"number\":\"$NUMBER\",\"type\":\"CASAL\",\"dailyRate\":200,\"capacity\":2,\"status\":\"DISPONIVEL\"}" \
  "$BASE_URL/rooms")"
ROOM_ID="$(json '.id' "$ROOM")"
[ "$(json '.number' "$ROOM")" = "$NUMBER" ] || fail "Quarto nao criado"
curl -fsS "${AUTH[@]}" "$BASE_URL/rooms" | jq -e --arg id "$ROOM_ID" 'any(.[]; .id == $id)' >/dev/null || fail "Quarto nao listado"
curl -fsS "${AUTH[@]}" "$BASE_URL/rooms/$ROOM_ID" | jq -e '.capacity == 2' >/dev/null || fail "GET quarto falhou"
curl -fsS -X PUT "${AUTH[@]}" "${JSON[@]}" \
  -d "{\"number\":\"$NUMBER\",\"type\":\"CASAL\",\"dailyRate\":220,\"capacity\":2,\"status\":\"DISPONIVEL\"}" \
  "$BASE_URL/rooms/$ROOM_ID" | jq -e '.dailyRate == 220' >/dev/null || fail "PUT quarto falhou"

CHECK_IN="$(date -u -d '+10 days' +%F)"
CHECK_OUT="$(date -u -d '+12 days' +%F)"
log "GET /rooms/availability e /rooms/available"
curl -fsS "${AUTH[@]}" "$BASE_URL/rooms/availability?checkIn=$CHECK_IN&checkOut=$CHECK_OUT&type=CASAL" \
  | jq -e '.available >= 1' >/dev/null || fail "Disponibilidade nao retornou o quarto"
curl -fsS "${AUTH[@]}" "$BASE_URL/rooms/available?checkIn=$CHECK_IN&checkOut=$CHECK_OUT&type=CASAL" \
  | jq -e --arg id "$ROOM_ID" 'any(.[]; .id == $id)' >/dev/null || fail "Quarto livre nao listado"

log "POST /reservations (202) e confirmacao assincrona"
RESERVATION="$(curl -fsS "${AUTH[@]}" "${JSON[@]}" \
  -d "{\"roomId\":\"$ROOM_ID\",\"checkIn\":\"$CHECK_IN\",\"checkOut\":\"$CHECK_OUT\"}" \
  "$BASE_URL/reservations")"
RESERVATION_ID="$(json '.id' "$RESERVATION")"
[ "$(json '.status' "$RESERVATION")" = "PENDENTE" ] || fail "Reserva nao nasceu PENDENTE"
STATUS=""
for attempt in $(seq 1 30); do
  DETAIL="$(curl -fsS "${AUTH[@]}" "$BASE_URL/reservations/$RESERVATION_ID")"
  STATUS="$(json '.status' "$DETAIL")"
  [ "$STATUS" = "CONFIRMADA" ] && break
  [ "$STATUS" = "RECUSADA" ] && fail "Room-service recusou a reserva"
  sleep 1
done
[ "$STATUS" = "CONFIRMADA" ] || fail "Reserva nao confirmou (status=$STATUS)"
curl -fsS "${AUTH[@]}" "$BASE_URL/reservations" \
  | jq -e --arg id "$RESERVATION_ID" 'any(.[]; .id == $id)' >/dev/null || fail "Reserva nao listada"

log "POST /reservations/{id}/guests e DELETE de hospede"
DETAIL="$(curl -fsS "${AUTH[@]}" "${JSON[@]}" -d '{"name":"Maria Teste","document":"DOC-1"}' \
  "$BASE_URL/reservations/$RESERVATION_ID/guests")"
GUEST_ID="$(jq -er '.guests[] | select(.document == "DOC-1") | .id' <<<"$DETAIL")"
DETAIL="$(curl -fsS "${AUTH[@]}" "${JSON[@]}" -d '{"name":"Joao Teste","document":"DOC-2"}' \
  "$BASE_URL/reservations/$RESERVATION_ID/guests")"
GUEST2_ID="$(jq -er '.guests[] | select(.document == "DOC-2") | .id' <<<"$DETAIL")"
curl -fsS -X DELETE "${AUTH[@]}" "$BASE_URL/reservations/$RESERVATION_ID/guests/$GUEST2_ID" \
  | jq -e '.guests | length == 1' >/dev/null || fail "Remocao de hospede falhou"

log "POST /reservations/{id}/check-in e /check-out"
curl -fsS -X POST "${AUTH[@]}" "$BASE_URL/reservations/$RESERVATION_ID/check-in" \
  | jq -e '.status == "CHECKIN"' >/dev/null || fail "Check-in falhou"
curl -fsS -X POST "${AUTH[@]}" "$BASE_URL/reservations/$RESERVATION_ID/check-out" \
  | jq -e '.status == "CHECKOUT"' >/dev/null || fail "Check-out falhou"

log "POST /reservations/{id}/cancel"
SECOND="$(curl -fsS "${AUTH[@]}" "${JSON[@]}" \
  -d "{\"roomId\":\"$ROOM_ID\",\"checkIn\":\"$(date -u -d '+20 days' +%F)\",\"checkOut\":\"$(date -u -d '+22 days' +%F)\"}" \
  "$BASE_URL/reservations")"
SECOND_ID="$(json '.id' "$SECOND")"
curl -fsS -X POST "${AUTH[@]}" "$BASE_URL/reservations/$SECOND_ID/cancel" \
  | jq -e '.status == "CANCELADA"' >/dev/null || fail "Cancelamento falhou"

log "DELETE /rooms/{id} em quarto sem reservas"
TEMP_ROOM="$(curl -fsS "${AUTH[@]}" "${JSON[@]}" \
  -d "{\"number\":\"D$(date +%s%N)\",\"type\":\"SOLTEIRO\",\"dailyRate\":100,\"capacity\":1}" \
  "$BASE_URL/rooms")"
TEMP_ID="$(json '.id' "$TEMP_ROOM")"
CODE="$(curl -sS -o /dev/null -w '%{http_code}' -X DELETE "${AUTH[@]}" "$BASE_URL/rooms/$TEMP_ID")"
[ "$CODE" = 204 ] || fail "DELETE quarto retornou $CODE"

log "POST /auth/logout expira o cookie"
CODE="$(curl -sS -D "$TMPDIR/logout.headers" -o /dev/null -w '%{http_code}' \
  -b "$COOKIE_JAR" -c "$COOKIE_JAR" -X POST "$BASE_URL/auth/logout")"
[ "$CODE" = 204 ] || fail "Logout deveria retornar 204, retornou $CODE"
grep -qi '^set-cookie: hotel_auth=;' "$TMPDIR/logout.headers" || fail "Logout nao limpou o cookie"

log "CORS preflight com credenciais"
curl -sS -D "$TMPDIR/cors.headers" -o /dev/null -X OPTIONS "$BASE_URL/rooms" \
  -H "Origin: $SMOKE_ORIGIN" \
  -H 'Access-Control-Request-Method: GET'
grep -qi "^access-control-allow-origin: $SMOKE_ORIGIN" "$TMPDIR/cors.headers" || fail "CORS sem origem permitida ($SMOKE_ORIGIN)"
grep -qi '^access-control-allow-credentials: true' "$TMPDIR/cors.headers" || fail "CORS sem credenciais"

log "Fallback do gateway para servico inexistente (/reports)"
CODE="$(curl -sS -o "$TMPDIR/fallback.json" -w '%{http_code}' "${AUTH[@]}" "$BASE_URL/reports/teste")"
[ "$CODE" = 503 ] || fail "Fallback deveria retornar 503, retornou $CODE"
jq -e '.status == 503' "$TMPDIR/fallback.json" >/dev/null || fail "Fallback sem JSON esperado"

log "401 sem token e 403 com HOSPEDE"
CODE="$(curl -sS -o /dev/null -w '%{http_code}' "$BASE_URL/rooms")"
[ "$CODE" = 401 ] || fail "GET /rooms sem token deveria retornar 401, retornou $CODE"
GUEST_LOGIN="$(curl -fsS "${JSON[@]}" -d "{\"email\":\"$EMAIL\",\"password\":\"123456\"}" "$BASE_URL/auth/login")"
GUEST_TOKEN="$(json '.token' "$GUEST_LOGIN")"
GUEST_USER_ID="$(json '.userId' "$GUEST_LOGIN")"
CODE="$(curl -sS -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $GUEST_TOKEN" "${JSON[@]}" \
  -d '{"number":"X","type":"CASAL","dailyRate":10,"capacity":1}' "$BASE_URL/rooms")"
[ "$CODE" = 403 ] || fail "POST /rooms como HOSPEDE deveria retornar 403, retornou $CODE"
curl -fsS -H "Authorization: Bearer $GUEST_TOKEN" "$BASE_URL/rooms" >/dev/null || fail "HOSPEDE deveria listar quartos"

log "HOSPEDE reserva quarto e confirma de forma assincrona"
GUEST_ROOM="$(curl -fsS "${AUTH[@]}" "${JSON[@]}" \
  -d "{\"number\":\"G$(date +%s%N)\",\"type\":\"CASAL\",\"dailyRate\":150,\"capacity\":2}" \
  "$BASE_URL/rooms")"
GUEST_ROOM_ID="$(json '.id' "$GUEST_ROOM")"
GUEST_RES="$(curl -fsS -H "Authorization: Bearer $GUEST_TOKEN" "${JSON[@]}" \
  -d "{\"roomId\":\"$GUEST_ROOM_ID\",\"checkIn\":\"$(date -u -d '+40 days' +%F)\",\"checkOut\":\"$(date -u -d '+42 days' +%F)\"}" \
  "$BASE_URL/reservations")"
GUEST_RES_ID="$(json '.id' "$GUEST_RES")"
[ "$(json '.status' "$GUEST_RES")" = "PENDENTE" ] || fail "Reserva do HOSPEDE nao nasceu PENDENTE"
GUEST_STATUS=""
for attempt in $(seq 1 30); do
  GUEST_DETAIL="$(curl -fsS -H "Authorization: Bearer $GUEST_TOKEN" "$BASE_URL/reservations/$GUEST_RES_ID")"
  GUEST_STATUS="$(json '.status' "$GUEST_DETAIL")"
  [ "$GUEST_STATUS" = "CONFIRMADA" ] && break
  [ "$GUEST_STATUS" = "RECUSADA" ] && fail "Room-service recusou a reserva do HOSPEDE"
  sleep 1
done
[ "$GUEST_STATUS" = "CONFIRMADA" ] || fail "Reserva do HOSPEDE nao confirmou (status=$GUEST_STATUS)"
curl -fsS -H "Authorization: Bearer $GUEST_TOKEN" "$BASE_URL/reservations" \
  | jq -e --arg id "$GUEST_RES_ID" 'any(.[]; .id == $id)' >/dev/null || fail "Reserva do HOSPEDE nao aparece na lista"
curl -fsS -H "Authorization: Bearer $GUEST_TOKEN" "$BASE_URL/reservations" \
  | jq -e --arg uid "$GUEST_USER_ID" 'all(.[]; .userId == $uid)' >/dev/null || fail "HOSPEDE viu reservas de outros usuarios"

log "Equipe cadastra acompanhante; hospede ve o documento mascarado"
FULL="$(curl -fsS "${AUTH[@]}" "${JSON[@]}" \
  -d '{"name":"Acompanhante Teste","document":"123.456.789-00"}' \
  "$BASE_URL/reservations/$GUEST_RES_ID/guests" \
  | jq -er '.guests[] | select(.name == "Acompanhante Teste") | .document')"
[ "$FULL" = "123.456.789-00" ] || fail "Equipe deveria ver o documento completo, veio $FULL"
MASKED="$(curl -fsS -H "Authorization: Bearer $GUEST_TOKEN" "$BASE_URL/reservations/$GUEST_RES_ID" \
  | jq -er '.guests[] | select(.name == "Acompanhante Teste") | .document')"
[[ "$MASKED" == *"*"* ]] || fail "Documento deveria vir mascarado para o hospede, veio $MASKED"

log "HOSPEDE nao pode incluir acompanhante (403)"
CODE="$(curl -sS -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $GUEST_TOKEN" "${JSON[@]}" \
  -d '{"name":"Nao Pode","document":"000"}' "$BASE_URL/reservations/$GUEST_RES_ID/guests")"
[ "$CODE" = 403 ] || fail "Hospede deveria receber 403 ao incluir acompanhante, retornou $CODE"

log "Outro hospede nao pode mexer na reserva alheia"
INTRUDER_EMAIL="intruso-$(date +%s%N)@hotel.com"
curl -fsS "${JSON[@]}" -d "{\"name\":\"Intruso Teste\",\"email\":\"$INTRUDER_EMAIL\",\"password\":\"123456\"}" \
  "$BASE_URL/auth/register" >/dev/null
INTRUDER_TOKEN="$(curl -fsS "${JSON[@]}" -d "{\"email\":\"$INTRUDER_EMAIL\",\"password\":\"123456\"}" \
  "$BASE_URL/auth/login" | jq -er '.token')"
CODE="$(curl -sS -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $INTRUDER_TOKEN" "${JSON[@]}" \
  -d '{"name":"Nao Deveria","document":"999"}' "$BASE_URL/reservations/$GUEST_RES_ID/guests")"
[ "$CODE" = 403 ] || fail "Terceiro deveria receber 403 ao incluir acompanhante, retornou $CODE"

log "Reserva duplicada no mesmo periodo e recusada com motivo"
DUP="$(curl -fsS -H "Authorization: Bearer $GUEST_TOKEN" "${JSON[@]}" \
  -d "{\"roomId\":\"$GUEST_ROOM_ID\",\"checkIn\":\"$(date -u -d '+40 days' +%F)\",\"checkOut\":\"$(date -u -d '+42 days' +%F)\"}" \
  "$BASE_URL/reservations")"
DUP_ID="$(json '.id' "$DUP")"
DUP_STATUS=""
DUP_REASON=""
for attempt in $(seq 1 30); do
  DUP_DETAIL="$(curl -fsS -H "Authorization: Bearer $GUEST_TOKEN" "$BASE_URL/reservations/$DUP_ID")"
  DUP_STATUS="$(json '.status' "$DUP_DETAIL")"
  DUP_REASON="$(jq -r '.rejectionReason // ""' <<<"$DUP_DETAIL")"
  [ "$DUP_STATUS" = "CONFIRMADA" ] || [ "$DUP_STATUS" = "RECUSADA" ] && break
  sleep 1
done
[ "$DUP_STATUS" = "RECUSADA" ] || fail "Reserva duplicada deveria ser RECUSADA, ficou $DUP_STATUS"
[ -n "$DUP_REASON" ] || fail "Recusa sem motivo (rejectionReason vazio)"

log "Todos os endpoints implementados passaram no teste de fumaca."
