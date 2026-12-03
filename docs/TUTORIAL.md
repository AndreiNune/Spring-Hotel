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
| Painel RabbitMQ | http://localhost:15672 (credenciais definidas no `docker-compose.yml`) |

O administrador inicial é criado no primeiro start do `auth-service` a partir de `APP_ADMIN_EMAIL` e `APP_ADMIN_PASSWORD`. O `docker-compose.yml` traz um valor padrão **apenas para desenvolvimento local** — em qualquer ambiente publicado, defina uma senha própria.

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

### Saída do `npm run dev`

O terminal mostra algo como:

```text
VITE v6.4.6  ready in 812 ms

➜  Local:   http://localhost:5173/
➜  Network: http://0.0.0.0:5173/
```

Isso é o esperado: **Vite** é o servidor de desenvolvimento e o empacotador do frontend React. Ele compila os `.jsx` sob demanda, faz o proxy de `/api` para o gateway e habilita recarga automática. As referências a Vite no console do navegador (`[vite] connected.`) são o canal de hot reload, não um erro.

Em produção o Vite não aparece: `npm run build` gera `dist/` com HTML, CSS e JS estáticos, publicados na Vercel.

### Resultado da reserva e motivos de recusa

Ao confirmar uma reserva, o frontend aguarda a resposta do room-service e mostra um **modal** com o desfecho:

- **Reserva concluída**: quarto, período, total e número da reserva;
- **Reserva recusada**: o mesmo resumo mais o **motivo** devolvido pelo room-service;
- **Reserva em processamento**: quando o quarto demora mais que ~12 s para responder.

Motivos possíveis, exibidos no modal e na lista de reservas:

| Motivo | Quando acontece | Como resolver |
|---|---|---|
| O quarto ja possui reserva nesse periodo | as datas se cruzam com outra reserva confirmada | escolha outras datas ou outro quarto |
| O quarto esta em manutencao | status `MANUTENCAO` | altere o status em **Administração** |
| Quarto nao encontrado | quarto removido entre a consulta e a reserva | recarregue a lista de quartos |
| Periodo invalido | check-out anterior ou igual ao check-in | corrija as datas |
| Quarto recebeu reservas simultaneas... | disputa de lock otimista esgotou as tentativas | repita a reserva |

A tela **Quartos** também ajuda a evitar a recusa: mostra os períodos já reservados de cada quarto e desabilita o botão quando as datas escolhidas se sobrepõem.

### Acompanhantes e documento (LGPD)

O **documento** é a identificação do hóspede que vai ocupar o quarto (CPF, RG ou passaporte), em texto livre, sem validação de dígito.

- quem pode cadastrar/remover acompanhantes: **somente a equipe** (`ADMIN`/`RECEPCIONISTA`). O hóspede vê a lista da própria reserva, mas não inclui nem remove ninguém — o gateway barra `POST/DELETE /reservations/{id}/guests` com `403` para o perfil `HOSPEDE`;
- só é permitido em reservas `CONFIRMADA` ou `CHECKIN`;
- limite de acompanhantes = capacidade do quarto; documento repetido na mesma reserva é recusado;
- **privacidade**: para quem não é da equipe, o documento volta **mascarado** (`123.456.789-00` → `***.***.***-00`). A equipe vê o valor completo.

```bash
# equipe (ADMIN ou RECEPCIONISTA) adicionando um acompanhante
curl -X POST http://localhost:8080/reservations/ID/guests \
  -H "Authorization: Bearer TOKEN_DA_EQUIPE" \
  -H "Content-Type: application/json" \
  -d '{"name":"Maria Souza","document":"123.456.789-00"}'

# hóspede tentando o mesmo: 403
curl -i -X POST http://localhost:8080/reservations/ID/guests \
  -H "Authorization: Bearer TOKEN_DO_HOSPEDE" \
  -H "Content-Type: application/json" \
  -d '{"name":"Maria Souza","document":"123.456.789-00"}'
```

### Filtros da página de reservas

Tudo fica em `/reservas`, com um filtro por vez:

| Filtro | Mostra | Quem vê |
|---|---|---|
| **Minhas reservas** | reservas criadas pelo usuário logado | todos |
| **Todas** | todas as reservas do hotel | `ADMIN`/`RECEPCIONISTA` |
| **Canceladas** | status `CANCELADA` | todos (hóspede vê as próprias) |
| **Check-in** | status `CHECKIN` | todos (hóspede vê as próprias) |
| **Check-out** | status `CHECKOUT` | todos (hóspede vê as próprias) |

O padrão é **Todas** para a equipe e **Minhas reservas** para o hóspede. Ao chegar pelo botão *Reservar neste período*, o filtro continua ativo e a lista é reduzida ao quarto escolhido.

