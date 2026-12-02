#!/usr/bin/env python3
"""Gera o PDF de instalacao e testes em uma maquina nova.

Uso:
    pip install fpdf2
    python3 scripts/docs/build-guia-maquina-nova.py

Saida: docs/Guia-Maquina-Nova.pdf

O documento nao contem credenciais: sempre referencia variaveis de ambiente.
"""

from datetime import date
from pathlib import Path

from guia_pdf import (  # mesmo diretorio
    CINZA,
    LARGURA_UTIL,
    ROSA,
    SOL,
    TEXTO,
    VERDE,
    Guia,
)

ROOT = Path(__file__).resolve().parents[2]
SAIDA = ROOT / "docs" / "Guia-Maquina-Nova.pdf"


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
    pdf.multi_cell(150, 11, "Máquina nova\ninstalar e testar")

    pdf.set_xy(16, 88)
    pdf.set_font("DejaVu", "B", 12)
    pdf.set_text_color(*VERDE)
    pdf.cell(0, 7, "Do zero ao sistema rodando em outra máquina")

    pdf.set_xy(16, 98)
    pdf.set_font("DejaVu", "", 10)
    pdf.set_text_color(*TEXTO)
    pdf.multi_cell(
        170,
        5.6,
        "Passo a passo para instalar as ferramentas, clonar o projeto, subir os seis "
        "contêineres, abrir o frontend e validar o sistema em um computador diferente — "
        "inclusive em outra máquina da mesma rede, sem depender de nuvem.",
    )

    pdf.set_draw_color(*VERDE)
    pdf.set_line_width(0.5)
    pdf.line(16, 128, 194, 128)

    pdf.set_xy(16, 134)
    pdf.set_font("DejaVu", "B", 9.5)
    pdf.set_text_color(*VERDE)
    pdf.cell(0, 6, "Documentos complementares")
    arquivos = [
        ("Testes para a apresentação", "docs/Guia-Testes-Postman-Cookie-Deploy.pdf"),
        ("Variáveis de ambiente", "docs/ENV.md"),
        ("Publicação", "docs/DEPLOY.md"),
        ("Passo a passo do sistema", "docs/TUTORIAL.md"),
    ]
    y = 142
    for titulo, caminho in arquivos:
        pdf.set_xy(16, y)
        pdf.set_font("DejaVu", "B", 9)
        pdf.set_text_color(*TEXTO)
        pdf.cell(58, 5, titulo)
        pdf.set_font("Mono", "", 8.4)
        pdf.set_text_color(*CINZA)
        pdf.cell(0, 5, caminho)
        y += 7

    pdf.set_xy(16, 190)
    pdf.set_font("DejaVu", "", 9)
    pdf.set_text_color(*CINZA)
    pdf.multi_cell(
        170,
        5,
        "Nenhuma senha aparece neste guia. O administrador inicial vem das variáveis "
        "APP_ADMIN_EMAIL e APP_ADMIN_PASSWORD; no Docker local o compose já traz um valor "
        "de desenvolvimento, e em produção você define a sua.",
    )

    pdf.set_xy(16, 240)
    pdf.set_font("DejaVu", "", 8.5)
    pdf.set_text_color(*CINZA)
    pdf.cell(0, 5, f"Versão 1.0 · {date.today().strftime('%d/%m/%Y')}")


