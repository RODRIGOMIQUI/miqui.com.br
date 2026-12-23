# miqui.com.br

Meu site pessoal em formato de **terminal interativo**. Acesse [miqui.com.br](https://miqui.com.br) e digite `help`.

HTML, CSS e JavaScript puros: sem framework, sem build, sem dependências.

## Estrutura

| Arquivo | Função |
|---|---|
| `content.js` | Todo o conteúdo (sobre, experiência, projetos, skills, contato) |
| `terminal.js` | Comandos, histórico, autocompletar e o modo simples |
| `style.css` | Visual do terminal e temas |
| `index.html` | Página |
| `deploy.sh` | Publica via SFTP na hospedagem |

## Garagem (`/hotwheels`)

Para adicionar carros:

1. Coloque as fotos em `fotos-hotwheels/` (uma por carro). O nome do arquivo vira o nome do modelo, ex.: `Datsun 510.jpg`.
2. Rode `python3 tools/importar-fotos.py` (precisa do Pillow). Ele corrige cor, contraste e enquadramento, reduz as fotos, remove os metadados (GPS) e cria os carros em `hotwheels/colecao.json`.
3. Complete os dados em `hotwheels/colecao.json`. Campos vazios (`null`) não aparecem na página.
   - `categoria`: `mainline`, `premium`, `treasure_hunt`, `super_treasure_hunt`, `rlc` ou `other`
   - Se a `cor` tiver a palavra `ZAMAC`, o carro ganha o selo ZAMAC na estante
   - `condicao`: `loose`, `carded` ou `damaged_card`
4. Commit e push publicam a página. As fotos originais ficam só no computador.

Para remover um carro, apague o item da lista, as duas imagens dele em `hotwheels/fotos/` e a foto original.

### Postar nas redes

Em [`/hotwheels/postar.html`](https://miqui.com.br/hotwheels/postar.html) (sem link no site) você escolhe os carrinhos (até 20) e a rede,
e a página monta a postagem com texto, foto e link do jeito que aquela rede aceita (`REDES` em `postar.js`). A foto vai pelo cartão
do link ou, quando a rede não mostra o cartão ou há vários carros, como imagem gerada no navegador para anexar.
O link do post é `c/<id>.html`: dá às redes a foto do carrinho (`fotos/<id>_p.jpg`) e leva para a ficha, ou para a estante só com
os escolhidos (`?carros=id,id`). O deploy gera essas páginas com `tools/gerar-links.py`. `capa.jpg` é a prévia do link da coleção.

Os textos e a lista de desejos ficam em `hotwheels/content.js`. Enquanto a coleção está vazia, `localhost` mostra
os carros de `exemplo.json`, que não é publicado.

## Rodando localmente

```bash
python3 -m http.server 8080
```

## Deploy

Cada push na `main` publica o site automaticamente pelo GitHub Actions (`.github/workflows/deploy.yml`).
Para publicar manualmente, crie um `.deploy.env` (ignorado pelo git) com `DEPLOY_HOST=usuario@host` e rode `./deploy.sh`. No GitHub Actions, configure os secrets `DEPLOY_SSH_KEY` e `DEPLOY_HOST`.