Links antigos para `/canceladas` redirecionam para `/reservas?filtro=cancelled`.

### Quartos para o administrador

Para `ADMIN`, `/quartos` deixa de ser a tela de reserva e passa a ser a visão de inventário:

- todos os quartos cadastrados, com ocupação (`Livre`, `Reservado (n)`, `Ocupado agora`, `Manutenção`);
- períodos já reservados em cada quarto;
- botão **Ver histórico**, que abre um modal com todas as reservas daquele quarto, das mais recentes para as mais antigas, com status, quem reservou, total, quantidade de hóspedes e motivo de recusa.

O botão de reservar aparece apenas para hóspede e recepção; o histórico é exclusivo do `ADMIN`.

### De quem é a reserva

O dono da reserva é **quem fez a reserva** (`userId` gravado na criação), não o quarto nem o perfil que estiver logado depois:

- o hóspede vê apenas as reservas que ele criou, incluindo as canceladas e as recusadas;
- a equipe (`ADMIN`/`RECEPCIONISTA`) começa em **Minhas reservas**, com as reservas que ela mesma fez, e pode alternar para **Todas**;
- no modo **Todas**, cada cartão mostra `Reservada por:` com o nome do hóspede. O `ADMIN` consulta `/auth/users`; para os outros perfis aparece o final do id.

### Páginas do frontend (React + React Router)

| Rota | Conteúdo | Quem acessa |
|---|---|---|
| `/login` | entrada e cadastro de hóspede | visitantes |
| `/quartos` | lista de quartos, filtro de datas e botão **Reservar neste período** | todos autenticados |
| `/reservas` | minhas reservas (feitas ou canceladas por mim); a equipe alterna para **Todas** | todos autenticados |
| `/reservas?quarto=<id>&checkIn=...&checkOut=...` | somente as reservas daquele quarto + painel para confirmar a reserva | todos autenticados |
| `/admin` | cadastro e remoção de quartos | apenas `ADMIN` |

O link **Administração** só aparece para `ADMIN`; para hóspede e recepção a rota nem é montada, e o acesso direto pela URL redireciona para `/quartos`.

### Roteiro manual como administrador

1. Entre com as credenciais de administrador definidas em `APP_ADMIN_EMAIL` / `APP_ADMIN_PASSWORD`.
2. Em **Administração**, cadastre um quarto, por exemplo:
   - número `101`;
   - tipo `CASAL`;
   - diária `200`;
   - capacidade `2`;
   - status `DISPONIVEL`.
3. Em **Quartos** (visão de inventário do admin), confira a ocupação e use **Ver histórico** para ver as reservas do quarto.
4. Clique em **Reservar neste período**: a aplicação abre `/reservas` filtrada pelo quarto escolhido, com o painel **Confirmar reserva**.
5. Confirme. A reserva nasce `PENDENTE` e vira `CONFIRMADA` em segundos.
6. Na própria página do quarto, use **Adicionar hóspede**, preencha nome e documento.
7. Faça **Check-in** e depois **Check-out**.
8. Recarregue a página: a sessão continua pelo cookie HttpOnly.
9. Clique em **Sair**: o cookie é expirado e a tela de login volta.

Na lista de reservas, a coluna **Quarto** mostra o número do quarto (por exemplo `101`). Se o quarto tiver sido removido, aparece um atalho `#` com o final do identificador.

### Roteiro manual como hóspede

1. Na tela de login, use a aba **Cadastrar** e crie uma conta (o perfil é sempre `HOSPEDE`).
2. Entre com a conta criada.
3. Confirme que **não existe** o link **Administração** no topo.
4. Em **Quartos**, escolha as datas, consulte os livres e clique em **Reservar neste período**.
5. A página abre somente com as reservas **desse quarto** para o seu usuário; clique em **Confirmar reserva**.
6. A reserva passa para `CONFIRMADA` e você pode cancelá-la enquanto estiver `PENDENTE` ou `CONFIRMADA`.

Hóspede não faz check-in, check-out nem cadastra hóspedes: essas ações são de `ADMIN`/`RECEPCIONISTA` e continuam bloqueadas pela API.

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

### Ver usuários cadastrados

Pela API (precisa de um token de `ADMIN`):

```bash
TOKEN=$(curl -s -X POST http://localhost:8080/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"SEU_ADMIN_EMAIL","password":"SUA_SENHA"}' | jq -r .token)

curl -s http://localhost:8080/auth/users -H "Authorization: Bearer $TOKEN" \
  | jq -r '.[] | "\(.role)\t\(.email)\t\(.name)"'
```

Direto no banco (funciona mesmo sem subir a API):

