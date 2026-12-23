#!/usr/bin/env python3
"""Leva as fotos de fotos-hotwheels/ para a garagem do site.

Uso: python3 tools/importar-fotos.py      (precisa do Pillow: apt install python3-pil)

Cada foto nova vira um carro em hotwheels/colecao.json, com o nome do arquivo como modelo.
As fotos vão para o site tratadas (cor, contraste e enquadramento), reduzidas e sem metadados
(GPS, aparelho); os originais não são alterados. Para refazer fotos já importadas, passe os ids
dos carros: python3 tools/importar-fotos.py --refazer 870dc76f 28e3929a. Pode rodar quantas vezes
quiser: fotos já importadas são ignoradas e o que você editou em colecao.json é mantido.
"""
import hashlib
import json
import math
import os
import re
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter, ImageOps, ImageStat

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


def achar_carro(img):
    """Caixa do carro na foto (x0, y0, x1, y1), ou None se não der para distinguir do fundo.

    Junta as manchas de contorno que não encostam na borda da foto (mesa, tapete).
    """
    esc = 160 / max(img.size)
    mini = img.resize((round(img.width * esc), round(img.height * esc)), Image.BOX)
    mini = mini.filter(ImageFilter.GaussianBlur(1))  # apaga a trama do tecido
    bordas = Image.new('L', mini.size)
    for canal in mini.split():
        bordas = ImageChops.lighter(bordas, canal.filter(ImageFilter.FIND_EDGES))
    # o filtro copia a imagem na última linha e coluna: sem isso, a moldura vira contorno
    bordas = ImageOps.expand(ImageOps.crop(bordas, 1), 1, 0)
    mapa = bordas.filter(ImageFilter.MaxFilter(5)).point(lambda v: 255 if v > 35 else 0)
    w, h = mapa.size
    px, visto, manchas = mapa.load(), set(), []
    for inicio in ((x, y) for y in range(h) for x in range(w)):
        if inicio in visto or not px[inicio]:
            continue
        visto.add(inicio)
        pilha, mancha = [inicio], []
        while pilha:
            x, y = pilha.pop()
            mancha.append((x, y))
            for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= q[0] < w and 0 <= q[1] < h and q not in visto and px[q]:
                    visto.add(q)
                    pilha.append(q)
        xs, ys = [a for a, _ in mancha], [b for _, b in mancha]
        encosta = min(xs) == 0 or min(ys) == 0 or max(xs) == w - 1 or max(ys) == h - 1
        if not encosta:
            manchas.append((len(mancha), min(xs), min(ys), max(xs) + 1, max(ys) + 1))
    maior = max(manchas, default=(0,))[0]
    manchas = [m for m in manchas if m[0] > maior * .08]  # ignora fiapos e brilhos do tecido
    if not manchas:
        return None
    caixa = (min(m[1] for m in manchas), min(m[2] for m in manchas),
             max(m[3] for m in manchas), max(m[4] for m in manchas))
    if caixa[2] - caixa[0] < w * .35:
        return None
    return tuple(v / esc for v in caixa)


def enquadrar(img):
    """Corta em 4:3 com o carro no centro e uma folga em volta."""
    caixa = achar_carro(img)
    if not caixa:
        return img
    x0, y0, x1, y1 = caixa
    larg = max((x1 - x0) * 1.15, (y1 - y0) * 1.25 * 4 / 3)
    larg = min(larg, img.width, img.height * 4 / 3)
    alt = larg * 3 / 4
    x = min(max((x0 + x1 - larg) / 2, 0), img.width - larg)
    y = min(max((y0 + y1 - alt) / 2, 0), img.height - alt)
    return img.crop(tuple(round(v) for v in (x, y, x + larg, y + alt)))


def percentil(hist, fracao):
    alvo, soma = sum(hist) * fracao, 0
    for v, n in enumerate(hist):
        soma += n
        if soma >= alvo:
            return v
    return 255


