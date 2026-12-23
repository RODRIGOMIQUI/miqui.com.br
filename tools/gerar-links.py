#!/usr/bin/env python3
"""Gera hotwheels/c/<id>.html, o link de cada carro para as redes sociais.

As redes leem só o HTML, sem rodar JavaScript: é daqui que tiram a foto e o nome da prévia.
Quem clica vai direto para a ficha (ou, com ?carros=id,id, para a estante só com aqueles).
O deploy.sh roda este script; as páginas não vão para o git. Só usa a biblioteca padrão.
"""
import json
from html import escape
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / 'hotwheels'
URL = 'https://miqui.com.br/hotwheels/'
PAGINA = """<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{titulo} · Garagem do Miqui</title>
  <meta name="description" content="{descricao}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Garagem do Miqui">
  <meta property="og:title" content="{titulo}">
  <meta property="og:description" content="{descricao}">
  <meta property="og:image" content="{imagem}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="{alt}">
  <meta name="twitter:card" content="summary_large_image">
  <script>
    const carros = new URLSearchParams(location.search).get('carros');
    location.replace(carros ? '../?carros=' + encodeURIComponent(carros) : '../?carro={id}');
  </script>
</head>
<body><a href="../?carro={id}">Ver {titulo} na Garagem do Miqui</a></body>
</html>
"""


def main():
    destino = SITE / 'c'
    destino.mkdir(exist_ok=True)
    for velha in destino.glob('*.html'):
        velha.unlink()
    carros = json.loads((SITE / 'colecao.json').read_text('utf-8'))['carros']
    for c in carros:
        serie = ' '.join(filter(None, [c.get('serie'), c.get('numero')]))
        previa = f"fotos/{c['id']}_p.jpg"
        campos = {
            'id': c['id'],
            'titulo': f"{c['modelo']} ({c['ano']})" if c.get('ano') else c['modelo'],
            'descricao': ' | '.join(filter(None, [c.get('cor'), serie])) or 'Minha coleção de Hot Wheels.',
            'imagem': URL + (previa if (SITE / previa).exists() else 'capa.jpg'),
            'alt': ', '.join(filter(None, [c['modelo'], c.get('cor')])),
        }
        (destino / f"{c['id']}.html").write_text(
            PAGINA.format(**{k: escape(v) for k, v in campos.items()}), 'utf-8')
    print(f'{len(carros)} links em hotwheels/c/')


if __name__ == '__main__':
    main()
