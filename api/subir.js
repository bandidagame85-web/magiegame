// Envia a imagem pros cofres do FotoMagia passando pelo servidor.
// Grava nos dois cofres ligados (Tigris + Backblaze B2) durante a troca;
// basta um aceitar pra imagem não se perder, e a resposta diz quais aceitaram.
const crypto = require('crypto');

function sha256buf(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}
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

async function enviarPara(cofre, caminho, buf, tipo) {
  const uri = '/' + caminho.split('/').map(codificar).join('/');
  const iso = new Date().toISOString().replace(/[-:]/g, '');
  const data = iso.slice(0, 8);
  const carimbo = data + 'T' + iso.slice(9, 15) + 'Z';
  const escopo = data + '/' + cofre.regiao + '/s3/aws4_request';
  const hashCorpo = sha256buf(buf);
  const cabecalhos = 'content-type:' + tipo + '\nhost:' + cofre.host + '\nx-amz-content-sha256:' + hashCorpo + '\nx-amz-date:' + carimbo + '\n';
  const assinados = 'content-type;host;x-amz-content-sha256;x-amz-date';
  const pedidoCanonico = ['PUT', uri, '', cabecalhos, assinados, hashCorpo].join('\n');
  const paraAssinar = ['AWS4-HMAC-SHA256', carimbo, escopo, sha256(pedidoCanonico)].join('\n');
  let chave = hmac('AWS4' + cofre.appKey, data);
  chave = hmac(chave, cofre.regiao);
  chave = hmac(chave, 's3');
  chave = hmac(chave, 'aws4_request');
  const assinatura = crypto.createHmac('sha256', chave).update(paraAssinar, 'utf8').digest('hex');
  const envio = await fetch('https://' + cofre.host + uri, {
    method: 'PUT',
    headers: {
      Authorization: 'AWS4-HMAC-SHA256 Credential=' + cofre.keyId + '/' + escopo + ', SignedHeaders=' + assinados + ', Signature=' + assinatura,
      'Content-Type': tipo,
      'x-amz-content-sha256': hashCorpo,
      'x-amz-date': carimbo
    },
    body: buf
  });
  return envio.ok;
}

module.exports = async function (req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  const lista = cofres();
  if (!lista.length) return res.status(503).json({ erro: 'Cofre ainda não ligado.' });
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ erro: 'Entre na sua conta primeiro.' });
    const r = await fetch(process.env.SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token }
    });
    if (!r.ok) return res.status(401).json({ erro: 'Sessão vencida. Entre de novo.' });
    const usuario = await r.json();

    const caminho = String((req.query && req.query.c) || '');
    if (!caminho || caminho.indexOf(usuario.id + '/') !== 0 || caminho.indexOf('..') !== -1) {
      return res.status(400).json({ erro: 'Caminho inválido.' });
    }
    const partes = [];
    for await (const parte of req) partes.push(parte);
    const buf = Buffer.concat(partes);
    if (!buf.length) return res.status(400).json({ erro: 'Imagem vazia.' });
    const tipo = req.headers['content-type'] || 'image/jpeg';

    const resultados = {};
    await Promise.all(lista.map(async function (cofre) {
      try { resultados[cofre.nome] = await enviarPara(cofre, caminho, buf, tipo); }
      catch (e) { resultados[cofre.nome] = false; }
    }));
    if (!Object.values(resultados).some(Boolean)) {
      return res.status(502).json({ erro: 'Os cofres recusaram o envio.', cofres: resultados });
    }
    return res.status(200).json({
      urlPublica: 'https://magiegame.vercel.app/api/imagem?c=' + encodeURIComponent(caminho),
      cofres: resultados
    });
  } catch (e) {
    return res.status(500).json({ erro: 'Não consegui falar com o cofre.' });
  }
};

module.exports.config = { api: { bodyParser: false } };
