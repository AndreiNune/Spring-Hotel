# Tutorial: testar tudo, usar Docker, MongoDB e Vercel

## 1. O que você precisa

- Git;
- Docker com Docker Compose;
- `curl` e `jq` para o teste de fumaça;
- Node.js 20+ para rodar o frontend fora do Docker;
- conta no MongoDB Atlas e na Vercel, somente para a parte de nuvem.

O ambiente local não exige Java, Maven, MongoDB ou RabbitMQ instalados: tudo sobe em containers.

## 2. Subir o backend completo com Docker

> **Atenção:** enquanto o trabalho não for mesclado na `main`, o `docker-compose.yml`, o `pom.xml` raiz, os `Dockerfile` e o `scripts/smoke-test.sh` existem **somente** na branch `arena/af99bce0-spring-hotel`. Clonar o repositório e rodar `docker compose` direto na `main` produz o erro `no configuration file provided: not found`.

```bash
git clone https://github.com/AndreiNune/Spring-Hotel.git
cd Spring-Hotel
git checkout arena/af99bce0-spring-hotel

# Confira antes de subir: a branch precisa ser a de trabalho
# e os arquivos precisam aparecer na listagem
pwd
git branch --show-current
ls -1 docker-compose.yml scripts/smoke-test.sh

docker compose up -d --build
docker compose ps
```

Se `ls` reclamar que o arquivo não existe, você está na pasta errada ou na branch errada. Volte para o diretório que contém o `docker-compose.yml` (`cd ..`) ou refaça o `git checkout` acima.

Alternativa, quando o arquivo está em outro diretório:

```bash
docker compose -f /caminho/para/Spring-Hotel/docker-compose.yml up -d --build
```

Serviços disponíveis:

| Serviço | URL |
|---|---|
| Gateway | http://localhost:8080 |
| Auth | http://localhost:8081 |
| Quartos | http://localhost:8082 |
| Reservas | http://localhost:8083 |
| MongoDB | `localhost:27017` |
| RabbitMQ | `localhost:5672` |
| Painel RabbitMQ | http://localhost:15672 (`guest`/`guest`) |

O login inicial é `admin@hotel.com` / `admin123`.

### Teste automático de todos os endpoints

Existem duas versões do mesmo teste. Use a que combina com o seu sistema:

```bash
# Linux, macOS ou Git Bash (requer curl e jq)
bash scripts/smoke-test.sh http://localhost:8080

# Qualquer sistema com Node.js 18+ (Windows, inclusive PowerShell)
node scripts/smoke-test.mjs http://localhost:8080
```

No **Windows**, prefira o script Node: ele não depende de WSL, `bash`, `curl` nem `jq`. Se você rodar `bash scripts/smoke-test.sh` no PowerShell e receber `execvpe(/bin/bash) failed: No such file or directory`, significa que o `bash` do Windows é o atalho do WSL e que o WSL não tem uma distribuição utilizável — use `node scripts/smoke-test.mjs` ou abra o **Git Bash**.

O teste cobre login, cookie, logout, usuários, quartos, disponibilidade, reservas, confirmação assíncrona, hóspedes, check-in/check-out, cancelamento, CORS, fallback, `401` e `403`.

O script falha com código de saída `1` e mensagem específica no primeiro problema encontrado, por exemplo:

```text
ERRO: Fallback deveria retornar 503, retornou 200
```

### Health checks

Com Node.js:

```powershell
foreach ($port in 8080,8081,8082,8083) {
  Write-Host "--- porta $port"
  Invoke-RestMethod "http://localhost:$port/actuator/health" | ConvertTo-Json
}
```

Com `curl` e `jq` (Linux, macOS, Git Bash):

```bash
for port in 8080 8081 8082 8083; do
  echo "--- porta $port"
  curl -s "http://localhost:$port/actuator/health" | jq .
done
```

### Logs e encerramento

```bash
# Todos os logs
docker compose logs -f

# Um serviço específico
docker compose logs -f gateway-service

# Parar sem apagar os dados
docker compose down

# Parar e apagar MongoDB/RabbitMQ locais
docker compose down -v
```

## 3. Rodar e testar o frontend

Em outro terminal:

```bash
cd front
cp .env.example .env
npm ci
npm run dev
```

Abra http://localhost:5173. O Vite encaminha `/api` para `http://localhost:8080`, então não é necessário configurar CORS nesse modo.

### Roteiro manual

1. Entre com `admin@hotel.com` / `admin123`.
2. Em **Administração**, cadastre um quarto, por exemplo:
   - número `101`;
   - tipo `CASAL`;
   - diária `200`;
   - capacidade `2`;
   - status `DISPONIVEL`.
3. Em **Quartos**, escolha check-in/check-out e clique em **Consultar livres**.
4. Clique em **Reservar neste período**.
5. Em **Reservas**, aguarde a reserva sair de `PENDENTE` para `CONFIRMADA`.
6. Clique em **Adicionar hóspede**, preencha nome e documento.
7. Faça **Check-in** e depois **Check-out**.
8. Recarregue a página: a sessão deve continuar pelo cookie HttpOnly.
9. Clique em **Sair**: o cookie é expirado e a tela de login volta.

Para testar o perfil de hóspede, cadastre uma conta nova pela tela de login. Esse perfil pode consultar quartos e gerenciar as próprias reservas, mas não pode criar quartos.

## 4. MongoDB

### MongoDB local do Docker

O `docker-compose.yml` já cria um MongoDB 7. Não é necessário configurar nada. Os bancos são criados automaticamente no primeiro uso:

| Serviço | URI local |
|---|---|
| Auth | `mongodb://mongo:27017/authdb` |
| Quartos | `mongodb://mongo:27017/roomdb` |
| Reservas | `mongodb://mongo:27017/reservationdb` |

Para inspecionar:

```bash
docker compose exec mongo mongosh
```

No `mongosh`:

```javascript
use authdb
show collections
db.users.find({}, { email: 1, name: 1, role: 1 }).pretty()

use roomdb
db.rooms.find().pretty()

use reservationdb
db.reservations.find().pretty()
```

### MongoDB Atlas para nuvem

1. Crie um cluster gratuito/de testes no Atlas.
2. Em **Database Access**, crie um usuário com senha forte.
3. Em **Network Access**, libere o acesso necessário. Para testes locais, prefira seu IP; para Render, siga as recomendações de rede do provedor. Evite `0.0.0.0/0` em produção.
4. Copie a connection string `mongodb+srv://...`.
5. Use um banco diferente para cada serviço:

```text
Auth:     mongodb+srv://USUARIO:SENHA@CLUSTER/authdb?retryWrites=true&w=majority
Quartos:  mongodb+srv://USUARIO:SENHA@CLUSTER/roomdb?retryWrites=true&w=majority
Reservas: mongodb+srv://USUARIO:SENHA@CLUSTER/reservationdb?retryWrites=true&w=majority
```

No Render, coloque cada URI na variável `MONGODB_URI` do respectivo serviço. Para usar Atlas no Docker local, substitua os três valores de `MONGODB_URI` no `docker-compose.yml`.

> O Atlas guarda os dados, mas as reservas também dependem do RabbitMQ. Para um ambiente de nuvem, configure um RabbitMQ acessível, como CloudAMQP. No CloudAMQP, normalmente use porta `5671`, SSL ligado e o vhost informado pelo provedor.

## 5. Vercel

### Opção A: integração nativa da Vercel

1. Na Vercel, clique em **Add New → Project** e importe o repositório.
2. Configure:
   - **Root Directory**: `front`;
   - **Framework Preset**: Vite;
   - **Build Command**: `npm run build`;
   - **Output Directory**: `dist`.
3. Em `front/vercel.json`, troque o destino do rewrite pela URL real do gateway:

```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://SEU-GATEWAY.onrender.com/:path*"
    }
  ]
}
```

4. Em **Settings → Environment Variables**, configure para Production:

```text
VITE_API_BASE_URLS=/api,https://SEU-GATEWAY.onrender.com
```

A primeira URL usa o rewrite same-origin; a segunda é o fallback direto.

5. Faça o deploy.
6. No Render, configure `APP_CORS_ALLOWED_ORIGINS` com o domínio exato da Vercel:

```text
https://SEU-PROJETO.vercel.app,http://localhost:5173
```