def sumario(pdf: Guia) -> None:
    pdf.capa = False
    pdf.nova_pagina("Sumário")
    pdf.h1("Sumário")
    itens = [
        ("1", "Requisitos", "instalar Git, Docker e Node na máquina nova"),
        ("2", "Obter o projeto", "clone, branch e estrutura de pastas"),
        ("3", "Subir o backend", "docker compose, os seis contêineres e o health check"),
        ("4", "Rodar o frontend", "instalação, tela de login e alternativa publicada"),
        ("5", "Primeiro uso", "admin, quarto, hóspede e reserva confirmada"),
        ("6", "Outra máquina na rede", "acessar pelo IP local, com CORS e firewall"),
        ("7", "Verificações automáticas", "smoke tests e diagnóstico de deploy"),
        ("8", "Problemas comuns", "o que costuma falhar em máquina limpa"),
        ("9", "Checklist", "marcar antes de dizer que está pronto"),
    ]
    for numero, titulo, descricao in itens:
        y = pdf.get_y()
        pdf.set_font("DejaVu", "B", 10)
        pdf.set_text_color(*VERDE)
        pdf.set_xy(20, y)
        pdf.cell(8, 6, numero)
        pdf.set_text_color(*TEXTO)
        pdf.cell(64, 6, titulo)
        pdf.set_font("DejaVu", "", 9)
        pdf.set_text_color(*CINZA)
        pdf.cell(0, 6, descricao)
        pdf.ln(6.5)

    pdf.espaco(4)
    pdf.h2("O que vai rodar na máquina nova")
    pdf.codigo(
        "navegador\n"
        "   http://localhost:5173 ......... frontend (Vite)\n"
        "   http://localhost:8080 ......... gateway  (único ponto de entrada da API)\n"
        "            │\n"
        "            ├── auth-service         :8081  → MongoDB authdb\n"
        "            ├── room-service         :8082  → MongoDB roomdb\n"
        "            └── reservation-service  :8083  → MongoDB reservationdb\n"
        "                       │\n"
        "                       └── RabbitMQ :5672  (painel em :15672)\n"
        "MongoDB :27017"
    )
    pdf.p(
        "São seis contêineres: Mongo, RabbitMQ, auth, room, reservation e gateway. "
        "O frontend roda fora do Docker, pelo Vite, em modo de desenvolvimento."
    )


def requisitos(pdf: Guia) -> None:
    pdf.nova_pagina("1. Requisitos")
    pdf.h1("1. Requisitos", "Instale antes de clonar qualquer coisa")
    pdf.tabela(
        ["Ferramenta", "Versão mínima", "Para quê"],
        [
            ["Git", "2.30+", "clonar e atualizar o projeto"],
            ["Docker Desktop", "4.x com Compose v2", "rodar banco, broker e os três serviços"],
            ["Node.js", "18+ (20 recomendado)", "rodar e compilar o frontend"],
            ["Navegador", "Chrome, Edge ou Firefox", "testar a interface e inspecionar cookies"],
            ["Postman (opcional)", "versão atual", "testes de API (PDF de testes)"],
        ],
        [40, 44, 94],
    )
    pdf.h2("1.1 Windows: dois cuidados")
    pdf.bullets(
        [
            "<b>WSL2 obrigatório</b> para o Docker Desktop: habilite a virtualização na BIOS e rode <b>wsl --install</b> no PowerShell como administrador.",
            "Reinicie a máquina depois da instalação do Docker e do WSL2 — sem reiniciar, o Docker fica em “starting” para sempre.",
        ]
    )
    pdf.h2("1.2 Conferir o que foi instalado")
    pdf.codigo(
        "git --version          # git version 2.x\n"
        "docker --version       # Docker version 2x.x\n"
        "docker compose version # Docker Compose version v2.x\n"
        "node -v                # v18 ou maior\n"
        "npm -v                 # 9 ou maior"
    )
    pdf.callout(
        "Se algum comando não for reconhecido",
        "Feche e reabra o terminal: o instalador só atualiza o PATH em sessões novas. "
        "Se persistir, reinstale marcando a opção de adicionar ao PATH.",
    )
    pdf.h2("1.3 Espaço em disco e memória")
    pdf.p(
        "Reserve pelo menos 6 GB livres para as imagens e os volumes. No Docker Desktop, "
        "deixe no mínimo 4 GB de memória para o engine — os três serviços Java sobem em "
        "paralelo na primeira execução."
    )


def obter_projeto(pdf: Guia) -> None:
    pdf.nova_pagina("2. Obter o projeto")
    pdf.h1("2. Obter o projeto", "Clone, confira a branch e conheça as pastas")
    pdf.codigo(
        "git clone https://github.com/AndreiNune/Spring-Hotel.git\n"
        "cd Spring-Hotel\n"
        "git checkout main\n"
        "git log --oneline -1     # deve mostrar o último merge na main"
    )
    pdf.h2("2.1 Estrutura que importa")
    pdf.tabela(
        ["Pasta / arquivo", "O que é"],
        [
            ["docker-compose.yml", "define os seis contêineres e as variáveis locais"],
            ["gateway-service/", "Spring Cloud Gateway: CORS, JWT, retry, circuit breaker"],
            ["auth-service/", "cadastro, login, cookie, usuários"],
            ["room-service/", "quartos, ocupação e consumo das filas de reserva"],
            ["reservation-service/", "reservas, acompanhantes e a saga de confirmação"],
            ["front/", "React + Vite (o frontend)"],
            ["scripts/", "smoke tests e diagnósticos"],
            [".env.example", "modelo das variáveis (copie para .env se precisar mudar algo)"],
        ],
        [52, 126],
    )
    pdf.h2("2.2 Atualizar depois")
    pdf.codigo("git pull                 # na pasta do projeto\ndocker compose up -d --build")
    pdf.callout(
        "Nunca comite o .env",
        "O arquivo .env (com senhas) já está no .gitignore. O que vai para o repositório é "
        "apenas o .env.example, com placeholders.",
        cor=ROSA,
    )