```bash
docker compose exec mongo mongosh authdb --eval \
  'db.users.find({}, {_id:0, name:1, email:1, role:1}).toArray()'
```

Ou no shell interativo:

```javascript
use authdb
db.users.find({}, { name: 1, email: 1, role: 1 }).pretty()
```

> `GET /auth/users` é restrito a `ADMIN`; hóspede recebe `403`.

### O que é o MongoDB Atlas

Atlas é o **MongoDB gerenciado na nuvem**, da própria MongoDB. Em vez de instalar e manter o banco numa máquina, você cria um cluster e recebe uma URI pronta (`mongodb+srv://...`). O Atlas cuida de backup, monitoramento, atualizações, réplicas e disponibilidade.

Neste projeto ele substitui apenas o container `mongo` do `docker-compose.yml`; os três services continuam iguais, cada um apontando `MONGODB_URI` para um banco diferente (`authdb`, `roomdb`, `reservationdb`).

### Como criar um cluster de testes (gratuito)

1. Crie a conta em <https://www.mongodb.com/cloud/atlas/register>.
2. **Create** → escolha **M0** (o plano gratuito de testes). O M0 é compartilhado, tem limite de armazenamento e é suficiente para desenvolvimento, demonstração e portfólio.
3. Escolha o provedor e a região mais próxima dos seus serviços no Render (ex.: AWS `sa-east-1` para São Paulo).
4. Em **Database Access**, crie um usuário de banco com senha forte. Esse usuário é diferente do login do site do Atlas.
5. Em **Network Access**, adicione os IPs que vão acessar:
   - `Meu IP` para testes locais;
   - os IPs de saída do Render para os serviços em nuvem. Serviços web do Render saem por IPs dinâmicos; para testes você pode usar `0.0.0.0/0` temporariamente e **remover depois**. Em produção, prefira conexões privadas/peering ou um plano com IP fixo.
6. Clique em **Connect → Drivers** e copie a string:

```text
mongodb+srv://USUARIO:SENHA@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
```

7. Acrescente o nome do banco de cada serviço antes do `?`:

```text
Auth:     mongodb+srv://USUARIO:SENHA@cluster0.xxxxx.mongodb.net/authdb?retryWrites=true&w=majority
Quartos:  mongodb+srv://USUARIO:SENHA@cluster0.xxxxx.mongodb.net/roomdb?retryWrites=true&w=majority
Reservas: mongodb+srv://USUARIO:SENHA@cluster0.xxxxx.mongodb.net/reservationdb?retryWrites=true&w=majority
```

8. Teste a conexão antes de configurar o Render:

```bash
# com o mongosh instalado
mongosh "mongodb+srv://USUARIO:SENHA@cluster0.xxxxx.mongodb.net/authdb"

# ou via Docker, sem instalar nada
docker run --rm -it mongo:7 mongosh "mongodb+srv://USUARIO:SENHA@cluster0.xxxxx.mongodb.net/authdb"
```

Dentro do shell:

```javascript
db.users.countDocuments()
```

9. No Render, coloque cada URI na variável `MONGODB_URI` do respectivo serviço. Para usar Atlas no Docker local, substitua os três valores de `MONGODB_URI` no `docker-compose.yml` (ou crie um `docker-compose.override.yml`).

> Se a senha tiver caracteres como `@`, `:`, `/` ou `#`, use a versão codificada (`%40`, `%3A`, `%2F`, `%23`) ou escolha uma senha só com letras e números.
>
> O Atlas guarda os dados, mas as reservas também dependem do RabbitMQ. Para um ambiente de nuvem, configure um RabbitMQ acessível, como CloudAMQP. No CloudAMQP, normalmente use porta `5671`, SSL ligado e o vhost informado pelo provedor.

### Alternativa gratuita: Atlas + backend local

Se o objetivo é só estudar, o caminho mais econômico é manter o backend em Docker na sua máquina e usar o Atlas apenas como banco. Nesse caso, troque as três URIs:

```yaml
# docker-compose.override.yml
services:
  auth-service:
    environment:
      MONGODB_URI: mongodb+srv://USUARIO:SENHA@cluster0.xxxxx.mongodb.net/authdb?retryWrites=true&w=majority
  room-service:
    environment:
      MONGODB_URI: mongodb+srv://USUARIO:SENHA@cluster0.xxxxx.mongodb.net/roomdb?retryWrites=true&w=majority
  reservation-service:
    environment:
      MONGODB_URI: mongodb+srv://USUARIO:SENHA@cluster0.xxxxx.mongodb.net/reservationdb?retryWrites=true&w=majority
```

Depois: `docker compose up -d --build`. O Docker Compose aplica o override automaticamente.

