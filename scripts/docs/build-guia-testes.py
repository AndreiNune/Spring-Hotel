#!/usr/bin/env python3
"""Gera o PDF de testes (Postman, cookie e deploy) do Spring Hotel.

Uso:
    pip install fpdf2
    python3 scripts/docs/build-guia-testes.py

Saida: docs/Guia-Testes-Postman-Cookie-Deploy.pdf

O documento nao contem credenciais: sempre referencia variaveis de ambiente.
"""

from datetime import date
from pathlib import Path

from fpdf import FPDF, FontFace

ROOT = Path(__file__).resolve().parents[2]
SAIDA = ROOT / "docs" / "Guia-Testes-Postman-Cookie-Deploy.pdf"
FONTES = Path("/usr/share/fonts/truetype/dejavu")

VERDE = (47, 107, 72)
VERDE_CLARO = (232, 244, 236)
ROSA = (231, 143, 179)
SOL = (246, 198, 103)
CINZA = (90, 96, 93)
CINZA_CLARO = (244, 246, 245)
TEXTO = (32, 38, 34)

LARGURA_UTIL = 178  # A4 (210) - margens (16 + 16)


def md(texto: str) -> str:
    """Converte <b>/<i> para os marcadores que o fpdf2 entende (** e __)."""
    # o DejaVu do sistema nao tem italico, entao <i> apenas perde a marcacao
    return (
        texto.replace("<b>", "**")
        .replace("</b>", "**")
        .replace("<i>", "")
        .replace("</i>", "")
    )