def subir_backend(pdf: Guia) -> None:
    pdf.nova_pagina("3. Subir o backend")
    pdf.h1("3. Subir o backend", "Um comando, seis contêineres")
    pdf.codigo(
        "docker compose up -d --build      # primeira execução: baixa imagens e compila\n"
        "docker compose ps                 # todos devem aparecer como Up / healthy"
    )
    pdf.p(
        "A primeira execução leva de 5 a 10 minutos (Maven baixa dependências dentro da "
        "imagem). As seguintes são rápidas, porque o cache do Docker é reaproveitado."
    )
    pdf.h2("3.1 Conferir se está tudo no ar")
    pdf.codigo(
        "curl http://localhost:8080/actuator/health      # {\"status\":\"UP\"}\n"
        "\n"
        "# Windows PowerShell:\n"
        "curl.exe http://localhost:8080/actuator/health"
    )
    pdf.tabela(
        ["Contêiner", "Porta", "Como saber que subiu"],
        [
            ["mongo", "27017", "docker compose ps mostra healthy"],
            ["rabbitmq", "5672 e 15672", "painel http://localhost:15672 abre"],
            ["auth-service", "8081", "log com Started AuthServiceApplication"],
            ["room-service", "8082", "log com Started RoomServiceApplication"],
            ["reservation-service", "8083", "log com Started ReservationServiceApplication"],
            ["gateway-service", "8080", "actuator/health responde UP"],
        ],
        [46, 34, 98],
    )
    pdf.h2("3.2 Comandos do dia a dia")
    pdf.codigo(
        "docker compose logs -f gateway-service   # acompanhar um serviço\n"
        "docker compose restart gateway-service   # reiniciar só ele\n"
        "docker compose down                      # parar tudo (mantém os dados)\n"
        "docker compose down -v                   # parar e apagar os dados (recomeça do zero)"
    )
    pdf.callout(
        "Se a porta estiver ocupada",
        "Erro de bind em 8080, 27017, 5672 ou 15672 significa que outro processo usa a porta. "
        "Feche o serviço (outro Docker, MongoDB local, RabbitMQ instalado) ou pare com "
        "docker compose down antes de subir de novo.",
    )


def rodar_frontend(pdf: Guia) -> None:
    pdf.nova_pagina("4. Rodar o frontend")
    pdf.h1("4. Rodar o frontend", "Vite em modo de desenvolvimento")
    pdf.codigo(
        "cd front\n"
        "npm ci            # instala exatamente as versões do package-lock\n"
        "npm run dev       # abre em http://localhost:5173"
    )
    pdf.p(
        "O Vite faz proxy de /api para http://localhost:8080, então o frontend e a API "
        "aparecem como a mesma origem: cookie de sessão e CORS funcionam sem configuração."
    )
    pdf.h2("4.1 Alternativa: usar o site publicado")
    pdf.p(
        "Se o site já está na Vercel, ele precisa de um endereço público para o backend "
        "desta máquina. Isso exige um túnel (cloudflared ou ssh -R) e o ajuste do destino "
        "do /api — é o caminho descrito em docs/TUTORIAL.md, seção 9. Para testar rápido "
        "em outra máquina, a rede local (seção 6) é mais simples."
    )
    pdf.h2("4.2 Build de produção")
    pdf.codigo(
        "npm run build     # gera front/dist\n"
        "npm run preview   # serve o build em http://localhost:4173"
    )