## 5. Vercel

> Todas as variáveis do backend e do frontend, com padrão e origem de cada valor: [docs/ENV.md](ENV.md).

### Se a pasta `front` não aparecer em Root Directory

A Vercel lista os diretórios da **branch de produção** do projeto, que por padrão é `main`. Nesta branch de trabalho a pasta `front` ainda não existe na `main` — o conteúdo está em `arena/af99bce0-spring-hotel`. Por isso o seletor aparece vazio ou sem `front`.

Como resolver, em ordem de preferência:

1. **Ajustar a branch do projeto**: em **Settings → Git → Production Branch**, selecione `arena/af99bce0-spring-hotel`; depois recarregue a página de importação/settings.
2. **Mesclar na `main`**: quando o trabalho for aprovado, o merge faz `front` existir na branch padrão e nada mais precisa ser ajustado.
3. **Digitar o caminho**: o campo **Root Directory** é pesquisável e aceita `front` digitado, mesmo que não esteja na lista.

Se a Vercel mostrar `front` como submódulo ou não listar nada, confirme que a branch escolhida é a que contém `front/package.json`:

```bash
git ls-tree --name-only origin/arena/af99bce0-spring-hotel | grep front
```

### Opção A: integração nativa da Vercel

1. Na Vercel, clique em **Add New → Project** e importe o repositório.
2. Preencha exatamente assim:

| Campo | Valor |
|---|---|
| **Project Name** | `spring-hotel` (qualquer nome) |
| **Framework Preset** | `Vite` |
| **Root Directory** | `front` (veja o aviso acima se não aparecer) |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |
| **Install Command** | `npm ci` |
| **Environment Variables** | `VITE_API_BASE_URLS` = `/api,https://SEU-GATEWAY.onrender.com` |

`/api` é o caminho same-origin que passa pelo rewrite; a segunda URL é o fallback direto (precisa estar em `APP_CORS_ALLOWED_ORIGINS` no gateway). Se preferir não usar fallback, deixe apenas `VITE_API_BASE_URLS=/api`.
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

### Se o cadastro (ou login) der 403

`403 Invalid CORS request` = a origem do site não está liberada no gateway. O navegador envia `Origin` em `POST`, então login, cadastro e reserva falham — enquanto as telas abrem normalmente, porque `GET` não manda esse cabeçalho.

No Docker local:

```powershell
$env:APP_CORS_ALLOWED_ORIGINS="https://SEU-PROJETO.vercel.app,https://*.vercel.app,http://localhost:5173"
docker compose up -d gateway-service
```

Para confirmar a causa antes de mudar nada:

```powershell
curl.exe -i -X POST http://localhost:8080/auth/register -H "Origin: https://outro-site.com" -H "Content-Type: application/json" -d "{}"
# resposta 403 com corpo "Invalid CORS request" confirma o filtro de CORS
```

### Se o cadastro (ou login) der 404

Quase sempre significa que o frontend está no ar, mas **não existe backend atrás do `/api`**. O sintoma é um `404` na chamada `POST /api/auth/register`.

Rode o diagnóstico apontando para o site publicado:

```bash
node scripts/check-deploy.mjs https://SEU-PROJETO.vercel.app
```

Causas, na ordem em que aparecem:

| Sintoma do script | Causa | Correção |
|---|---|---|
| `Actuator responde JSON` falha com 404 | `front/vercel.json` aponta para um backend que não existe (placeholder `hotel-gateway.onrender.com`) | troque o destino do rewrite pela URL real e faça **Redeploy** |
| `Pagina inicial` falha | projeto/domínio errado na Vercel | confirme o domínio em **Settings → Domains** |
| `Rota /quartos` falha | `vercel.json` não está sendo lido | **Root Directory** precisa ser `Front`/`front` |
| `register` 404 com `Actuator` OK | gateway sem `AUTH_SERVICE_HOST` correto | ajuste a variável no gateway |
| 502/503/504 | backend hibernando (plano gratuito) | aguarde ~1 minuto e repita |

Para conferir o backend isoladamente:

```bash
node scripts/check-deploy.mjs https://SEU-BACKEND.onrender.com --backend
curl -s https://SEU-BACKEND.onrender.com/actuator/health
```

