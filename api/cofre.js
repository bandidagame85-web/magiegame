// Cofre grande do FotoMagia (Backblaze B2, primeiros 10 GB grátis).
// O navegador pede aqui um link assinado e envia a imagem direto pro cofre.
// As chaves do cofre ficam só nas variáveis do servidor (Vercel), nunca no site.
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

// Link assinado (AWS Signature V4) para PUT ou DELETE no B2 via S3.
function linkAssinado(metodo, caminho) {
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
    ['X-Amz-Expires', '600'],
    ['X-Amz-SignedHeaders', 'host']
  ].map(function (p) { return codificar(p[0]) + '=' + codificar(p[1]); }).join('&');
  const pedidoCanonico = [metodo, uri, consulta, 'host:' + host + '\n', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const paraAssinar = ['AWS4-HMAC-SHA256', carimbo, escopo, sha256(pedidoCanonico)].join('\n');
  let chave = hmac('AWS4' + appKey, data);
  chave = hmac(chave, regiao);
  chave = hmac(chave, 's3');
  chave = hmac(chave, 'aws4_request');
  const assinatura = crypto.createHmac('sha256', chave).update(paraAssinar, 'utf8').digest('hex');
  return {
    urlAssinada: 'https://' + host + uri + '?' + consulta + '&X-Amz-Signature=' + assinatura,
    urlPublica: 'https://magiegame.vercel.app/api/imagem?c=' + encodeURIComponent(caminho)
  };
}

module.exports = async function (req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  if (!process.env.B2_KEY_ID || !process.env.B2_APP_KEY || !process.env.B2_BUCKET || !process.env.B2_REGION) {
    return res.status(503).json({ erro: 'Cofre ainda não ligado.' });
  }
  try {
    // Confirma quem está logado no FotoMagia antes de assinar qualquer envio.
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ erro: 'Entre na sua conta primeiro.' });
    const r = await fetch(process.env.SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token }
    });
    if (!r.ok) return res.status(401).json({ erro: 'Sessão vencida. Entre de novo.' });
    const usuario = await r.json();

    const corpo = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const acao = corpo.acao === 'apagar' ? 'DELETE' : 'PUT';
    const caminho = String(corpo.caminho || '');
    // Cada pessoa só mexe na própria pasta do cofre.
    if (!caminho || caminho.indexOf(usuario.id + '/') !== 0 || caminho.indexOf('..') !== -1) {
      return res.status(400).json({ erro: 'Caminho inválido.' });
    }
    const links = linkAssinado(acao, caminho);
    return res.status(200).json(links);
  } catch (e) {
    return res.status(500).json({ erro: 'Não consegui falar com o cofre.' });
  }
};
