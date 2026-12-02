# Deploy: Render + Docker + GitHub Actions + Vercel

## Visão geral

```text
Navegador ── /api (mesma origem) ──> Vercel ── rewrite ──> hotel-gateway (Render)
                                                        ├─ hotel-auth (privado)
                                                        ├─ hotel-room (privado)
                                                        └─ hotel-reservation (privado)
                                                               │
                                                     MongoDB Atlas + CloudAMQP
```

- **Docker**: cada serviço tem um `Dockerfile` multi-stage. O `docker-compose.yml` sobe APIs, MongoDB e RabbitMQ localmente.
- **Render**: o `render.yaml` cria o gateway público e os três serviços privados usando Docker.
- **GitHub Actions**:
  - `CI`: compila/testa backend, builda o frontend e executa o smoke test com Docker;
  - `Deploy`: publica as quatro imagens no GHCR, chama os deploy hooks do Render com retry e publica o frontend na Vercel.
- **Vercel**: recebe o conteúdo de `front/`; o rewrite `/api/*` elimina a dependência de cookie de terceiro no navegador.

## 1. Pré-requisitos externos

> Lista completa de variáveis, com valores padrão e onde cadastrar cada uma: [docs/ENV.md](ENV.md).

O Render não fornece MongoDB nem RabbitMQ como banco gerenciado pelo Blueprint. Crie:

1. **MongoDB Atlas** (ou outro MongoDB acessível pelo Render). Libere o acesso de rede necessário e crie três URIs, uma por banco:
   - `mongodb+srv://USUARIO:SENHA@HOST/authdb?...`
   - `mongodb+srv://USUARIO:SENHA@HOST/roomdb?...`
   - `mongodb+srv://USUARIO:SENHA@HOST/reservationdb?...`
2. **CloudAMQP** (ou RabbitMQ acessível pelo Render). Anote host, porta, usuário, senha e vhost. Em CloudAMQP, normalmente a porta AMQPS é `5671`, SSL fica ligado e o vhost é o nome da instância.

## 2. Criar o Blueprint no Render

1. No Render: **New → Blueprint** e selecione `AndreiNune/Spring-Hotel`.
2. O arquivo `render.yaml` será detectado. Ele aponta `branch: main` em todos os serviços, então o Blueprint só enxerga o `render.yaml` e o código que estiverem na `main`. Enquanto o trabalho estiver na branch `arena/af99bce0-spring-hotel`, mescle na `main` (ou troque `branch:` no `render.yaml` para a branch de trabalho e volte depois).
3. Preencha as variáveis `sync: false`:

| Variável | Onde | Valor |
|---|---|---|
| `MONGODB_URI` | cada serviço privado | URI com o banco do respectivo serviço |
| `APP_ADMIN_PASSWORD` | grupo `hotel-shared` | senha forte do admin inicial |
| `RABBITMQ_HOST` | grupo | host do CloudAMQP |
| `RABBITMQ_PORT` | grupo | `5671` (CloudAMQP) ou `5672` |
| `RABBITMQ_USERNAME` | grupo | usuário |
| `RABBITMQ_PASSWORD` | grupo | senha |
| `RABBITMQ_VHOST` | grupo | vhost (em CloudAMQP costuma ser o nome da instância) |
| `APP_CORS_ALLOWED_ORIGINS` | grupo | `https://SEU-FRONT.vercel.app,http://localhost:5173` |

`JWT_SECRET` é gerado uma vez e compartilhado entre auth e gateway. Não o altere depois sem invalidar as sessões existentes. `AUTH_COOKIE_SECURE=true` e `AUTH_COOKIE_SAME_SITE=None` já estão configurados.

> Observação: serviços privados não usam o plano `free`; o Blueprint deixa o plano deles no padrão da Render. O gateway público está explicitamente em `plan: free`.
>
> O Render pode exigir um cartão apenas para **verificação de conta** (autorização de US$ 1, cancelada em seguida), mesmo em serviços gratuitos. Não há como pular essa etapa quando a conta é marcada. Para uma demonstração sem cartão, veja **Demo de um dia sem cartão** em `docs/TUTORIAL.md`.

> Os serviços `hotel-auth`, `hotel-room` e `hotel-reservation` são privados de propósito. Se fossem públicos, um cliente poderia chamar a porta do reservation diretamente e falsificar `X-User-Id`/`X-User-Role`, ignorando o gateway.

### Criar os serviços manualmente (sem Blueprint)

Se preferir o caminho do painel, **New → Web Service** para cada back-end. O campo **Start Command fica vazio**: a imagem Docker já traz o comando de inicialização no `ENTRYPOINT` do Dockerfile.

**Gateway (público, plano Free):**

| Campo | Valor |
|---|---|
| Language / Runtime | **Docker** |
| Root Directory | `gateway-service` |
| Dockerfile Path | `Dockerfile` |
| Start Command | *(deixe vazio)* |
| Health Check Path | `/actuator/health` |
| Instance Type | Free |
| Env vars | `JWT_SECRET`, `AUTH_COOKIE_NAME`, `APP_CORS_ALLOWED_ORIGINS`, `AUTH_SERVICE_HOST`, `ROOM_SERVICE_HOST`, `RESERVATION_SERVICE_HOST` |

**Auth, quartos e reservas (privados):** mesmos campos, trocando `Root Directory` para `auth-service`, `room-service` ou `reservation-service`, tipo **Private Service** (não tem plano gratuito) e as env vars do bloco correspondente do `.env.example`.

**Frontend:** não crie Web Service. O `front` não tem script `start` e um servidor Node não é necessário para uma SPA. Use **Static Site**:

| Campo | Valor |
|---|---|
| Root Directory | `front` |
| Build Command | `npm ci && npm run build` |
| Publish Directory | `dist` |

Ou simplesmente mantenha o frontend na Vercel, como o resto da documentação assume.

## 3. Deploy hooks do Render no GitHub

Para cada serviço, copie **Settings → Deploy Hook** e cadastre em **GitHub → Settings → Secrets and variables → Actions → Secrets**:

| Secret |
|---|
| `RENDER_AUTH_DEPLOY_HOOK` |
| `RENDER_ROOM_DEPLOY_HOOK` |
| `RENDER_RESERVATION_DEPLOY_HOOK` |
| `RENDER_GATEWAY_DEPLOY_HOOK` |

O workflow dispara os quatro hooks depois de publicar as imagens Docker no GHCR. Cada chamada tem cinco tentativas com espera progressiva. O build/push das quatro imagens e os caminhos de skip por secrets ausentes foram validados no [Deploy #46792015771](https://github.com/AndreiNune/Spring-Hotel/actions/runs/46792015771).

Em **Variables**, cadastre:

| Variable | Exemplo | Obrigatória |
|---|---|---|
| `RENDER_GATEWAY_URL` | `https://hotel-gateway.onrender.com` | Recomendada |
| `VITE_API_BASE_URLS` | `/api,https://hotel-gateway.onrender.com` | Opcional (fallback) |

`RENDER_GATEWAY_URL` é usada para gerar o rewrite da Vercel. Se o nome do serviço mudar, use a URL real mostrada pelo Render.

## 4. Projeto na Vercel

1. Crie um projeto na Vercel apontando para este repositório.
2. Se a pasta `front` não aparecer na lista de **Root Directory**, verifique a branch do projeto. A Vercel lista os diretórios da branch de produção (`main` por padrão), e nesta branch de trabalho a pasta só existe em `arena/af99bce0-spring-hotel`. Ajuste **Settings → Git → Production Branch** para a branch de trabalho (ou faça o merge na `main`) e recarregue a lista. Também é possível digitar `front` no campo.
3. Configure **Root Directory** como `front`, framework **Vite**, build `npm run build` e output `dist`.
4. Obtenha os IDs do projeto (em `front/.vercel/project.json` após `vercel link`, ou nas configurações da Vercel).
5. Cadastre em **GitHub Secrets**:

| Secret |
|---|
| `VERCEL_TOKEN` |
| `VERCEL_ORG_ID` |
| `VERCEL_PROJECT_ID` |

O job `vercel` usa a CLI oficial (`vercel pull`, `vercel build`, `vercel deploy --prebuilt --prod`). Ele reescreve `front/vercel.json` com `RENDER_GATEWAY_URL` antes do build.

Se preferir o deploy automático nativo da Vercel em vez do GitHub Actions, remova/desative o job `vercel`; o restante continua válido.

## 5. Ordem recomendada de ativação

1. Crie MongoDB/RabbitMQ.
2. Crie o Blueprint do Render e aguarde o primeiro deploy.
3. Teste `https://SEU-GATEWAY.onrender.com/actuator/health`.
4. Configure os secrets/variables do GitHub.
5. Rode o workflow **Deploy** manualmente (`workflow_dispatch`) ou faça push na `main`.
6. Configure o domínio da Vercel em `APP_CORS_ALLOWED_ORIGINS` no Render e redeploye o gateway.
7. Teste login, refresh da página e uma reserva pelo domínio da Vercel.

## 6. Desenvolvimento local com Docker

```bash
docker compose up -d --build
# Gateway: http://localhost:8080
# Auth:    http://localhost:8081 (somente ambiente local)
# Room:    http://localhost:8082
# Reserva: http://localhost:8083
# Rabbit:  http://localhost:15672 (credenciais do docker-compose.yml)

bash scripts/smoke-test.sh http://localhost:8080
docker compose down -v
```

Para o frontend local:

```bash
cd front
cp .env.example .env
npm ci
npm run dev
# http://localhost:5173 (proxy /api -> http://localhost:8080)
```

## 7. Build/push manual das imagens

O workflow já faz isso no GHCR. Para reproduzir manualmente:

```bash
for service in auth-service room-service reservation-service gateway-service; do
  docker build -t "spring-hotel/$service:local" "./$service"
done
```

## 8. Diagnóstico

| Sintoma | Causa provável | Ação |
|---|---|---|
| Gateway `503` com `Servico temporariamente indisponivel` | Serviço privado fora do ar ou host interno errado | Ver logs no Render; confira `AUTH_SERVICE_HOST`, `ROOM_SERVICE_HOST`, `RESERVATION_SERVICE_HOST` |
| Login `401` | Admin/senha ou JWT diferentes | Confira `APP_ADMIN_*` e se `JWT_SECRET` é o mesmo no auth/gateway |
| Login funciona, mas `/auth/me` retorna `401` | Cookie não enviado/aceito | Use o rewrite `/api` da Vercel; confira `Secure`, `SameSite=None` e CORS com credenciais |
| CORS bloqueado | Origem da Vercel ausente | Atualize `APP_CORS_ALLOWED_ORIGINS` |
| Reserva fica `PENDENTE` | RabbitMQ indisponível ou listener parado | Confira CloudAMQP, logs do room/reservation e health checks |
| Health check falha | Mongo/Rabbit inacessível | Revise URI, usuário, senha, vhost, SSL e allowlist de IP |
| Workflow não publica | Secrets ausentes | O job mostra `::warning::`; cadastre os secrets e rode novamente |