Lembrete do caminho sem cartão: com o túnel do Cloudflare, a URL muda a cada execução — se o deploy foi feito ontem, o `vercel.json` ainda aponta para um endereço morto.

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
| `front` não aparece em **Root Directory** na Vercel | A branch de produção do projeto é `main`, que ainda não tem `front`. Troque em **Settings → Git → Production Branch** ou digite `front` no campo |
| Página da Vercel retorna 404 ao recarregar `/quartos` | Falta o fallback de SPA no `front/vercel.json`; ele já existe com `"/(.*)" → "/index.html"` |
| Reserva mostra `#a1b2c3` no lugar do número | O quarto foi removido e não está mais na listagem; o front mostra o final do id como fallback |
| Reserva sai como `RECUSADA` | Veja o motivo no modal ou no cartão da reserva. Os casos comuns são datas sobrepostas, quarto em manutenção e período inválido |
| Terminal do `npm run dev` mostra `VITE` | É o servidor de desenvolvimento do Vite; comportamento esperado |
| `docker compose up` não fica saudável | Rode `docker compose ps` e `docker compose logs --no-color` |
| Login retorna `401` | Confira admin/senha e se `JWT_SECRET` é igual no auth e gateway |
| `/auth/me` retorna `401` após login | Confira cookie, CORS com credenciais e o rewrite `/api` |
| Reserva fica `PENDENTE` | Veja logs de room/reservation e a conexão com RabbitMQ |
| Erro de conexão MongoDB | Revise URI, usuário, senha, nome do banco e Network Access |
| CORS bloqueado na Vercel | Inclua a URL exata da Vercel em `APP_CORS_ALLOWED_ORIGINS` |
| Porta ocupada | Pare o processo local ou altere o mapeamento no `docker-compose.yml` |

## 8. Demo de um dia sem cartão

Três fatos importantes antes de escolher o caminho:

1. O Render **não cobra** por web services no plano `free`, mas em algumas contas ele pede um cartão apenas para verificação de identidade (uma autorização de US$ 1, cancelada em seguida). Não existe contorno oficial — se a conta for marcada, o serviço não é criado sem o cartão.
2. Mesmo passando por isso, o `render.yaml` usa **serviços privados** (`pserv`) para auth, quartos e reservas, e eles **não têm plano gratuito**. Só o gateway é free.
3. A Vercel não precisa de cartão para projetos de hobby.

Para uma demonstração de um dia, o caminho mais barato é rodar o backend na sua máquina e expor por um túnel:

```bash
# 1. backend completo local
docker compose up -d --build

# 2. túnel público sem conta e sem cartão (Cloudflare quick tunnel)
cloudflared tunnel --url http://localhost:8080
# copie a URL gerada, algo como https://algum-nome-aleatorio.trycloudflare.com
```

O `cloudflared` precisa estar instalado. No **Windows**, se aparecer
`'cloudflared' não é reconhecido...`, escolha uma das opções:

```powershell
# opção 1 - winget (depois feche e reabra o PowerShell)
winget install --id Cloudflare.cloudflared

# opção 2 - executavel portatil, sem instalar
curl.exe -L -o cloudflared.exe https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
.\cloudflared.exe tunnel --url http://localhost:8080

# opção 3 - pelo proprio Docker, sem instalar nada no Windows
docker run --rm -it cloudflare/cloudflared:latest tunnel --url http://host.docker.internal:8080
```

No PowerShell, use `curl.exe` (com `.exe`): `curl` sozinho é um alias para `Invoke-WebRequest` e não aceita `-L -o`.

Alternativa sem Cloudflare, usando o cliente SSH nativo do Windows 10/11:

```powershell
ssh -R 80:localhost:8080 nokey@localhost.run
```

O terminal imprime a URL pública (`https://xxxx.lhr.life`). A sessão fica aberta enquanto o comando estiver rodando.

No `front/vercel.json`, aponte o rewrite para essa URL:

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://algum-nome-aleatorio.trycloudflare.com/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

Na Vercel, defina `VITE_API_BASE_URLS=/api` e faça **Redeploy**. Como o navegador fala apenas com a Vercel (same-origin) e a Vercel encaminha para o túnel, cookie e CORS funcionam sem configuração extra.

Cuidados da demo:

- a URL do quick tunnel muda a cada execução: atualize `vercel.json` e faça redeploy;
- mantenha o computador ligado com o `docker compose` rodando;
- se usar o fallback direto (`VITE_API_BASE_URLS=/api,https://tunel...`), a origem da Vercel precisa estar em `APP_CORS_ALLOWED_ORIGINS`.

Alternativas sem cartão: **GitHub Codespaces** (roda `docker compose` e encaminha a porta publicamente) ou **Railway** (crédito inicial de US$ 5).

## 9. Testar em outra máquina (sem Render)

Três caminhos, do mais simples ao mais independente.

### 9.0 O que é um túnel e por que precisamos dele

O backend inteiro (gateway, três serviços, MongoDB e RabbitMQ) roda dentro do Docker **na sua máquina** e escuta em `localhost:8080`. A Vercel está na internet e não tem como alcançar um `localhost` — esse endereço, para ela, é a própria máquina dela.