def primeiro_uso(pdf: Guia) -> None:
    pdf.nova_pagina("5. Primeiro uso")
    pdf.h1("5. Primeiro uso", "O roteiro que prova que está tudo ligado")
    pdf.passos(
        [
            "Abra http://localhost:5173 e crie uma conta pela aba <b>Cadastrar</b>.",
            "Entre com a conta criada: a sessão é mantida pelo cookie hotel_auth.",
            "Em outra janela, entre como administrador (APP_ADMIN_EMAIL / APP_ADMIN_PASSWORD).",
            "Em <b>Administração</b>, cadastre um quarto: número, tipo, diária e capacidade.",
            "Volte como hóspede, abra <b>Quartos</b> e faça uma reserva.",
            "O modal mostra o resultado; a reserva começa PENDENTE e vira CONFIRMADA.",
            "Confirme no painel do RabbitMQ (http://localhost:15672) que as filas foram usadas.",
        ]
    )
    pdf.h2("5.1 O que deve acontecer na reserva")
    pdf.codigo(
        "reservation-service publica  ->  hotel.events / reservation.requested\n"
        "room-service consome         ->  verifica disponibilidade do quarto\n"
        "room-service responde        ->  reservation.room.result\n"
        "reservation-service atualiza ->  CONFIRMADA (ou RECUSADA com rejectionReason)"
    )
    pdf.callout(
        "Regra de acompanhantes",
        "Somente ADMIN e RECEPCIONISTA incluem acompanhantes em uma reserva. O hóspede vê "
        "a lista, com documento mascarado, mas recebe 403 ao tentar incluir ou remover.",
    )


def rede_local(pdf: Guia) -> None:
    pdf.nova_pagina("6. Outra máquina na rede")
    pdf.h1("6. Outra máquina na rede", "Sem nuvem, sem túnel, sem cartão")
    pdf.p(
        "Funciona quando o segundo computador está no mesmo Wi-Fi ou cabo. Todo o sistema "
        "fica na máquina que roda o Docker; a outra apenas abre o navegador."
    )
    pdf.passos(
        [
            "Na máquina que roda o Docker, descubra o IPv4: <b>ipconfig</b> (Windows) ou <b>ip -4 addr</b> (Linux). Exemplo: 192.168.0.10.",
            "Libere a origem do frontend no gateway e suba o backend.",
            "Gere o build do frontend apontando para a API na rede e sirva com o preview.",
            "No segundo computador, abra http://192.168.0.10:4173 e permita o acesso no firewall, se o Windows perguntar.",
        ]
    )
    pdf.codigo(
        "$env:APP_CORS_ALLOWED_ORIGINS=\"http://192.168.0.10:4173\"\n"
        "docker compose up -d --build\n"
        "\n"
        "cd front\n"
        "\"VITE_API_BASE_URLS=http://192.168.0.10:8080\" | Out-File -Encoding ascii .env.local\n"
        "npm ci\n"
        "npm run build\n"
        "npm run preview -- --host 0.0.0.0 --port 4173"
    )
    pdf.h2("6.1 Se a outra máquina não abrir")
    pdf.tabela(
        ["Sintoma", "Causa", "Correção"],
        [
            ["Página não carrega", "firewall bloqueando a porta", "liberar Node.js/Vite na rede privada"],
            ["Carrega, mas login falha", "origem fora do CORS", "ajustar APP_CORS_ALLOWED_ORIGINS e reiniciar o gateway"],
            ["Erro de conexão na API", "build apontando para localhost", "refazer o build com VITE_API_BASE_URLS do IP"],
            ["Funciona no host e não na rede", "preview escutando só em 127.0.0.1", "usar --host 0.0.0.0"],
        ],
        [48, 56, 74],
    )


def verificacoes(pdf: Guia) -> None:
    pdf.nova_pagina("7. Verificações automáticas")
    pdf.h1("7. Verificações automáticas", "Confirme por script, não só pela tela")
    pdf.h2("7.1 Bateria de endpoints")
    pdf.codigo(
        "bash scripts/smoke-test.sh http://localhost:8080\n"
        "node scripts/smoke-test.mjs http://localhost:8080     # sem bash/jq"
    )
    pdf.p(
        "Cobre cadastro, login, cookie, quartos, reserva com confirmação assíncrona, "
        "check-in/check-out, permissões por perfil e mascaramento do documento. Termina com "
        "a mensagem de sucesso; qualquer falha indica o passo que quebrou."
    )
    pdf.h2("7.2 Diagnóstico de deploy")
    pdf.codigo("node scripts/check-deploy.mjs http://localhost:5173")
    pdf.h2("7.3 Testes de API no Postman")
    pdf.p(
        "A coleção docs/postman/spring-hotel.postman_collection.json tem 19 requisições com "
        "asserções prontas. O roteiro completo — incluindo testes de cookie e de deploy "
        "automatizado — está no PDF “Guia de testes: Postman, cookie e deploy”."
    )
    pdf.callout(
        "Ordem que evita falso negativo",
        "Rode os smoke tests com o RabbitMQ no ar. Se o broker estiver parado, a reserva fica "
        "PENDENTE e o teste falha por dependência, não por defeito do código.",
    )


