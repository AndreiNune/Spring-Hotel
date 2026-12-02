#!/usr/bin/env python3
"""Estilo e blocos compartilhados pelos PDFs do projeto (fpdf2).

Usado por build-guia-testes.py e build-guia-maquina-nova.py.
Requer: pip install fpdf2
"""

from datetime import date
from pathlib import Path

from fpdf import FPDF, FontFace

ROOT = Path(__file__).resolve().parents[2]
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
        self.titulo_doc = "Guia de testes"
        self.rodape = "Documento de apoio à apresentação"

    # ------------------------------------------------------------------ chrome
    def header(self) -> None:
        if self.capa:
            return
        self.set_font("DejaVu", "", 8)
        self.set_text_color(*CINZA)
        self.cell(0, 5, f"Spring Hotel  ·  {self.titulo_doc}", align="L")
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
        self.cell(0, 5, self.rodape, align="L")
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