Abrir a porta no roteador resolveria, mas exige IP fixo, redirecionamento de porta, lidar com o NAT do provedor e expor a máquina. O túnel faz o contrário: **um processo dentro da sua máquina abre uma conexão de saída** para o servidor do provedor (Cloudflare). Essa conexão fica aberta e multiplexada. Quando alguém acessa a URL pública, o provedor entrega a requisição por dentro dessa conexão já existente — não é uma conexão entrante na sua rede.

```
navegador
   └─ HTTPS ─> Vercel (rewrite /api)
                 └─ HTTPS ─> borda do Cloudflare
                               └─ conexão já aberta (saída da sua máquina)
                                    └─ cloudflared.exe
                                         └─ http://localhost:8080 (gateway)
                                              ├─ auth-service    → MongoDB
                                              ├─ room-service    → RabbitMQ
                                              └─ reservation-service
```

Consequências práticas:

- não precisa abrir porta no roteador nem ter IP fixo;
- a URL é **HTTPS de verdade**, então cookie `Secure` e `SameSite=None` funcionam;
- a URL pública existe **só enquanto o processo está rodando** — fechou o terminal, acabou;
- quem tem a URL alcança a porta 8080; a proteção continua sendo o JWT e as regras de perfil do gateway.

### 9.1 Pela internet, com túnel (recomendado)

O backend roda na sua máquina, o frontend na Vercel, e o outro computador só abre o link da Vercel.

Se o `cloudflared` falhar com `Failed to initialize DNS local resolver`, tente nesta ordem:

```powershell
# 1. forca HTTP/2 em vez de QUIC (contorna bloqueio de UDP 53/7844)
cloudflared tunnel --url http://localhost:8080 --protocol http2

# 2. força IPv4 no edge
cloudflared tunnel --url http://localhost:8080 --protocol http2 --edge-ip-version 4

# 3. pelo Docker, que usa o resolver do próprio container
docker run --rm -it cloudflare/cloudflared:latest tunnel --url http://host.docker.internal:8080 --protocol http2
```

Diagnóstico do erro `Failed to initialize DNS local resolver`:

- o *precheck* usar o DNS do Windows e passar, mas o túnel usa um **resolver interno próprio** — por isso a falha aparece só na hora de abrir;
- se a linha `Registered tunnel connection ... ip=2606:...` mostrar um endereço IPv6, o problema é IPv6 quebrado na rede: force IPv4 com `--edge-ip-version 4`;
- VPN, Cloudflare WARP e antivírus com filtro de rede também derrubam esse resolver (desligue e teste);
- `localhost.run` e `localtunnel` usam o DNS do sistema, então funcionam onde o `cloudflared` falha.

Se continuar falhando (VPN, antivírus ou DNS corporativo bloqueando UDP):

```powershell
# alternativa 1 - SSH nativo do Windows, só usa TCP 22
ssh -R 80:localhost:8080 nokey@localhost.run

# alternativa 2 - localtunnel pelo npm
npx localtunnel --port 8080
```

O `localtunnel` mostra uma página pedindo "tunnel password". Ela quer o **IPv4 público** da máquina que abriu o túnel (`curl.exe ifconfig.me`) — o campo vem preenchido com IPv6 e por isso aparece "endpoint IP is not correct". Digite o IPv4 mostrado em "This tunnel is hosted by".

> Atenção: essa página de aviso **quebra o rewrite da Vercel**, porque a Vercel recebe HTML em vez de JSON. O `localtunnel` serve para abrir o backend direto no navegador, não para o frontend publicado. Para o frontend na Vercel, use `cloudflared` ou `localhost.run`, que não têm interstitial.

### 9.1.1 Servir o frontend sem o Vite

O Vite só é necessário para desenvolver e para gerar o build. Depois de `npm run build`, a pasta `front/dist` é um site estático e pode ser servida por qualquer coisa.

**Opção 1 — Vite em modo preview** (continua precisando de Node, mas não é o servidor de desenvolvimento):

```powershell
cd front
npm run build
npm run preview -- --host 0.0.0.0 --port 4173
```

**Opção 2 — contêiner nginx, sem Node na máquina alvo** (o `front/nginx.conf` já faz o fallback da SPA e repassa `/api` para o gateway):

```powershell
cd front
npm run build          # rode uma vez na máquina que tiver Node
docker run --rm -p 8081:80 `
  -v "${PWD}/dist:/usr/share/nginx/html:ro" `
  -v "${PWD}/nginx.conf:/etc/nginx/conf.d/default.conf:ro" `
  --add-host=host.docker.internal:host-gateway nginx:alpine
