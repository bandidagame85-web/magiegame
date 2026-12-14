// Envia a imagem pro cofre grande passando pelo servidor do FotoMagia.
// (O envio direto do navegador esbarrou na permissão do cofre; por aqui é garantido.)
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

module.exports = async function (req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  if (!process.env.B2_KEY_ID || !process.env.B2_APP_KEY || !process.env.B2_BUCKET || !process.env.B2_REGION) {
    return res.status(503).json({ erro: 'Cofre ainda não ligado.' });
  }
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

    const bucket = process.env.B2_BUCKET;
    const regiao = process.env.B2_REGION;
    const host = bucket + '.s3.' + regiao + '.backblazeb2.com';
    const uri = '/' + caminho.split('/').map(codificar).join('/');
    const agora = new Date();
    const data = agora.toISOString().replace(/[-:]/g, '').slice(0, 8);
    const carimbo = data + 'T' + agora.toISOString().replace(/[-:]/g, '').slice(9, 15) + 'Z';
    const escopo = data + '/' + regiao + '/s3/aws4_request';
    const hashCorpo = sha256buf(buf);
    const tipo = req.headers['content-type'] || 'image/jpeg';
    const cabecalhos = 'content-type:' + tipo + '\nhost:' + host + '\nx-amz-content-sha256:' + hashCorpo + '\nx-amz-date:' + carimbo + '\n';
    const assinados = 'content-type;host;x-amz-content-sha256;x-amz-date';
    const pedidoCanonico = ['PUT', uri, '', cabecalhos, assinados, hashCorpo].join('\n');
    const paraAssinar = ['AWS4-HMAC-SHA256', carimbo, escopo, sha256(pedidoCanonico)].join('\n');
    let chave = hmac('AWS4' + process.env.B2_APP_KEY, data);
    chave = hmac(chave, regiao);
    chave = hmac(chave, 's3');
    chave = hmac(chave, 'aws4_request');
    const assinatura = crypto.createHmac('sha256', chave).update(paraAssinar, 'utf8').digest('hex');
    const autorizacao = 'AWS4-HMAC-SHA256 Credential=' + process.env.B2_KEY_ID + '/' + escopo +
      ', SignedHeaders=' + assinados + ', Signature=' + assinatura;

    const envio = await fetch('https://' + host + uri, {
      method: 'PUT',
      headers: {
        Authorization: autorizacao,
        'Content-Type': tipo,
        'x-amz-content-sha256': hashCorpo,
        'x-amz-date': carimbo
      },
      body: buf
    });
    if (!envio.ok) {
      const detalhe = (await envio.text()).slice(0, 200);
      return res.status(502).json({ erro: 'O cofre recusou: ' + envio.status + ' ' + detalhe });
    }
    return res.status(200).json({
      urlPublica: 'https://magiegame.vercel.app/api/imagem?c=' + encodeURIComponent(caminho)
    });
  } catch (e) {
    return res.status(500).json({ erro: 'Não consegui falar com o cofre.' });
  }
};

module.exports.config = { api: { bodyParser: false } };
