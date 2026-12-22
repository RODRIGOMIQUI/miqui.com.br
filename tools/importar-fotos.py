#!/usr/bin/env python3
"""Leva as fotos de fotos-hotwheels/ para a garagem do site.

Uso: python3 tools/importar-fotos.py      (precisa do Pillow: apt install python3-pil)

Cada foto nova vira um carro em hotwheels/colecao.json, com o nome do arquivo como modelo.
As fotos vão para o site reduzidas e sem metadados (GPS, aparelho). Pode rodar quantas vezes
quiser: fotos já importadas são ignoradas e o que você editou em colecao.json é mantido.
"""
import hashlib
import json
import os
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

RAIZ = Path(__file__).resolve().parent.parent
ENTRADA = Path(os.environ.get('HOTWHEELS_ENTRADA', RAIZ / 'fotos-hotwheels'))
SITE = Path(os.environ.get('HOTWHEELS_DIR', RAIZ / 'hotwheels'))
FOTOS = SITE / 'fotos'
LISTA = SITE / 'colecao.json'
SEM_NOME = 'Modelo a identificar'

try:  # fotos .heic do iPhone, se o pacote estiver instalado
    import pillow_heif
    pillow_heif.register_heif_opener()
except ImportError:
    pass


def modelo_do_arquivo(nome):
    """'Datsun 510.jpg' vira o modelo; nomes de câmera (IMG_1234, 20261222_1015) não."""
    nome = re.sub(r'[_\s]+', ' ', nome).strip()
    camera = re.match(r'(img|dsc|dscn|pxl|photo|foto|image|imagem|whatsapp|screenshot|captura)\b', nome, re.I)
    return SEM_NOME if camera or not re.search(r'[a-zA-Z]{2}', nome) else nome


def salvar(img, destino, lado, qualidade):
    copia = img.copy()
    copia.thumbnail((lado, lado), Image.LANCZOS)
    copia.save(destino, 'WEBP', quality=qualidade, method=6)


def main():
    dados = json.loads(LISTA.read_text('utf-8'))
    carros = dados['carros']
    ids = {c['id'] for c in carros}
    FOTOS.mkdir(parents=True, exist_ok=True)
    novos, falhas = [], []

    arquivos = [a for a in ENTRADA.rglob('*') if a.is_file() and not a.name.startswith('.')]
    for arq in sorted(arquivos, key=lambda a: str(a).lower()):
        id_ = hashlib.sha256(arq.read_bytes()).hexdigest()[:8]
        if id_ in ids:
            continue
        try:
            with Image.open(arq) as original:
                # aplica a rotação da câmera e recria a imagem só com os pixels
                img = ImageOps.exif_transpose(original).convert('RGB')
            img.info.clear()
            salvar(img, FOTOS / f'{id_}.webp', 1600, 85)
            salvar(img, FOTOS / f'{id_}_t.webp', 480, 75)
        except Exception as e:
            falhas.append(f'{arq.name}: {e}')
            continue
        ids.add(id_)
        novos.append({
            'id': id_, 'modelo': modelo_do_arquivo(arq.stem), 'marca': None, 'ano': None, 'serie': None,
            'numero': None, 'cor': None, 'rodas': None, 'categoria': 'mainline', 'condicao': 'loose',
            'quantidade': 1, 'foto': f'{id_}.webp', 'miniatura': f'{id_}_t.webp',
        })

    if novos:
        dados['carros'] = novos + carros  # recém-chegados primeiro
        tmp = LISTA.with_suffix('.tmp')
        tmp.write_text(json.dumps(dados, ensure_ascii=False, indent=2) + '\n', 'utf-8')
        tmp.replace(LISTA)

    pendentes = sum(c['modelo'] == SEM_NOME for c in dados['carros'])
    print(f"{len(novos)} carros novos, {len(dados['carros'])} no total.")
    if pendentes:
        print(f'{pendentes} com "{SEM_NOME}": complete em hotwheels/colecao.json antes de publicar.')
    for f in falhas:
        print(f'Não consegui ler {f}', file=sys.stderr)
    if any(f.lower().split(':')[0].endswith(('.heic', '.heif')) for f in falhas):
        print('Para fotos .heic: pip install pillow-heif, ou exporte em JPG.', file=sys.stderr)
    return 1 if falhas else 0


if __name__ == '__main__':
    sys.exit(main())
