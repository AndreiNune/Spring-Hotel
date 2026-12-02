# Spring Hotel

Plataforma de hotelaria com Spring Boot 3, Java 21, MongoDB, RabbitMQ, gateway reativo, frontend React (Vite) e deploy em Render/Vercel.

## Serviços

| Serviço | Porta local | Função |
|---|---:|---|
| `gateway-service` | 8080 | Entrada única, CORS, JWT por cookie/Bearer, autorização, retry e circuit breaker |
| `auth-service` | 8081 | Usuários, login, cookie HttpOnly e emissão de JWT |
| `room-service` | 8082 | Quartos, disponibilidade e lock otimista das reservas |
| `reservation-service` | 8083 | Reservas, hóspedes, check-in/check-out |
| `front` | 5173 | Frontend React + Vite com páginas separadas; em produção é publicado na Vercel |

**Tutorial de testes, Docker, MongoDB e Vercel:** [docs/TUTORIAL.md](docs/TUTORIAL.md).
**Mapeamento completo dos endpoints:** [docs/API.md](docs/API.md).
**Passo a passo de deploy:** [docs/DEPLOY.md](docs/DEPLOY.md).
**Variáveis de ambiente (todas, com onde cadastrar):** [docs/ENV.md](docs/ENV.md).

**Guia de testes para a apresentação (PDF):** [docs/Guia-Testes-Postman-Cookie-Deploy.pdf](docs/Guia-Testes-Postman-Cookie-Deploy.pdf) — roteiro no Postman, testes de cookie e de deploy automatizado.
**Guia da máquina nova (PDF):** [docs/Guia-Maquina-Nova.pdf](docs/Guia-Maquina-Nova.pdf) — instalação do zero, subir o Docker, frontend, rede local e verificações.
**Coleção do Postman:** [docs/postman/spring-hotel.postman_collection.json](docs/postman/spring-hotel.postman_collection.json) (19 requisições, com asserções e captura automática de token).
**Concorrência e transações:** [docs/CONCORRENCIA.md](docs/CONCORRENCIA.md) — lock otimista, retry, idempotência e por que não há transação multi-documento.
**Teste de deploy e do RabbitMQ:** [docs/TUTORIAL.md](docs/TUTORIAL.md) (seções 8 e 9).

## Rodar tudo com Docker

Pré-requisito: Docker com Compose.

> O `docker-compose.yml` existe apenas na branch de trabalho `arena/af99bce0-spring-hotel` até o merge na `main`. Na `main`, o comando abaixo falha com `no configuration file provided: not found`.

```bash
git checkout arena/af99bce0-spring-hotel   # branch de trabalho
ls -1 docker-compose.yml                    # confirma que o arquivo está aqui

docker compose up -d --build

# Linux/macOS/Git Bash (requer curl e jq)
bash scripts/smoke-test.sh http://localhost:8080

# Windows/PowerShell ou qualquer sistema com Node 18+ (sem curl, jq ou WSL)
node scripts/smoke-test.mjs http://localhost:8080
node scripts/check-deploy.mjs https://seu-site.vercel.app   # diagnostico do deploy
```

- Gateway: `http://localhost:8080`
- RabbitMQ: `http://localhost:15672` (usuário e senha definidos no `docker-compose.yml`)
- Administrador inicial: criado no primeiro start a partir de `APP_ADMIN_EMAIL` e `APP_ADMIN_PASSWORD` (veja `.env.example`); em produção **sempre** defina uma senha forte e troque a padrão

Para derrubar: `docker compose down -v`.

## Rodar o frontend

```bash
cd front
cp .env.example .env
npm ci
npm run dev
```

Stack: React 18, React Router 6 e Vite. As telas são rotas separadas:

| Rota | Tela |
|---|---|
| `/login` | entrada e cadastro de hóspede |
| `/quartos` | quartos com filtro de datas; ADMIN vê ocupação e histórico por quarto, demais veem o botão de reservar |
| `/reservas` | filtros: minhas, todas (equipe), canceladas, check-in, check-out |
| `/reservas?quarto=<id>&checkIn=...&checkOut=...` | apenas as reservas do quarto escolhido, com o painel de confirmação |
| `/admin` | cadastro e remoção de quartos (somente `ADMIN`) |

