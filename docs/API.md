# Mapeamento da API

## Como interpretar o status

- **Implementado / coberto no smoke test**: existe controller no código e o endpoint é exercitado por `scripts/smoke-test.sh` no job `docker-smoke` do GitHub Actions.
- **Implementado / health check**: endpoint técnico do Spring Actuator, usado pelo Docker/Render.
- **Não implementado**: a rota existe ou existia na configuração, mas não há serviço/controller correspondente.

O teste de fumaça sobe MongoDB, RabbitMQ e os quatro serviços com Docker Compose e chama **somente o gateway** (`http://localhost:8080`), exceto health checks internos. Assim, o resultado cobre também autenticação, autorização, roteamento e mensageria.

**Validação executada:** o workflow [CI #46792228938](https://github.com/AndreiNune/Spring-Hotel/actions/runs/46792228938) passou em `Backend (Maven)`, `Frontend (Vite)` e `Docker + endpoints`. Portanto, os endpoints marcados como cobertos pelo smoke test foram efetivamente exercitados, incluindo CORS com credenciais e o fallback `503` para `/reports`. Isso não significa que já exista um ambiente Render/Vercel publicado: o deploy depende das credenciais/secrets descritos em `docs/DEPLOY.md`.

## Entrada única

| Ambiente | URL |
|---|---|
| Local | `http://localhost:8080` |
| Render | URL pública do serviço `hotel-gateway` |
| Vercel | `/api/*` é reescrito para o gateway (mesma origem para o navegador) |

## Auth service (`/auth`)

| Método e rota | Acesso | Sucesso | Status |
|---|---|---:|---|
| `POST /auth/register` | Público; sempre cria `HOSPEDE` | `201` | Implementado / smoke test |
| `POST /auth/login` | Público; devolve token no JSON e cookie `hotel_auth` | `200` | Implementado / smoke test |
| `POST /auth/logout` | Público; expira o cookie | `204` | Implementado |
| `GET /auth/me` | Cookie ou Bearer; gateway injeta `X-User-Id` | `200` | Implementado / smoke test |
| `POST /auth/users` | `ADMIN`; cria `ADMIN`, `RECEPCIONISTA` ou `HOSPEDE` | `201` | Implementado / smoke test |
| `GET /auth/users` | `ADMIN` | `200` | Implementado / smoke test |

Corpo de login/cadastro: `email`, `password`; cadastro também exige `name`. Criação administrativa exige `role`.

## Room service (`/rooms`)

| Método e rota | Acesso | Sucesso | Status |
|---|---|---:|---|
| `GET /rooms` | Autenticado | `200` | Implementado / smoke test |
| `GET /rooms/{id}` | Autenticado | `200` | Implementado / smoke test |
| `POST /rooms` | `ADMIN` | `201` | Implementado / smoke test |
| `PUT /rooms/{id}` | `ADMIN` | `200` | Implementado / smoke test |
| `DELETE /rooms/{id}` | `ADMIN`; não permite quarto com reserva futura | `204` | Implementado / smoke test |
| `GET /rooms/availability?checkIn=AAAA-MM-DD&checkOut=AAAA-MM-DD&type=CASAL` | Autenticado | `200` | Implementado / smoke test |
| `GET /rooms/available?checkIn=AAAA-MM-DD&checkOut=AAAA-MM-DD&type=CASAL` | Autenticado | `200` | Implementado / smoke test |

`type` é opcional e aceita `SOLTEIRO`, `CASAL` ou `SUITE`. No corpo de escrita: `number`, `type`, `dailyRate`, `capacity` e opcionalmente `status` (`DISPONIVEL`, `OCUPADO`, `MANUTENCAO`).

## Reservation service (`/reservations`)

| Método e rota | Acesso | Sucesso | Status |
|---|---|---:|---|
| `POST /reservations` | Autenticado; cria `PENDENTE` e confirma via RabbitMQ | `202` | Implementado / smoke test |
| `GET /reservations` | Autenticado; hóspede vê as próprias, staff vê todas | `200` | Implementado / smoke test |
| `GET /reservations/{id}` | Dono ou staff | `200` | Implementado / smoke test |
| `POST /reservations/{id}/cancel` | Dono ou staff, conforme estado | `200` | Implementado / smoke test |
| `POST /reservations/{id}/guests` | `ADMIN` ou `RECEPCIONISTA` | `201` | Implementado / smoke test |
| `DELETE /reservations/{id}/guests/{guestId}` | `ADMIN` ou `RECEPCIONISTA` | `200` | Implementado / smoke test |
| `POST /reservations/{id}/check-in` | `ADMIN` ou `RECEPCIONISTA`; exige hóspede | `200` | Implementado / smoke test |
| `POST /reservations/{id}/check-out` | `ADMIN` ou `RECEPCIONISTA` | `200` | Implementado / smoke test |

Criação: `roomId`, `checkIn`, `checkOut`. Hóspede: `name`, `document`.

## Health checks e rotas sem implementação

| Rota | Status |
|---|---|
| `GET :8080/actuator/health` | Implementado / health check do gateway |
| `GET :8081/actuator/health` | Implementado / health check do auth |
| `GET :8082/actuator/health` | Implementado / health check do room |
| `GET :8083/actuator/health` | Implementado / health check do reservation |
| `GET/POST /reports/**` | **Não implementado**: não existe report-service; o gateway aponta para a porta 8084 e usa fallback `503` |

No Render, somente o gateway é público. Os health checks dos demais serviços ficam na rede privada/Docker.

## Autenticação, cookies e fallback

1. `POST /auth/login` devolve `token` no JSON e envia `Set-Cookie`.
2. O cookie `hotel_auth` é `HttpOnly`, `Path=/`, tem o mesmo tempo de vida do JWT e, em produção, `Secure` + `SameSite=None`.
3. O frontend usa `credentials: "include"`, portanto o navegador envia o cookie.
4. Para navegadores que bloqueiam cookie de terceiro, o frontend guarda o token em `sessionStorage` e envia `Authorization: Bearer`.
5. Na Vercel, `/api` é same-origin (rewrite para o Render), o que transforma a chamada em cookie de primeira parte para o navegador.
6. O gateway prefere o header `Authorization` quando presente e, na ausência dele, lê o cookie.
7. O frontend também aceita várias URLs em `VITE_API_BASE_URLS` (separadas por vírgula) e faz fallback entre elas.

Não é possível prometer comportamento idêntico em versões antigas de navegadores: Safari/Firefox podem bloquear cookies de terceiro e navegadores legados podem rejeitar `SameSite=None`. A combinação **rewrite same-origin + cookie Secure/HttpOnly + fallback Bearer** cobre esses casos sem depender de cookie JavaScript.

## Retry e fallback

- **Gateway**: retry somente em `GET`/`HEAD`, até 2 repetições, para erros de servidor/conexão, com backoff. Circuit breaker encaminha indisponibilidade para `/fallback/service-unavailable` (`503` JSON).
- **Frontend**: até 3 tentativas em métodos seguros, backoff exponencial e fallback para a próxima URL configurada. Login/logout podem alternar de URL. Criação de reserva, check-in/check-out, hóspedes e demais POSTs não são repetidos automaticamente para evitar efeitos duplicados.
- **RabbitMQ**: listener com 4 tentativas e backoff; o `OptimisticRetry` já existente continua tratando conflitos de versão do MongoDB.

## Executar os testes

```bash
# Sobe MongoDB, RabbitMQ e as quatro APIs
docker compose up -d --build

# Requer curl e jq
bash scripts/smoke-test.sh http://localhost:8080

docker compose down -v
```

No GitHub Actions, o workflow **CI** executa Maven, build do frontend e o smoke test completo em Docker.
