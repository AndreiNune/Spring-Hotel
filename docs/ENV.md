# Variáveis de ambiente

Referência única de **todas** as variáveis lidas pelo código, com valor padrão, exemplo e onde cadastrar.

Cada serviço lê as variáveis no `application.yml` (`${VARIAVEL:valor-padrao}`); o `docker-compose.yml` já preenche tudo localmente, então **em desenvolvimento você não precisa configurar nada**.

## 1. Onde cadastrar

| Ambiente | Onde |
|---|---|
| **Local (Docker)** | `docker-compose.yml`, seção `environment` de cada serviço. Para o frontend: `front/.env` (copie de `front/.env.example`) |
| **Render** | Dashboard → serviço → aba **Environment**. O que é comum fica no **Env Group `hotel-shared`**; o resto em cada serviço |
| **Vercel** | Projeto → **Settings → Environment Variables** (marque *Production*) |
| **GitHub Actions** | Repositório → **Settings → Secrets and variables → Actions** (aba *Secrets* para credenciais, aba *Variables* para URLs) |

## 2. Backend — variáveis comuns

| Variável | Padrão | Exemplo em produção | Onde |
|---|---|---|---|
| `JWT_SECRET` | chave de exemplo | `openssl rand -base64 48` | `auth-service` **e** `gateway-service` (valor idêntico) |
| `JWT_EXPIRATION_MINUTES` | `120` | `120` | `auth-service` |
| `AUTH_COOKIE_NAME` | `hotel_auth` | `hotel_auth` | `auth-service` e `gateway-service` |
| `AUTH_COOKIE_SECURE` | `false` | `true` | `auth-service` |
| `AUTH_COOKIE_SAME_SITE` | `Lax` | `None` | `auth-service` |
| `AUTH_COOKIE_DOMAIN` | vazio | vazio (cookie do próprio domínio) | `auth-service` |
| `APP_ADMIN_NAME` | `Administrador` | `Administrador` | `auth-service` |
| `APP_ADMIN_EMAIL` | `admin@hotel.com` | `admin@hotel.com` | `auth-service` |
| `APP_ADMIN_PASSWORD` | valor de desenvolvimento do compose | senha forte (**obrigatório definir**) | `auth-service` |

> `JWT_SECRET` com menos de 32 caracteres derruba a aplicação na subida. Em produção use `Secure=true` e `SameSite=None` — o frontend na Vercel é outro domínio.

## 3. Por serviço

### `auth-service`

| Variável | Padrão | Exemplo |
|---|---|---|
| `PORT` | `8081` | `8081` |
| `MONGODB_URI` | `mongodb://localhost:27017/authdb` | `mongodb+srv://user:senha@cluster/authdb?retryWrites=true&w=majority` |

### `room-service`

| Variável | Padrão | Exemplo |
|---|---|---|
| `PORT` | `8082` | `8082` |
| `MONGODB_URI` | `mongodb://localhost:27017/roomdb` | `mongodb+srv://user:senha@cluster/roomdb?...` |
| `RABBITMQ_HOST` | `localhost` | `seu-host.cloudamqp.com` |
| `RABBITMQ_PORT` | `5672` | `5671` (CloudAMQP com SSL) |
| `RABBITMQ_USERNAME` | `guest` | usuário do CloudAMQP |
| `RABBITMQ_PASSWORD` | `guest` | senha do CloudAMQP |
| `RABBITMQ_VHOST` | `/` | vhost do CloudAMQP (nome da instância) |
| `RABBITMQ_SSL_ENABLED` | `false` | `true` |

### `reservation-service`

As mesmas variáveis do `room-service`, trocando apenas o banco:

| Variável | Exemplo |
|---|---|
| `PORT` | `8083` |
| `MONGODB_URI` | `mongodb+srv://user:senha@cluster/reservationdb?...` |
| `RABBITMQ_*` | iguais às do `room-service` |

### `gateway-service`

| Variável | Padrão | Exemplo em produção |
|---|---|---|
| `PORT` | `8080` | `8080` |
| `JWT_SECRET` | chave de exemplo | **igual ao do auth** |
| `AUTH_COOKIE_NAME` | `hotel_auth` | `hotel_auth` |
| `APP_CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://localhost:3000` | `https://seu-projeto.vercel.app,http://localhost:5173` |
| `AUTH_SERVICE_HOST` | `localhost` | `hotel-auth` (nome do serviço no Render) |
| `ROOM_SERVICE_HOST` | `localhost` | `hotel-room` |
| `RESERVATION_SERVICE_HOST` | `localhost` | `hotel-reservation` |
| `REPORT_SERVICE_HOST` | `localhost` | não usado (rota `/reports` devolve `503` pelo fallback) |

Sem vírgula sobrando: `APP_CORS_ALLOWED_ORIGINS` aceita lista separada por vírgulas, com `https://` e sem barra no final. Aceita curinga: `https://*.vercel.app` libera o domínio de produção e os previews do projeto.