def problemas(pdf: Guia) -> None:
    pdf.nova_pagina("8. Problemas comuns")
    pdf.h1("8. Problemas comuns", "Máquina limpa tem sempre alguma pegadinha")
    pdf.tabela(
        ["Sintoma", "Causa provável", "Correção"],
        [
            ["docker compose: command not found", "Compose v1 ou Docker ausente", "instalar Docker Desktop atual"],
            ["Docker preso em starting", "WSL2 desligado ou sem reboot", "wsl --install e reiniciar"],
            ["bind: address already in use", "porta ocupada por outro processo", "parar o serviço ou docker compose down"],
            ["npm ci muito lento ou erro", "cache vazio / proxy corporativo", "npm config get registry e repetir"],
            ["'node' não é reconhecido", "PATH não atualizado", "reabrir o terminal"],
            ["compose sem arquivo", "rodou fora da pasta do projeto", "cd Spring-Hotel antes"],
            ["Execução de script bloqueada (Windows)", "política do PowerShell", "Set-ExecutionPolicy -Scope Process RemoteSigned"],
            ["Erro de memória nos serviços Java", "Docker com menos de 4 GB", "aumentar em Settings → Resources"],
            ["Login devolve 401", "senha diferente de APP_ADMIN_PASSWORD", "conferir o .env e recriar o contêiner"],
        ],
        [58, 52, 68],
    )
    pdf.h2("8.1 Reinício limpo")
    pdf.codigo(
        "docker compose down -v        # apaga os dados\n"
        "docker compose up -d --build  # recria tudo do zero"
    )


def checklist(pdf: Guia) -> None:
    pdf.nova_pagina("9. Checklist")
    pdf.h1("9. Checklist", "Marque antes de considerar a máquina pronta")
    itens = [
        ("Ferramentas", "git, docker compose e node respondendo no terminal"),
        ("Clone", "projeto na branch main, sem alterações locais pendentes"),
        ("Contêineres", "docker compose ps com seis serviços Up e dois healthy"),
        ("Gateway", "http://localhost:8080/actuator/health devolvendo UP"),
        ("RabbitMQ", "painel em http://localhost:15672 abrindo com as cinco filas"),
        ("Frontend", "http://localhost:5173 abrindo com a tela de login"),
        ("Contas", "admin acessível e hóspede criado pela tela de cadastro"),
        ("Reserva", "reserva confirmada e uma recusada com motivo"),
        ("Permissões", "hóspede recebendo 403 em /auth/users e em /guests"),
        ("Rede local", "segunda máquina abrindo o sistema pelo IP (se for usar)"),
        ("Scripts", "smoke test concluído com sucesso"),
        ("Higiene", ".env preenchido e nunca comitado"),
    ]
    for titulo, descricao in itens:
        y = pdf.get_y()
        pdf.set_draw_color(*VERDE)
        pdf.set_line_width(0.4)
        pdf.rect(18, y + 1.4, 4.2, 4.2)
        pdf.set_xy(25, y)
        pdf.set_font("DejaVu", "B", 9.5)
        pdf.set_text_color(*TEXTO)
        pdf.cell(34, 6, titulo)
        pdf.set_font("DejaVu", "", 9)
        pdf.multi_cell(LARGURA_UTIL - 41, 5.6, descricao)
        pdf.ln(1.6)


def main() -> None:
    pdf = Guia()
    pdf.titulo_doc = "Guia da máquina nova"
    pdf.rodape = "Instalação e testes em outra máquina"
    capa(pdf)
    sumario(pdf)
    requisitos(pdf)
    obter_projeto(pdf)
    subir_backend(pdf)
    rodar_frontend(pdf)
    primeiro_uso(pdf)
    rede_local(pdf)
    verificacoes(pdf)
    problemas(pdf)
    checklist(pdf)
    SAIDA.parent.mkdir(parents=True, exist_ok=True)
    pdf.output(str(SAIDA))
    print(f"PDF gerado: {SAIDA} ({pdf.page_no()} paginas)")


if __name__ == "__main__":
    main()
