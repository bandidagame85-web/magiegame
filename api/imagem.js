// Serve uma imagem do cofre do FotoMagia: /api/imagem?c=<caminho>
// Ordem: Tigris (sem cota diária de abertura) primeiro; se a imagem ainda
// não foi copiada pra lá, cai pro Backblaze B2 antigo. O link que a Mary
// cola no jogo não muda nunca, e nenhum cofre precisa ficar público:
// quem assina o pedido é o servidor, com as chaves das variáveis do Vercel.
const crypto = require('crypto');

function sha256(texto) {
  return crypto.createHash('sha256').update(texto, 'utf8').digest('hex');
}
function hmac(chave, texto) {
  return crypto.createHmac('sha256', chave).update(texto, 'utf8').digest();
}
function codificar(texto) {
  return encodeURIComponent(texto).replace(/[!'()*]/g, function (c) {
    return '%' + c.charCodeAt(0).toString(16).toUpperCase();
  });
}

function cofres() {
  const lista = [];
  if ((process.env.TIGRIS_KEY_ID||'').trim() && (process.env.TIGRIS_SECRET_KEY||'').trim() && (process.env.TIGRIS_BUCKET||'').trim()) {
    lista.push({
      nome: 'tigris',
      keyId: (process.env.TIGRIS_KEY_ID||'').trim(),
      appKey: (process.env.TIGRIS_SECRET_KEY||'').trim(),
      regiao: 'auto',
      host: (process.env.TIGRIS_BUCKET||'').trim() + '.t3.storage.dev'
    });
  }
  if (process.env.B2_KEY_ID && process.env.B2_APP_KEY && process.env.B2_BUCKET && process.env.B2_REGION) {
    lista.push({
      nome: 'b2',
      keyId: process.env.B2_KEY_ID,
      appKey: process.env.B2_APP_KEY,
      regiao: process.env.B2_REGION,
      host: process.env.B2_BUCKET + '.s3.' + process.env.B2_REGION + '.backblazeb2.com'
    });
  }
  return lista;
}

function pedidoAssinado(cofre, caminho) {
  const agora = new Date();
  const iso = agora.toISOString().replace(/[-:]/g, '');
  const data = iso.slice(0, 8);
  const carimbo = data + 'T' + iso.slice(9, 15) + 'Z';
  const escopo = data + '/' + cofre.regiao + '/s3/aws4_request';
  const uri = '/' + caminho.split('/').map(codificar).join('/');
  const cabecalhos = 'host:' + cofre.host + '\nx-amz-content-sha256:UNSIGNED-PAYLOAD\nx-amz-date:' + carimbo + '\n';
  const assinados = 'host;x-amz-content-sha256;x-amz-date';
  const pedidoCanonico = ['GET', uri, '', cabecalhos, assinados, 'UNSIGNED-PAYLOAD'].join('\n');
  const paraAssinar = ['AWS4-HMAC-SHA256', carimbo, escopo, sha256(pedidoCanonico)].join('\n');
  let chave = hmac('AWS4' + cofre.appKey, data);
  chave = hmac(chave, cofre.regiao);
  chave = hmac(chave, 's3');
  chave = hmac(chave, 'aws4_request');
  const assinatura = crypto.createHmac('sha256', chave).update(paraAssinar, 'utf8').digest('hex');
  return {
    url: 'https://' + cofre.host + uri,
    headers: {
      Authorization: 'AWS4-HMAC-SHA256 Credential=' + cofre.keyId + '/' + escopo + ', SignedHeaders=' + assinados + ', Signature=' + assinatura,
      'x-amz-content-sha256': 'UNSIGNED-PAYLOAD',
      'x-amz-date': carimbo
    }
  };
}

module.exports = async function (req, res) {
  const caminho = String((req.query && req.query.c) || '');
  if (!caminho || caminho.indexOf('..') !== -1) return res.status(400).send('Imagem inválida.');
  const lista = cofres();
  if (!lista.length) return res.status(503).send('Cofre ainda não ligado.');
  for (const cofre of lista) {
    try {
      const pedido = pedidoAssinado(cofre, caminho);
      const r = await fetch(pedido.url, { headers: pedido.headers });
      if (!r.ok) continue; // ainda não copiada pra este cofre, ou cota dele: tenta o próximo
      const tipo = r.headers.get('content-type') || 'image/jpeg';
      const buf = Buffer.from(await r.arrayBuffer());
      res.setHeader('Content-Type', tipo);
      res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
      res.setHeader('X-FotoMagia-Cofre', cofre.nome);
      return res.send(buf);
    } catch (e) { /* tenta o próximo cofre */ }
  }
  return res.status(404).send('Imagem não encontrada.');
};