# abra http://localhost:8081
```

**Opção 3 — baixar o build pronto do GitHub Actions** (não precisa de Node nem de npm na máquina):

1. GitHub → aba **Actions** → run mais recente do workflow **CI** → seção **Artifacts**;
2. baixe `frontend-dist` (zip) e extraia. A pasta extraída é o conteúdo de `front/dist`;
3. rode o nginx apontando para ela:

```powershell
docker run --rm -p 8081:80 `
  -v "CAMINHO_DA_PASTA_EXTRAIDA:/usr/share/nginx/html:ro" `
  -v "CAMINHO_DO_PROJETO/front/nginx.conf:/etc/nginx/conf.d/default.conf:ro" `
  --add-host=host.docker.internal:host-gateway nginx:alpine
```

**Opção 4 — não rodar frontend local nenhum:** use o site publicado na Vercel apontando o `/api` para o backend local via túnel.

Em qualquer opção, o frontend e a API devem parecer **a mesma origem** (proxy no nginx, no Vite ou rewrite na Vercel). Se o navegador chamar `http://IP:8080` direto de uma página em `http://IP:4173`, o cookie `SameSite=Lax` deixa de ser enviado e a sessão só funciona pelo token Bearer.

### 9.2 Pela rede local (sem internet)

Serve quando o outro computador está no mesmo Wi-Fi/roteador.

```powershell
# 1. descubra o IPv4 da sua máquina
ipconfig          # ex.: 192.168.0.10

# 2. libere a origem do front no gateway e suba o backend
$env:APP_CORS_ALLOWED_ORIGINS="http://192.168.0.10:4173"
docker compose up -d --build

# 3. gere o build do front apontando para a API na rede
cd front
"VITE_API_BASE_URLS=http://192.168.0.10:8080" | Out-File -Encoding ascii .env.local
npm ci
npm run build
npm run preview -- --host 0.0.0.0 --port 4173
```

No outro computador, abra `http://192.168.0.10:4173`. Se o Windows perguntar, permita o acesso na rede privada no firewall.

### 9.3 Tudo público, sem túnel

Publicar o backend no Render ou em outra nuvem e o frontend na Vercel. É o caminho de produção descrito nas seções 5 e 6, mas depende de cartão (verificação de conta) e de serviços pagos para os três serviços privados.

## 9. Como testar o deploy

Teste em camadas, da mais barata para a mais cara.

### 8.1 Local (antes de qualquer push)

```bash
docker compose up -d --build
node scripts/smoke-test.mjs http://localhost:8080
```

### 8.2 CI (o mesmo teste, no GitHub)

O workflow `CI` roda Maven, build do frontend, sobe o Docker Compose e executa os dois testes de fumaça. Para disparar sem push:

```bash
gh workflow run CI --ref arena/af99bce0-spring-hotel
gh run watch
```

### 8.3 Serviços no Render

```bash
# health de cada serviço público
curl -s https://SEU-GATEWAY.onrender.com/actuator/health

# o teste completo contra a API publicada
node scripts/smoke-test.mjs https://SEU-GATEWAY.onrender.com
```

O teste de fumaça valida o CORS com credenciais usando `http://localhost:5173`. Em produção, informe a origem real:

```bash
SMOKE_ORIGIN=https://SEU-PROJETO.vercel.app node scripts/smoke-test.mjs https://SEU-GATEWAY.onrender.com
```

Para isso `APP_CORS_ALLOWED_ORIGINS` no gateway precisa conter essa mesma origem.

> O plano gratuito do Render hiberna: a primeira chamada pode demorar. O script espera até 3 minutos pelo health.

### 8.4 Frontend na Vercel

1. Abra a URL publicada e faça login.
2. Recarregue a página: a sessão deve continuar (cookie HttpOnly via rewrite `/api`).
3. Reserve um quarto e confirme o modal de resultado.
4. Abra **DevTools → Network**: as chamadas devem ir para `/api/...` no mesmo domínio, com `200/201/202`.
5. Abra **Application → Cookies**: `hotel_auth` com `HttpOnly`, `Secure` e `SameSite=None`.

### 8.5 Checklist de aceite

| Item | Como verificar |
|---|---|
| API no ar | `GET /actuator/health` → `{"status":"UP"}` |
| Segurança | `GET /rooms` sem token → `401`; `POST /rooms` como hóspede → `403` |
| Reserva assíncrona | reserva nasce `PENDENTE` e vira `CONFIRMADA` |
| Recusa explicada | reserva duplicada vira `RECUSADA` com `rejectionReason` |
| Cookie | login grava `hotel_auth`; logout expira |
| CORS | preflight de `OPTIONS /rooms` com a origem do front |
| Frontend | refresh em `/reservas` e `/canceladas` não dá 404 |

