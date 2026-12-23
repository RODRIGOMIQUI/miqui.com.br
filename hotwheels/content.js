// Textos e lista de desejos da garagem. Os carros ficam em colecao.json:
// tools/importar-fotos.py cria cada um a partir da foto e você completa os dados lá.
window.GARAGEM = {
  titulo: 'Garagem do Miqui',
  intro: 'Minha coleção de Hot Wheels, carrinho por carrinho. Escolha um na estante para ver a ficha completa.',
  url: 'https://miqui.com.br/hotwheels/', // endereço usado nos posts
  email: 'rodrigo@miqui.com.br',

  // A seção só aparece quando houver itens. Exemplo:
  //   { modelo: 'Volkswagen Kombi', detalhe: 'Qualquer ano, de preferência na cartela' },
  desejos: [],
};