class Guia(FPDF):
    def __init__(self) -> None:
        super().__init__(orientation="P", unit="mm", format="A4")
        self.set_margins(16, 18, 16)
        self.set_auto_page_break(True, margin=20)
        self.add_font("DejaVu", "", str(FONTES / "DejaVuSans.ttf"))
        self.add_font("DejaVu", "B", str(FONTES / "DejaVuSans-Bold.ttf"))
        self.add_font("Mono", "", str(FONTES / "DejaVuSansMono.ttf"))
        self.add_font("Mono", "B", str(FONTES / "DejaVuSansMono-Bold.ttf"))
        self.capa = True
        self.secao = ""

    # ------------------------------------------------------------------ chrome
    def header(self) -> None:
        if self.capa:
            return
        self.set_font("DejaVu", "", 8)
        self.set_text_color(*CINZA)
        self.cell(0, 5, "Spring Hotel  ·  Guia de testes", align="L")
        self.cell(0, 5, self.secao, align="R")
        self.ln(6)
        self.set_draw_color(*VERDE)
        self.set_line_width(0.4)
        self.line(16, self.get_y(), 16 + LARGURA_UTIL, self.get_y())
        self.ln(4)

    def footer(self) -> None:
        if self.capa:
            return
        self.set_y(-14)
        self.set_font("DejaVu", "", 8)
        self.set_text_color(*CINZA)
        self.cell(0, 5, "Documento de apoio à apresentação", align="L")
        self.set_x(-36)
        self.cell(0, 5, f"página {self.page_no()} de {{nb}}", align="R")

    # ------------------------------------------------------------------ blocos
    def h1(self, texto: str, subtitulo: str = "") -> None:
        self.secao = texto
        self.ln(2)
        self.set_fill_color(*VERDE)
        self.rect(16, self.get_y() + 1, 3, 8, style="F")
        self.set_x(22)
        self.set_font("DejaVu", "B", 15)
        self.set_text_color(*VERDE)
        self.multi_cell(LARGURA_UTIL - 6, 8, texto)
        if subtitulo:
            self.set_x(22)
            self.set_font("DejaVu", "", 9.5)
            self.set_text_color(*CINZA)
            self.multi_cell(LARGURA_UTIL - 6, 5, subtitulo, align="L")
        self.ln(2)

    def h2(self, texto: str) -> None:
        # evita titulo orfao no pe da pagina
        if self.get_y() > self.page_break_trigger - 30:
            self.add_page()
        self.ln(1)
        self.set_font("DejaVu", "B", 11)
        self.set_text_color(*VERDE)
        self.multi_cell(LARGURA_UTIL, 6, texto)
        self.ln(1)

    def p(self, texto: str, tamanho: float = 10) -> None:
        self.set_font("DejaVu", "", tamanho)
        self.set_text_color(*TEXTO)
        self.multi_cell(LARGURA_UTIL, 5.4, md(texto), markdown=True, align="L")
        self.ln(1.2)

    def bullets(self, itens: list[str], marcador: str = "•") -> None:
        self.set_font("DejaVu", "", 9.6)
        self.set_text_color(*TEXTO)
        for item in itens:
            self.set_x(18)
            self.cell(4, 5.2, marcador)
            self.set_x(23)
            self.multi_cell(LARGURA_UTIL - 7, 5.2, md(item), markdown=True, align="L")
            self.ln(0.6)
        self.ln(1)

    def passos(self, itens: list[str]) -> None:
        self.set_font("DejaVu", "", 9.6)
        self.set_text_color(*TEXTO)
        for numero, item in enumerate(itens, start=1):
            y = self.get_y()
            self.set_fill_color(*VERDE_CLARO)
            self.ellipse(17, y + 0.6, 5, 5, style="F")
            self.set_font("DejaVu", "B", 8)
            self.set_text_color(*VERDE)
            self.set_xy(17, y + 1.2)
            self.cell(5, 4, str(numero), align="C")
            self.set_xy(24, y)
            self.set_font("DejaVu", "", 9.6)
            self.set_text_color(*TEXTO)
            self.multi_cell(LARGURA_UTIL - 8, 5.2, md(item), markdown=True, align="L")
            self.ln(1.4)
        self.ln(0.5)

    def codigo(self, linhas: str) -> None:
        self.set_font("Mono", "", 8.2)
        self.set_text_color(*TEXTO)
        largura = LARGURA_UTIL
        altura = 4.6
        texto = linhas.strip("\n")
        total = sum(max(1, -(-len(linha) // 88)) for linha in texto.split("\n"))
        bloco = total * altura + 4

        # nao deixa o bloco comecar no rodape e vazar para a proxima pagina
        if self.get_y() + bloco > self.page_break_trigger:
            self.add_page()

        self.set_fill_color(240, 243, 241)
        self.set_draw_color(210, 218, 213)
        y_inicio = self.get_y()
        self.rect(16, y_inicio, largura, bloco, style="DF")
        self.set_xy(18, y_inicio + 2)
        self.multi_cell(largura - 4, altura, texto)
        self.set_y(y_inicio + bloco + 3)

    def callout(self, titulo: str, texto: str, cor=SOL) -> None:
        if self.get_y() + 16 > self.page_break_trigger:
            self.add_page()
        y = self.get_y()
        self.set_fill_color(*cor)
        self.rect(16, y, 2.5, 14, style="F")
        self.set_fill_color(253, 250, 240)
        self.rect(18.5, y, LARGURA_UTIL - 2.5, 14, style="F")
        self.set_xy(21, y + 2)
        self.set_font("DejaVu", "B", 9)
        self.set_text_color(*TEXTO)
        self.cell(0, 4.5, titulo)
        self.set_xy(21, y + 6.5)
        self.set_font("DejaVu", "", 8.8)
        self.multi_cell(LARGURA_UTIL - 8, 4.4, md(texto), markdown=True, align="L")
        self.set_y(max(y + 15, self.get_y() + 2))

    def tabela(self, cabecalho: list[str], linhas: list[list[str]], larguras: list[float]) -> None:
        # o fpdf2 usa a cor de preenchimento corrente nas celulas do corpo:
        # sem resetar, o texto herdava verde sobre verde e ficava invisivel
        self.set_fill_color(250, 252, 251)
        self.set_text_color(*TEXTO)
        self.set_font("DejaVu", "", 8.3)
        with self.table(
            col_widths=larguras,
            text_align=tuple(["LEFT"] * len(cabecalho)),
            headings_style=FontFace(emphasis="BOLD", color=(255, 255, 255), fill_color=VERDE),
            line_height=4.4,
            padding=1.6,
            borders_layout="SINGLE_TOP_LINE",
        ) as tabela:
            linha = tabela.row()
            for titulo in cabecalho:
                linha.cell(titulo)
            for dados in linhas:
                linha = tabela.row()
                for dado in dados:
                    linha.cell(dado)
        self.ln(3)

    def espaco(self, altura: float = 3) -> None:
        self.ln(altura)

    def nova_pagina(self, secao: str) -> None:
        """Troca de pagina ja com o nome da secao certa no cabecalho."""
        self.secao = secao
        self.add_page()


def capa(pdf: Guia) -> None:
    pdf.add_page()
    pdf.set_fill_color(*VERDE)
    pdf.rect(0, 0, 210, 70, style="F")
    pdf.set_fill_color(*ROSA)
    pdf.rect(0, 70, 210, 3, style="F")
    pdf.set_fill_color(*SOL)
    pdf.rect(0, 73, 210, 1.5, style="F")

    pdf.set_xy(16, 26)
    pdf.set_font("DejaVu", "", 11)
    pdf.set_text_color(235, 245, 238)
    pdf.cell(0, 6, "SPRING HOTEL")

    pdf.set_xy(16, 38)
    pdf.set_font("DejaVu", "B", 26)
    pdf.set_text_color(255, 255, 255)
    pdf.multi_cell(150, 11, "Guia de testes\nPostman, cookie e deploy")

    pdf.set_xy(16, 88)
    pdf.set_font("DejaVu", "B", 12)
    pdf.set_text_color(*VERDE)
    pdf.cell(0, 7, "Roteiro para a apresentação e para a validação do sistema")

    pdf.set_xy(16, 98)
    pdf.set_font("DejaVu", "", 10)
    pdf.set_text_color(*TEXTO)
    pdf.multi_cell(
        170,
        5.6,
        "Este documento reúne o que testar, em que ordem e o que deve aparecer em cada "
        "etapa: a sequência no Postman, os testes de cookie e sessão, a matriz de "
        "permissões por perfil e a verificação do deploy automatizado "
        "(commit, GitHub Actions e publicação).",
    )

    pdf.set_draw_color(*VERDE)
    pdf.set_line_width(0.5)
    pdf.line(16, 128, 194, 128)

    dados = [
        ("Coleção do Postman", "docs/postman/spring-hotel.postman_collection.json"),
        ("Variáveis e ambientes", "docs/ENV.md"),
        ("Publicação", "docs/DEPLOY.md"),
        ("Passo a passo do sistema", "docs/TUTORIAL.md"),
    ]
    pdf.set_xy(16, 134)
    pdf.set_font("DejaVu", "B", 9.5)
    pdf.set_text_color(*VERDE)
    pdf.cell(0, 6, "Arquivos que acompanham este guia")
    y = 142
    for titulo, caminho in dados:
        pdf.set_xy(16, y)
        pdf.set_font("DejaVu", "B", 9)
        pdf.set_text_color(*TEXTO)
        pdf.cell(52, 5, titulo)
        pdf.set_font("Mono", "", 8.4)
        pdf.set_text_color(*CINZA)
        pdf.cell(0, 5, caminho)
        y += 7

    pdf.set_xy(16, 196)
    pdf.set_font("DejaVu", "", 9)
    pdf.set_text_color(*CINZA)
    pdf.multi_cell(
        170,
        5,
        "As senhas de administrador, os endereços de banco e as chaves de mensageria "
        "não aparecem aqui: são definidos por variáveis de ambiente e nunca devem ser "
        "versionados. Onde o guia pedir credenciais, use as do seu ambiente.",
    )

    pdf.set_xy(16, 240)
    pdf.set_font("DejaVu", "", 8.5)
    pdf.set_text_color(*CINZA)
    pdf.cell(0, 5, f"Versão 1.0 · {date.today().strftime('%d/%m/%Y')}")


def sumario(pdf: Guia) -> None:
    pdf.add_page()
    pdf.capa = False
    pdf.h1("Sumário")
    itens = [
        ("1", "Antes de começar", "pré-requisitos, endereços e credenciais"),
        ("2", "Postman: importar e configurar", "coleção, variáveis e ordem de execução"),
        ("3", "Roteiro no Postman", "as 19 requisições e o que validar em cada bloco"),
        ("4", "Testes de cookie e sessão", "HttpOnly, expiração, logout e perfil"),
        ("5", "Matriz de permissões", "quem pode o quê, por rota"),
        ("6", "Testes de deploy automatizado", "commit, Actions, publicação e validação"),
        ("7", "Roteiro de apresentação", "o que mostrar em 8 minutos"),
        ("8", "Checklist final", "itens para marcar antes de apresentar"),
        ("9", "Problemas comuns", "sintoma, causa e correção"),
    ]
    for numero, titulo, descricao in itens:
        y = pdf.get_y()
        pdf.set_font("DejaVu", "B", 10)
        pdf.set_text_color(*VERDE)
        pdf.set_xy(20, y)
        pdf.cell(8, 6, numero)
        pdf.set_text_color(*TEXTO)
        pdf.cell(70, 6, titulo)
        pdf.set_font("DejaVu", "", 9)
        pdf.set_text_color(*CINZA)
        pdf.cell(0, 6, descricao)
        pdf.ln(6.5)
    pdf.espaco(4)
    pdf.callout(
        "Como usar este guia",
        "Rode as seções na ordem. Cada bloco do Postman guarda o token automaticamente, "
        "então não é preciso copiar nada à mão: login primeiro, testes depois.",
    )


def secao_preparacao(pdf: Guia) -> None:
    pdf.nova_pagina("1. Antes de começar")
    pdf.h1("1. Antes de começar", "O que precisa estar instalado e no ar")
    pdf.h2("1.1 Pré-requisitos")
    pdf.bullets(
        [
            "Docker Desktop em execução (backend): <b>docker compose up -d --build</b> → 4 serviços, MongoDB e RabbitMQ.",
            "Postman instalado (ou a versão web) e a coleção importada.",
            "Node.js 18+ apenas para os scripts auxiliares (opcional).",
            "Navegador com o DevTools aberto (F12) para os testes de cookie.",
        ]
    )
    pdf.h2("1.2 Endereços")
    pdf.tabela(
        ["Componente", "Endereço local", "Observação"],
        [
            ["Gateway (API)", "http://localhost:8080", "ponto único de entrada"],
            ["Frontend (Vite)", "http://localhost:5173", "proxy /api para o gateway"],
            ["RabbitMQ", "http://localhost:15672", "painel de filas"],
            ["MongoDB", "localhost:27017", "três bases: authdb, roomdb, reservationdb"],
        ],
        [40, 60, 78],
    )
    pdf.h2("1.3 Credenciais")
    pdf.p(
        "Nenhuma senha é exibida neste guia. O administrador inicial é criado no primeiro "
        "start do auth-service a partir de APP_ADMIN_EMAIL e APP_ADMIN_PASSWORD; no Docker "
        "local o docker-compose.yml já traz um valor de desenvolvimento. Em qualquer "
        "ambiente publicado, defina uma senha própria."
    )
    pdf.callout(
        "Confirme que a API está viva",
        "GET /actuator/health deve responder 200 com {\"status\":\"UP\"}. Se responder erro, "
        "nenhum teste seguinte é válido: verifique docker compose ps e os logs do gateway.",
    )


def secao_postman(pdf: Guia) -> None:
    pdf.nova_pagina("2. Postman")
    pdf.h1("2. Postman: importar e configurar", "Coleção pronta no repositório")
    pdf.passos(
        [
            "No Postman: <b>Import</b> → selecione o arquivo docs/postman/spring-hotel.postman_collection.json.",
            "Abra a coleção → aba <b>Variables</b>. Preencha adminEmail, adminPassword, guestEmail e guestPassword com os dados do <i>seu</i> ambiente.",
            "Deixe baseUrl como http://localhost:8080 (ou troque pela URL publicada).",
            "Não edite à mão as variáveis token, guestToken, roomId, reservationId e guestId: os scripts dos testes gravam os valores.",
            "Rode na ordem: <b>0. Saúde → 1. Autenticação → 2. Quartos → 3. Reservas → 4. Acompanhantes → 5. Operação</b>.",
        ]
    )
    pdf.h2("2.1 Variáveis da coleção")
    pdf.tabela(
        ["Variável", "Para que serve", "Origem"],
        [
            ["baseUrl", "endereço do gateway", "manual"],
            ["adminEmail / adminPassword", "credenciais da equipe", "manual"],
            ["guestEmail / guestPassword", "conta de hóspede", "manual"],
            ["token", "Bearer do administrador", "script do login admin"],
            ["guestToken", "Bearer do hóspede", "script do login hóspede"],
            ["roomId", "quarto usado na reserva", "GET /rooms ou cadastro"],
            ["reservationId", "reserva em teste", "POST /reservations"],
            ["guestId", "acompanhante criado pela equipe", "POST /guests"],
        ],
        [46, 62, 70],
    )
    pdf.h2("2.2 Duas formas de autenticar")
    pdf.p(
        "O sistema aceita cookie de sessão (HttpOnly) e token Bearer. A coleção usa Bearer "
        "para ser determinística; os testes de cookie da seção 4 usam a sessão do próprio Postman."
    )
    pdf.codigo(
        "POST /auth/login   {\"email\":\"...\",\"password\":\"...\"}\n"
        "  -> 200  { token, userId, name, email, role }\n"
        "  -> header  Set-Cookie: hotel_auth=...; HttpOnly; Path=/; SameSite=Lax\n"
        "\n"
        "GET /auth/me  com cookie            -> 200 { id, name, email, role }\n"
        "GET /auth/me  sem cookie e sem token -> 401"
    )


def secao_roteiro(pdf: Guia) -> None:
    pdf.nova_pagina("3. Roteiro no Postman")
    pdf.h1("3. Roteiro no Postman", "O que cada grupo de requisições prova")
    pdf.h2("3.1 Os seis blocos")
    pdf.tabela(
        ["Bloco", "O que executa", "O que deve aparecer"],
        [
            ["0. Saúde", "GET /actuator/health", "200 com status UP"],
            ["1. Autenticação", "cadastro, login admin, login hóspede, /auth/me, logout", "201 no cadastro; 200 nos logins; token gravado"],
            ["2. Quartos", "GET /rooms, POST /rooms", "200 na lista; 201 ao cadastrar"],
            ["3. Reservas", "criar, detalhar, listar", "201 PENDENTE e depois CONFIRMADA"],
            ["4. Acompanhantes", "equipe adiciona (201), hóspede tenta (403), documento mascarado", "403 para hóspede; documento com ******"],
            ["5. Operação", "check-in, check-out, hóspede tentando check-in", "200 para equipe; 403 para hóspede"],
        ],
        [34, 92, 52],
    )
    pdf.h2("3.2 A reserva é assíncrona")
    pdf.p(
        "A reserva nasce PENDENTE e é confirmada por mensageria: o reservation-service publica "
        "reservation.requested no exchange hotel.events, o room-service consome, verifica a "
        "disponibilidade e devolve room.result. Se o quarto estiver ocupado, a reserva vira "
        "RECUSADA com rejectionReason."
    )
    pdf.passos(
        [
            "Rode <b>Criar reserva</b>: a resposta vem 201 e status PENDENTE.",
            "Rode <b>Detalhe da reserva</b> uma ou duas vezes: o status passa a CONFIRMADA.",
            "Para ver a mensagem real, abra o painel do RabbitMQ em Queues and Streams e observe room.reservation.requested.",
            "Repita a criação para as mesmas datas: a segunda deve ser RECUSADA, com motivo no campo rejectionReason.",
        ]
    )
    pdf.callout(
        "Ordem importa",
        "Se o teste de reservas rodar antes do cadastro do quarto, o roomId fica vazio e a "
        "requisição falha na validação. Rode os blocos na ordem da coleção.",
    )


def secao_cookie(pdf: Guia) -> None:
    pdf.nova_pagina("4. Cookie e sessão")
    pdf.h1("4. Testes de cookie e sessão", "A autenticação acontece em duas camadas")
    pdf.p(
        "O login devolve um token no corpo e grava um cookie hotel_auth marcado como HttpOnly. "
        "O cookie é a sessão principal do navegador; o token é o plano B para quando o cookie "
        "de terceiros é bloqueado. Testar as duas camadas é o que mostra domínio do assunto."
    )
    pdf.h2("4.1 Propriedades do cookie")
    pdf.tabela(
        ["Propriedade", "Valor esperado", "Por quê"],
        [
            ["HttpOnly", "presente", "JavaScript não lê o cookie: reduz roubo por XSS"],
            ["Path", "/", "vale para toda a aplicação"],
            ["SameSite", "Lax local / None publicado", "None é necessário quando o front está em outro domínio"],
            ["Secure", "ausente local / presente publicado", "em HTTPS o cookie só trafega por HTTPS"],
            ["Max-Age / Expires", "compatível com JWT_EXPIRATION_MINUTES", "sessão expira sozinha"],
        ],
        [34, 58, 86],
    )
    pdf.h2("4.2 Seis testes, do mais simples ao mais completo")
    pdf.tabela(
        ["#", "Ação", "Resultado esperado"],
        [
            ["1", "Login com credenciais válidas", "200, corpo com token e header Set-Cookie com HttpOnly"],
            ["2", "GET /auth/me usando apenas o cookie", "200 com os dados do usuário logado"],
            ["3", "Apagar o cookie no Postman e chamar /auth/me", "401: a sessão realmente depende do cookie"],
            ["4", "Login com senha errada", "401, sem Set-Cookie novo"],
            ["5", "POST /auth/logout e repetir /auth/me", "cookie expirado: 401"],
            ["6", "Alterar o JWT_EXPIRATION_MINUTES para 1, esperar e chamar /auth/me", "401 após expirar"],
        ],
        [10, 84, 84],
    )
    pdf.nova_pagina("4. Cookie e sessão")
    pdf.h2("4.3 Como fazer no Postman")
    pdf.passos(
        [
            "Abra a aba <b>Cookies</b> (ao lado de Send) e selecione o domínio localhost.",
            "Execute o login e confirme que hotel_auth aparece com a marca HttpOnly.",
            "Rode GET /auth/me sem header Authorization: deve responder 200.",
            "Apague o cookie na lista e repita: agora 401.",
            "Faça o logout e confirme que o cookie some ou fica expirado.",
        ]
    )
    pdf.h2("4.4 Mesmo teste pelo terminal")
    pdf.codigo(
        "# guarda o cookie no arquivo\n"
        "curl -c cookies.txt -X POST localhost:8080/auth/login \\\n"
        "  -H 'Content-Type: application/json' \\\n"
        "  -d '{\"email\":\"SEU_EMAIL\",\"password\":\"SUA_SENHA\"}'\n"
        "\n"
        "curl -b cookies.txt localhost:8080/auth/me     # 200\n"
        "curl localhost:8080/auth/me                     # 401\n"
        "cat cookies.txt | grep hotel_auth                # HttpOnly aparece com #HttpOnly_"
    )
    pdf.callout(
        "No navegador",
        "DevTools → Application → Cookies → domínio do site: hotel_auth deve estar HttpOnly e "
        "Secure quando o site é HTTPS. A aba Network mostra Set-Cookie na resposta do login.",
        cor=ROSA,
    )


def secao_permissoes(pdf: Guia) -> None:
    pdf.nova_pagina("5. Permissões")
    pdf.h1("5. Matriz de permissões", "Quem pode o quê")
    pdf.p(
        "Três perfis: HOSPEDE, RECEPCIONISTA e ADMIN. O gateway aplica a regra antes de "
        "encaminhar a requisição, e o serviço de reservas repete a verificação — defesa em "
        "duas camadas."
    )
    pdf.tabela(
        ["Rota", "Hóspede", "Recepcionista", "Admin"],
        [
            ["GET /rooms", "200", "200", "200"],
            ["POST /rooms", "403", "403", "201"],
            ["GET /reservations", "só as próprias", "todas", "todas"],
            ["POST /reservations", "201", "201", "201"],
            ["POST /reservations/{id}/cancel", "só a própria", "qualquer", "qualquer"],
            ["POST /reservations/{id}/guests", "403", "201", "201"],
            ["DELETE /reservations/{id}/guests/{guestId}", "403", "200", "200"],
            ["POST /reservations/{id}/check-in", "403", "200", "200"],
            ["POST /reservations/{id}/check-out", "403", "200", "200"],
            ["GET /auth/users", "403", "403", "200"],
        ],
        [86, 30, 31, 31],
    )
    pdf.h2("5.1 O teste que mais importa")
    pdf.p(
        "Acompanhante só pode ser incluído pela equipe. Rode no Postman o bloco 4: o cadastro "
        "feito com o token do administrador devolve 201, e a mesma requisição com o token do "
        "hóspede devolve 403. Esse par de requisições é a evidência mais direta de que a regra "
        "está aplicada no servidor, e não apenas escondida na interface."
    )
    pdf.h2("5.2 Privacidade do documento")
    pdf.p(
        "Para hóspede, o campo document volta mascarado (123.456.789-00 → ***.***.***-00). "
        "Para a equipe, volta completo. Compare a resposta de GET /reservations/{id} com os "
        "dois tokens — é o teste de LGPD do sistema."
    )


def secao_deploy(pdf: Guia) -> None:
    pdf.nova_pagina("6. Deploy automatizado")
    pdf.h1("6. Testes de deploy automatizado", "Commit, Actions, publicação e verificação")
    pdf.p(
        "O deploy é automático: qualquer alteração enviada para o repositório dispara o "
        "GitHub Actions, que valida o código e publica. É esse encadeamento que deve ser "
        "mostrado — não um deploy manual."
    )
    pdf.h2("6.1 O fluxo completo")
    pdf.codigo(
        "alterar código\n"
        "   ↓\n"
        "git add . && git commit -m \"...\" && git push\n"
        "   ↓\n"
        "GitHub Actions → workflow CI\n"
        "   · Maven verify nos 4 serviços\n"
        "   · build do frontend (Vite)\n"
        "   · docker compose up + smoke tests\n"
        "   ↓ (sucesso)\n"
        "workflow Deploy\n"
        "   · imagens publicadas no GHCR\n"
        "   · deploy hooks do Render (gateway e serviços)\n"
        "   · Vercel publica o frontend\n"
        "   ↓\n"
        "validação: /actuator/health, smoke test e site"
    )
    pdf.h2("6.2 Como acompanhar")
    pdf.passos(
        [
            "Abra a aba <b>Actions</b> no repositório. O run novo aparece em segundos com o nome do commit.",
            "Clique no run e acompanhe os jobs: Backend, Frontend, Docker e, no workflow de deploy, a publicação.",
            "Log vermelho indica o passo exato que falhou; use <b>Re-run failed jobs</b> para tentar de novo sem novo commit.",
            "Verde nos dois workflows significa que a versão publicada é a do seu commit.",
        ]
    )
    pdf.h2("6.3 Validação depois do deploy")
    pdf.codigo(
        "curl -s https://SEU-GATEWAY/actuator/health      # {\"status\":\"UP\"}\n"
        "node scripts/check-deploy.mjs https://SEU-SITE  # diagnostico do front\n"
        "node scripts/smoke-test.mjs https://SEU-GATEWAY # bateria de endpoints\n"
        "\n"
        "git log --oneline -1                            # commit publicado\n"
        "gh run list --limit 3                           # status dos workflows"
    )
    pdf.callout(
        "O que mostrar na apresentação",
        "Altere algo pequeno e visível (um texto na tela), faça o commit, abra a aba Actions e "
        "mostre o run nascendo, passando e publicando. Depois recarregue o site e mostre a "
        "alteração no ar, conferindo o hash do commit publicado.",
    )


def secao_apresentacao(pdf: Guia) -> None:
    pdf.nova_pagina("7. Apresentação")
    pdf.h1("7. Roteiro de apresentação", "Oito minutos, na ordem que conta a história")
    pdf.tabela(
        ["Tempo", "O que fazer", "O que provar"],
        [
            ["0:00", "Site aberto no login; criar conta de hóspede", "frontend publicado e API respondendo"],
            ["1:00", "Login, escolher quarto e reservar", "fluxo principal; modal de resultado"],
            ["2:30", "Painel do RabbitMQ: filas e mensagens", "a reserva confirma por mensageria"],
            ["4:00", "Login como admin: inventário, histórico do quarto, filtros", "visão da equipe e auditoria"],
            ["5:30", "Postman: hóspede tentando adicionar acompanhante (403)", "regra no servidor"],
            ["6:30", "Painel do RabbitMQ e /auth/users", "documento mascarado e operação"],
            ["7:00", "Commit + Actions + site atualizado", "deploy automatizado"],
        ],
        [18, 96, 64],
    )
    pdf.h2("7.1 Perguntas que podem aparecer")
    pdf.bullets(
        [
            "<b>Por que mensageria?</b> A confirmação depende de outro serviço. A fila evita perda de pedido, absorve picos e permite recusa com motivo.",
            "<b>E se o RabbitMQ cair?</b> O gateway tem circuit breaker e devolve 503 com resposta amigável em vez de estourar erro na tela.",
            "<b>Onde ficam as senhas?</b> Apenas em variáveis de ambiente. O repositório não traz credenciais de produção.",
            "<b>Como a sessão é protegida?</b> Cookie HttpOnly, SameSite e expiração por JWT, com Bearer como alternativa.",
        ]
    )


def secao_checklist(pdf: Guia) -> None:
    pdf.nova_pagina("8. Checklist")
    pdf.h1("8. Checklist final", "Marque antes de apresentar")
    itens = [
        ("Docker", "docker compose ps com 6 containers Up; /actuator/health respondendo UP"),
        ("Postman", "coleção importada, variáveis preenchidas, login admin com 200 e token gravado"),
        ("Permissões", "hóspede recebendo 403 em /auth/users, em /guests e em /check-in"),
        ("Cookie", "Set-Cookie com HttpOnly no login; /auth/me sem cookie devolvendo 401"),
        ("Reserva", "uma reserva criada e confirmada; uma recusada com motivo visível"),
        ("RabbitMQ", "painel aberto com as cinco filas e consumers ativos"),
        ("Mensageria", "mensagem inspecionada na fila sem perdê-la (Nack requeue true)"),
        ("Deploy", "último run da aba Actions verde e commit publicado conferido"),
        ("Site", "cadastro, login e reserva funcionando na URL pública"),
        ("Documentação", "README, docs/ENV.md e este PDF abertos para consulta"),
    ]
    for titulo, descricao in itens:
        y = pdf.get_y()
        pdf.set_draw_color(*VERDE)
        pdf.set_line_width(0.4)
        pdf.rect(18, y + 1.4, 4.2, 4.2)
        pdf.set_xy(25, y)
        pdf.set_font("DejaVu", "B", 9.5)
        pdf.set_text_color(*TEXTO)
        pdf.cell(38, 6, titulo)
        pdf.set_font("DejaVu", "", 9)
        pdf.multi_cell(LARGURA_UTIL - 45, 5.6, descricao)
        pdf.ln(1.6)


def secao_problemas(pdf: Guia) -> None:
    pdf.nova_pagina("9. Problemas comuns")
    pdf.h1("9. Problemas comuns", "Sintoma, causa e correção")
    pdf.tabela(
        ["Sintoma", "Causa provável", "Correção"],
        [
            ["404 ao chamar /api/... no site", "destino do rewrite aponta para backend inexistente", "ajustar o rewrite e republicar"],
            ["403 nas ações (login, reserva)", "origem do site fora do CORS do gateway", "incluir a origem em APP_CORS_ALLOWED_ORIGINS e reiniciar"],
            ["502/503 no site", "backend dormindo ou fora do ar", "acordar o serviço e repetir"],
            ["401 com token válido", "JWT_SECRET diferente entre auth e gateway", "igualar a variável nos dois serviços"],
            ["Reserva eternamente PENDENTE", "RabbitMQ inacessível ou SSL desligado", "conferir RABBITMQ_* e reiniciar o serviço"],
            ["Documento aparecendo completo para hóspede", "perfil errado no token", "repetir o login e conferir o campo role"],
            ["Acompanhante aceito para hóspede", "gateway sem a regra compilada", "rebuild do gateway e novo deploy"],
        ],
        [56, 62, 60],
    )
    pdf.h2("9.1 Onde olhar os logs")
    pdf.codigo(
        "docker compose ps\ndocker compose logs -f gateway-service\ndocker compose logs -f reservation-service\ndocker compose logs -f room-service"
    )
    pdf.callout(
        "Regra de ouro da demonstração",
        "Se algo falhar ao vivo, não improvise: vá para o log, mostre a mensagem, explique a "
        "causa e volte. Demonstrar diagnóstico vale mais do que esconder o erro.",
        cor=ROSA,
    )


def main() -> None:
    pdf = Guia()
    capa(pdf)
    sumario(pdf)
    secao_preparacao(pdf)
    secao_postman(pdf)
    secao_roteiro(pdf)
    secao_cookie(pdf)
    secao_permissoes(pdf)
    secao_deploy(pdf)
    secao_apresentacao(pdf)
    secao_checklist(pdf)
    secao_problemas(pdf)
    SAIDA.parent.mkdir(parents=True, exist_ok=True)
    pdf.output(str(SAIDA))
    print(f"PDF gerado: {SAIDA} ({pdf.page_no()} paginas)")


if __name__ == "__main__":
    main()