7. Redeploye o gateway e teste login e refresh da página.

### Opção B: GitHub Actions

O workflow `Deploy` já possui o job `vercel`. Cadastre os secrets e variables descritos em `docs/DEPLOY.md`. O job usa `RENDER_GATEWAY_URL` para gerar o rewrite antes de publicar.

**Escolha uma opção de deploy do frontend.** Se a integração nativa e o GitHub Actions estiverem ativos ao mesmo tempo, os dois podem publicar o mesmo projeto.

### Conferir o cookie no navegador

1. Abra as ferramentas de desenvolvedor.
2. Vá em **Application/Storage → Cookies**.
3. Após o login, confira `hotel_auth`:
   - `HttpOnly`;
   - `Secure` em produção;
   - `SameSite=None` em produção;
   - `Path=/`.
4. Recarregue a página: `GET /auth/me` deve retornar o usuário.

## 6. Render: o gratuito cobre?

**Para o `render.yaml` atual, não.**

- O gateway é um `web` com `plan: free`.
- Auth, quartos e reservas são `pserv` (private services), que **não oferecem plano gratuito**.
- Serviços gratuitos têm 750 horas por workspace/mês, podem hibernar após inatividade e não podem receber tráfego da rede privada.
- Quatro serviços sempre ligados ultrapassariam as 750 horas mensais.

Não basta trocar `pserv` por `web` gratuito: os backends ficariam públicos e poderiam ser chamados sem passar pela autorização do gateway. Para estudo, o caminho gratuito mais fiel é rodar tudo com Docker localmente e usar Atlas/Vercel para os testes de nuvem. Para produção no Render, mantenha os backends privados e use planos pagos.

## 7. Problemas comuns

| Sintoma | O que fazer |
|---|---|
| `no configuration file provided: not found` | Você não está na pasta que contém o `docker-compose.yml`, ou está na `main`, que ainda não tem esse arquivo. Rode `pwd`, `git branch --show-current` e `ls docker-compose.yml`; se necessário, `git checkout arena/af99bce0-spring-hotel` |
| `execvpe(/bin/bash) failed: No such file or directory` | O `bash` do Windows é o atalho do WSL e não há distribuição utilizável. Use `node scripts/smoke-test.mjs http://localhost:8080` ou o Git Bash |
| `jq: command not found` | Instale o `jq` ou use o script Node, que não tem dependências externas |
| `docker compose up` não fica saudável | Rode `docker compose ps` e `docker compose logs --no-color` |
| Login retorna `401` | Confira admin/senha e se `JWT_SECRET` é igual no auth e gateway |
| `/auth/me` retorna `401` após login | Confira cookie, CORS com credenciais e o rewrite `/api` |
| Reserva fica `PENDENTE` | Veja logs de room/reservation e a conexão com RabbitMQ |
| Erro de conexão MongoDB | Revise URI, usuário, senha, nome do banco e Network Access |
| CORS bloqueado na Vercel | Inclua a URL exata da Vercel em `APP_CORS_ALLOWED_ORIGINS` |
| Porta ocupada | Pare o processo local ou altere o mapeamento no `docker-compose.yml` |

## 8. Windows

O Docker Desktop e o `docker compose` funcionam no PowerShell normalmente. As diferenças aparecem em comandos de shell:

| Situação | Linux/macOS | Windows PowerShell |
|---|---|---|
| Teste de fumaça | `bash scripts/smoke-test.sh` | `node scripts/smoke-test.mjs` |
| Health com `curl \| jq` | funciona | use `Invoke-RestMethod` |
| `mktemp`, `seq`, `date -d` | funcionam | não existem; use o script Node |
| Caminho em volume Docker | `$(pwd)` | `${PWD}` |

Para rodar o teste antigo mesmo no Windows, use o Git Bash (instalado com o Git for Windows) e instale o `jq`, ou execute o teste dentro de um container:

```powershell
docker run --rm -v "${PWD}:/work" -w /work alpine:3.20 sh -c "apk add --no-cache bash curl jq && bash scripts/smoke-test.sh http://host.docker.internal:8080"
```

`host.docker.internal` é necessário porque, no Docker Desktop, `localhost` dentro do container é o próprio container.