def tratar(img):
    """Só luz, cor e corte: nenhum detalhe do carro é inventado."""
    # O tecido ao redor do carro serve de referência de cinza para tirar o tom da luz.
    w, h = img.size
    faixa = Image.new('L', (w, h), 255)
    faixa.paste(0, (w // 8, h // 8, w - w // 8, h - h // 8))
    fundo = ImageStat.Stat(img, faixa).median
    cinza = sum(fundo) / 3
    img = enquadrar(img)

    luz = img.convert('L').histogram()
    preto = min(percentil(luz, .005), 60)            # tira o véu
    r, g, b = img.split()
    forte = ImageChops.lighter(ImageChops.lighter(r, g), b).histogram()
    branco = max(percentil(forte, .998), 200)        # pelo canal mais forte: cor viva não estoura
    meio = min(max((cinza - preto) / (branco - preto), .05), .6)
    gama = min(max(math.log(.24) / math.log(meio), .85), 1.35)  # fundo sempre no mesmo tom
    canais = []
    for canal, f in zip(img.split(), fundo):
        desvio = (f - cinza) * .8                    # parte do roxo é do próprio tecido
        # o desvio some nas luzes, para não esverdear carro branco
        canais.append(canal.point([
            round(255 * min(max((v - desvio * (1 - v / 255) - preto) / (branco - preto), 0), 1) ** gama)
            for v in range(256)]))
    return Image.merge('RGB', canais)


def abrir(arq):
    with Image.open(arq) as original:
        # aplica a rotação da câmera e recria a imagem só com os pixels
        img = ImageOps.exif_transpose(original).convert('RGB')
    img.info.clear()
    return img


def gravar(id_, arq):
    img = tratar(abrir(arq))
    salvar(img, FOTOS / f'{id_}.webp', 1600, 85)
    salvar(img, FOTOS / f'{id_}_t.webp', 480, 80)
    previa(id_)


def previa(id_):
    """Imagem do link nas redes (1200x630, JPG): a foto inteira sobre ela mesma desfocada."""
    with Image.open(FOTOS / f'{id_}.webp') as im:
        foto = im.convert('RGB')
    fundo = ImageOps.fit(foto, (1200, 630), Image.BICUBIC).filter(ImageFilter.GaussianBlur(40))
    fundo = fundo.point(lambda v: round(v * .6))
    foto.thumbnail((1200, 630), Image.LANCZOS)
    fundo.paste(foto, ((1200 - foto.width) // 2, (630 - foto.height) // 2))
    fundo.save(FOTOS / f'{id_}_p.jpg', quality=85, optimize=True)


def salvar(img, destino, lado, qualidade):
    copia = img.copy()
    copia.thumbnail((lado, lado), Image.LANCZOS)
    copia = copia.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=4))
    copia.save(destino, 'WEBP', quality=qualidade, method=6)


def main():
    dados = json.loads(LISTA.read_text('utf-8'))
    carros = dados['carros']
    ids = {c['id'] for c in carros}
    FOTOS.mkdir(parents=True, exist_ok=True)
    novos, falhas = [], []
    refazer = set(sys.argv[2:]) if sys.argv[1:2] == ['--refazer'] else set()

    arquivos = [a for a in ENTRADA.rglob('*') if a.is_file() and not a.name.startswith('.')]
    for arq in sorted(arquivos, key=lambda a: str(a).lower()):
        id_ = hashlib.sha256(arq.read_bytes()).hexdigest()[:8]
        if id_ in ids:
            if id_ in refazer:
                gravar(id_, arq)
                print(f'{id_}: foto refeita')
            continue
        try:
            gravar(id_, arq)
        except Exception as e:
            falhas.append(f'{arq.name}: {e}')
            continue
        ids.add(id_)
        novos.append({
            'id': id_, 'modelo': modelo_do_arquivo(arq.stem), 'marca': None, 'ano': None, 'serie': None,
            'numero': None, 'cor': None, 'rodas': None, 'categoria': 'mainline', 'condicao': 'loose',
            'quantidade': 1, 'foto': f'{id_}.webp', 'miniatura': f'{id_}_t.webp',
        })

    for id_ in ids:  # carros importados antes de existir a prévia
        if (FOTOS / f'{id_}.webp').exists() and not (FOTOS / f'{id_}_p.jpg').exists():
            previa(id_)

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