As reservas exibem um modal com o desfecho: concluída, recusada (com o motivo devolvido pelo `room-service`) ou em processamento. O cadastro de quarto também abre um modal de sucesso ou de erro.

A reserva pertence a **quem a criou**: o hóspede só vê as próprias reservas (feitas, canceladas ou recusadas); a equipe alterna entre **Minhas reservas** e **Todas**, com a indicação de quem reservou.

Os acompanhantes (`name` + `document`) são cadastrados **apenas pela equipe** — `ADMIN` e `RECEPCIONISTA` —, com limite de capacidade do quarto. O hóspede vê a lista da própria reserva, mas não pode incluir nem remover ninguém. Para quem não é da equipe o documento volta mascarado (`***.***.***-00`); a recepção vê o valor completo.

A interface usa paleta de primavera (verde folha, flor de cerejeira e sol de manhã), e a tela de login traz um convite ao hóspede em vez de detalhes técnicos da sessão.

Acesse `http://localhost:5173`. O proxy `/api` do Vite encaminha para o gateway em `http://localhost:8080`.

## Autenticação e cookies

- Login: `POST /auth/login` devolve o token no JSON **e** grava o cookie `hotel_auth` HttpOnly.
- O gateway aceita `Authorization: Bearer <token>` ou o cookie.
- Produção usa `Secure` + `SameSite=None`; o rewrite same-origin da Vercel evita bloqueio de cookie de terceiro.
- O frontend mantém fallback Bearer em `sessionStorage` para navegadores que bloqueiam cookies de terceiro.
- Logout: `POST /auth/logout` expira o cookie.

## Fallback e retry

- **Gateway**: retry de `GET`/`HEAD` com backoff e circuit breaker com resposta `503` JSON quando um serviço cai.
- **Frontend**: retry com backoff para métodos seguros e fallback entre URLs separadas por vírgula em `VITE_API_BASE_URLS`.
- **RabbitMQ**: retry dos listeners com backoff. O lock otimista (`@Version`) já possui retry de concorrência.
- POST de reserva não é repetido automaticamente, para não duplicar reserva.

## Desenvolvimento sem Docker

Pré-requisitos: Java 21, Maven, MongoDB em `27017` e RabbitMQ em `5672`.

```bash
# na raiz: compila e testa todos os módulos (MongoDB/RabbitMQ precisam estar no ar)
mvn verify

# ou um serviço por terminal
cd auth-service        && mvn spring-boot:run
cd room-service        && mvn spring-boot:run
cd reservation-service && mvn spring-boot:run
cd gateway-service     && mvn spring-boot:run
```

## Teste rápido pelo gateway

```bash
curl -c cookies.txt -X POST localhost:8080/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"SEU_ADMIN_EMAIL","password":"SUA_SENHA"}'

# Com cookie (ou use -H "Authorization: Bearer TOKEN")
curl -b cookies.txt localhost:8080/rooms

curl -b cookies.txt -X POST localhost:8080/rooms \
  -H 'Content-Type: application/json' \
  -d '{"number":"101","type":"CASAL","dailyRate":200,"capacity":2}'

curl -b cookies.txt -X POST localhost:8080/reservations \
  -H 'Content-Type: application/json' \
  -d '{"roomId":"ID_DO_QUARTO","checkIn":"2026-12-20","checkOut":"2026-12-25"}'
```

Consulte [docs/API.md](docs/API.md) para todos os contratos e regras de acesso.

## Provar o lock otimista

```bash
cd room-service        && mvn test   # 10 threads disputam o mesmo quarto: só 1 confirma
cd reservation-service && mvn test   # 10 threads adicionam hóspedes (capacidade 2): só 2 entram
```

Os testes de concorrência precisam do MongoDB no ar. Para observar overbooking, remova `@Version` de `RoomDocument` e rode o teste novamente.

## CI/CD

- `.github/workflows/ci.yml`: Maven, frontend e teste de fumaça completo com Docker.
- `.github/workflows/deploy.yml`: imagens no GHCR, deploy hooks do Render com retry e deploy do frontend na Vercel.
- `render.yaml`: Blueprint do Render (gateway público + serviços privados).
- `front/vercel.json`: rewrite same-origin de `/api/*` para o gateway.

Os secrets e variables necessários estão documentados em [docs/DEPLOY.md](docs/DEPLOY.md).