> **403 nas chamadas de escrita (login, cadastro, reserva)**: é o filtro CORS do gateway recusando a origem. O navegador manda `Origin` em `POST`; se a origem não estiver na lista, o Spring responde `403 Invalid CORS request`. `GET` e `curl` normalmente não enviam `Origin`, por isso só as ações falham. Confira a origem exata do site na Vercel e reinicie o gateway.

## 4. Frontend (build da Vercel)

| Variável | Padrão | Exemplo |
|---|---|---|
| `VITE_API_BASE_URLS` | `/api` | `/api,https://seu-gateway.onrender.com` |
| `VITE_DEV_GATEWAY_URL` | `http://localhost:8080` | só no desenvolvimento local |

São lidas em tempo de **build**. Depois de alterá-las na Vercel é obrigatório fazer **Redeploy**.

## 5. GitHub Actions

**Secrets** (Repositório → Settings → Secrets and variables → Actions → *Secrets*):

| Secret | Para quê |
|---|---|
| `RENDER_GATEWAY_DEPLOY_HOOK` | deploy do gateway |
| `RENDER_AUTH_DEPLOY_HOOK` | deploy do auth |
| `RENDER_ROOM_DEPLOY_HOOK` | deploy do room |
| `RENDER_RESERVATION_DEPLOY_HOOK` | deploy do reservation |
| `VERCEL_TOKEN` | CLI da Vercel |
| `VERCEL_ORG_ID` | projeto na Vercel |
| `VERCEL_PROJECT_ID` | projeto na Vercel |

**Variables** (*Variables*):

| Variable | Exemplo | Uso |
|---|---|---|
| `RENDER_GATEWAY_URL` | `https://hotel-gateway.onrender.com` | gera o rewrite do `vercel.json` no deploy |
| `VITE_API_BASE_URLS` | `/api,https://hotel-gateway.onrender.com` | fallback de API no build |

Ausência desses itens **não quebra** o workflow: os passos de Render/Vercel emitem aviso e são ignorados.

## 6. De onde tirar cada valor

| Variável | Origem |
|---|---|
| `MONGODB_URI` | Atlas → **Connect → Drivers**; acrescente `/authdb`, `/roomdb` ou `/reservationdb` antes do `?` |
| `RABBITMQ_*` | CloudAMQP → instância → **Details** (host, usuário, vhost, senha). SSL `true`, porta `5671` |
| `JWT_SECRET` | gere com `openssl rand -base64 48` (ou `node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"`) |
| `APP_ADMIN_PASSWORD` | você define; é a senha inicial de `admin@hotel.com` |
| `APP_CORS_ALLOWED_ORIGINS` | domínio do projeto na Vercel (Settings → Domains) |
| `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` | `front/.vercel/project.json` após `vercel link`, ou Settings → General na Vercel |
| `RENDER_*_DEPLOY_HOOK` | Render → cada serviço → **Settings → Deploy Hook** |

## 7. Como conferir se ficou certo

```bash
# o gateway responde?
curl -s https://SEU-GATEWAY.onrender.com/actuator/health

# variáveis resolvidas no Docker local (mostra o compose final)
docker compose config | grep -E "MONGODB_URI|RABBITMQ|JWT_SECRET"

# a aplicação subiu com todas as variáveis? (logs do Render)
# Settings → Logs → procure por "Could not resolve placeholder" ou "Failed to bind"
```

Erros típicos:

| Sintoma | Causa |
|---|---|
| `Could not resolve placeholder 'JWT_SECRET'` | variável ausente no serviço |
| `401` em toda chamada | `JWT_SECRET` diferente entre auth e gateway |
| Cookie não persiste na Vercel | `AUTH_COOKIE_SECURE=false` ou `SameSite` diferente de `None` |
| CORS bloqueado | origem exata ausente em `APP_CORS_ALLOWED_ORIGINS` |
| Serviço reinicia em loop | `MONGODB_URI` inválida ou IP não liberado no Atlas |
| Reservas ficam `PENDENTE` | `RABBITMQ_*` errado ou SSL desligado no CloudAMQP |

## 8. Importar de um arquivo `.env`

Não existe `.env` de produção no repositório — e não deve existir. O que está versionado é só o **modelo**:

| Arquivo | Para quê |
|---|---|
| `.env.example` (raiz) | backend: um bloco por serviço (`auth`, `room`, `reservation`, `gateway`) |
| `front/.env.example` | frontend: `VITE_API_BASE_URLS` e `VITE_DEV_GATEWAY_URL` |

Fluxo recomendado:

```bash
cp .env.example .env        # .env está no .gitignore
# preencha os valores reais e use apenas localmente
```

- **Render**: em cada serviço, aba *Environment*, use **Add from .env** e cole o bloco correspondente do seu `.env`.
- **Vercel**: *Settings → Environment Variables → Import .env* aceita um arquivo, mas o frontend precisa de **uma única variável** (`VITE_API_BASE_URLS`). Digitar direto é mais rápido.
- **GitHub Actions**: não recebe `.env`; os valores vão em *Secrets* e *Variables* (seção 5).

> Tudo que começa com `VITE_` é embutido no bundle do navegador: é público. Nunca coloque segredo em variável `VITE_*`.