## 10. Como testar o RabbitMQ

Troca de mensagens do sistema:

| Exchange | Routing key | Fila | Consumidor |
|---|---|---|---|
| `hotel.events` | `reservation.requested` | `room.reservation.requested` | room-service |
| `hotel.events` | `reservation.cancelled` | `room.reservation.cancelled` | room-service |
| `hotel.events` | `reservation.checkedin` | `room.reservation.checkedin` | room-service |
| `hotel.events` | `reservation.checkedout` | `room.reservation.checkedout` | room-service |
| `hotel.events` | `room.result` | `reservation.room.result` | reservation-service |

### 9.1 Painel de gerenciamento (a página que mostra o Rabbit funcionando)

<http://localhost:15672> — credenciais definidas em `RABBITMQ_USERNAME` / `RABBITMQ_PASSWORD` (no Docker local, os valores do `docker-compose.yml`). Sobe junto com o `docker compose` (imagem `rabbitmq:3-management-alpine`).

O que olhar em cada aba:

| Aba | O que prova |
|---|---|
| **Overview** | gráfico de mensagens publicadas/entregues em tempo real e lista de nós |
| **Connections** | uma conexão por serviço conectado (`room-service`, `reservation-service`) |
| **Channels** | canais abertos nessas conexões |
| **Exchanges** | exchange `hotel.events` do tipo `topic` e a taxa de publicação |
| **Queues and Streams** | as cinco filas, com `Consumers`, `Ready`, `Unacked` e as taxas de entrada/saída |
| **Admin** | usuários e vhosts do broker |

Roteiro de 30 segundos para ver mensagem passando:

1. Deixe o painel em **Queues and Streams**.
2. Faça uma reserva (`POST /reservations` ou pela tela).
3. Observe `room.reservation.requested` receber a mensagem (`Ready` sobe e volta a 0).
4. Em seguida `reservation.room.result`, quando o quarto responde.
5. A reserva muda de `PENDENTE` para `CONFIRMADA`.

Para ler o conteúdo de uma mensagem sem perdê-la: entre na fila → **Get messages** → `Ack Mode: Nack message requeue true` → **Get Message(s)**. O JSON aparece e a mensagem volta para a fila.

Pela API HTTP do painel (mesmas credenciais):

```bash
curl -s -u "$RABBIT_USER:$RABBIT_PASS" http://localhost:15672/api/queues \
  | jq -r '.[] | "\(.name) consumers=\(.consumers) ready=\(.messages_ready)"'
curl -s -u "$RABBIT_USER:$RABBIT_PASS" http://localhost:15672/api/exchanges/%2F/hotel.events | jq '.type, .message_stats'
```

### 9.2 Linha de comando

```bash
# filas, mensagens paradas e consumidores conectados
docker compose exec rabbitmq rabbitmqctl list_queues name messages consumers

# exchange e ligações
docker compose exec rabbitmq rabbitmqctl list_bindings source_name destination_name routing_key
```

Resultado esperado: todas as filas com `1` consumer e `0` mensagens quando o sistema está ocioso.

### 9.3 Teste funcional (o mais confiável)

```bash
# 1. reserva nova
curl -s -X POST http://localhost:8080/reservations \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"roomId":"ID_DO_QUARTO","checkIn":"2026-12-20","checkOut":"2026-12-22"}'

# 2. em alguns segundos o status deve mudar
curl -s http://localhost:8080/reservations/ID_DA_RESERVA -H "Authorization: Bearer $TOKEN"
```

Se o status sair de `PENDENTE` para `CONFIRMADA`, o caminho completo funcionou: reserva → exchange → fila → room-service → `room.result` → reservation-service. O log do room-service mostra:

```bash
docker compose logs room-service | grep "Reserva"
# Reserva <id> no quarto <id> -> RESERVADO
```

### 9.4 Teste de resiliência

```bash
docker compose stop rabbitmq               # derruba o broker
# crie uma reserva: ela fica PENDENTE
docker compose start rabbitmq              # volta o broker
# em segundos a reserva deve virar CONFIRMADA
```

Também vale parar apenas o `reservation-service`, criar mensagens e ver a fila acumular (`Ready > 0`); ao subir de novo, o consumidor processa o backlog.

### 9.5 Em nuvem (CloudAMQP)

No painel do CloudAMQP use **Queues** para ver as mesmas filas e consumidores. Se as filas não aparecerem, o serviço não conectou: confira `SPRING_RABBITMQ_ADDRESSES`, usuário, senha, vhost e se `SPRING_RABBITMQ_SSL_ENABLED=true` com porta `5671`.

## 11. Windows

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
