// Serve uma imagem do cofre grande (bucket privado do Backblaze B2).
// O link direto da imagem passa pelo FotoMagia: /api/imagem?c=<caminho>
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

function cabecalhoAssinado(caminho) {
  const keyId = process.env.B2_KEY_ID;
  const appKey = process.env.B2_APP_KEY;
  const bucket = process.env.B2_BUCKET;
  const regiao = process.env.B2_REGION;
  const host = bucket + '.s3.' + regiao + '.backblazeb2.com';
  const agora = new Date();
  const data = agora.toISOString().replace(/[-:]/g, '').slice(0, 8);
  const carimbo = data + 'T' + agora.toISOString().replace(/[-:]/g, '').slice(9, 15) + 'Z';
  const escopo = data + '/' + regiao + '/s3/aws4_request';
  const uri = '/' + caminho.split('/').map(codificar).join('/');
  const cabecalhos = 'host:' + host + '\nx-amz-content-sha256:UNSIGNED-PAYLOAD\nx-amz-date:' + carimbo + '\n';
  const assinados = 'host;x-amz-content-sha256;x-amz-date';
  const pedidoCanonico = ['GET', uri, '', cabecalhos, assinados, 'UNSIGNED-PAYLOAD'].join('\n');
  const paraAssinar = ['AWS4-HMAC-SHA256', carimbo, escopo, sha256(pedidoCanonico)].join('\n');
  let chave = hmac('AWS4' + appKey, data);
  chave = hmac(chave, regiao);
  chave = hmac(chave, 's3');
  chave = hmac(chave, 'aws4_request');
  const assinatura = crypto.createHmac('sha256', chave).update(paraAssinar, 'utf8').digest('hex');
  return {
    url: 'https://' + host + uri,
    headers: {
      Authorization: 'AWS4-HMAC-SHA256 Credential=' + keyId + '/' + escopo + ', SignedHeaders=' + assinados + ', Signature=' + assinatura,
      'x-amz-content-sha256': 'UNSIGNED-PAYLOAD',
      'x-amz-date': carimbo
    }
  };
}

function linkAssinado(caminho) {
  const keyId = process.env.B2_KEY_ID;
  const appKey = process.env.B2_APP_KEY;
  const bucket = process.env.B2_BUCKET;
  const regiao = process.env.B2_REGION;
  const host = bucket + '.s3.' + regiao + '.backblazeb2.com';
  const agora = new Date();
  const data = agora.toISOString().replace(/[-:]/g, '').slice(0, 8);
  const carimbo = data + 'T' + agora.toISOString().replace(/[-:]/g, '').slice(9, 15) + 'Z';
  const escopo = data + '/' + regiao + '/s3/aws4_request';
  const uri = '/' + caminho.split('/').map(codificar).join('/');
  const consulta = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', keyId + '/' + escopo],
    ['X-Amz-Date', carimbo],
    ['X-Amz-Expires', '3600'],
    ['X-Amz-SignedHeaders', 'host']
  ].map(function (p) { return codificar(p[0]) + '=' + codificar(p[1]); }).join('&');
  const pedidoCanonico = ['GET', uri, consulta, 'host:' + host + '\n', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const paraAssinar = ['AWS4-HMAC-SHA256', carimbo, escopo, sha256(pedidoCanonico)].join('\n');
  let chave = hmac('AWS4' + appKey, data);
  chave = hmac(chave, regiao);
  chave = hmac(chave, 's3');
  chave = hmac(chave, 'aws4_request');
  const assinatura = crypto.createHmac('sha256', chave).update(paraAssinar, 'utf8').digest('hex');
  return 'https://' + host + uri + '?' + consulta + '&X-Amz-Signature=' + assinatura;
}

module.exports = async function (req, res) {
  const caminho = String((req.query && req.query.c) || '');
  if (!caminho || caminho.indexOf('..') !== -1) return res.status(400).send('Imagem inválida.');
  if (!process.env.B2_KEY_ID) return res.status(503).send('Cofre ainda não ligado.');
  try {
    const pedido = cabecalhoAssinado(caminho);
    const r = await fetch(pedido.url, { headers: pedido.headers });
    if (!r.ok) { const detalhe = (await r.text()).slice(0, 500); return res.status(404).send('Imagem não encontrada. Cofre respondeu ' + r.status + ': ' + detalhe); }
    const tipo = r.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('Content-Type', tipo);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buf);
  } catch (e) {
    res.status(502).send('Não consegui abrir essa imagem.');
  }
};
