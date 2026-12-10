// Baixa uma imagem pelo endereço (URL) no servidor e devolve ela para o navegador.
// Serve para sites como o Photobucket, que bloqueiam o download direto pelo navegador.
module.exports = async function (req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') return res.status(200).end();
  const url = req.query.url;
  if (!url || !/^https?:\/\//i.test(url)) return res.status(400).send('URL inválida.');
  try {
    // Alguns sites (ex.: Photobucket) mandam a imagem com marca d'água quando o
    // pedido vem sem origem; avisando que o pedido veio do próprio site, eles
    // mandam a imagem limpa, igual aparece no navegador.
    let origem = '';
    try { origem = new URL(url).origin; } catch (e) { origem = ''; }
    const r = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'MagieGame/1.0', 'Referer': origem || 'https://magiegame.vercel.app/' } });
    if (!r.ok) return res.status(502).send('Não consegui baixar essa imagem.');
    const tipo = r.headers.get('content-type') || '';
    if (tipo.indexOf('image/') !== 0) return res.status(400).send('Esse link não é uma imagem.');
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 10 * 1024 * 1024) return res.status(400).send('Imagem muito grande (máximo 10 MB).');
    res.setHeader('Content-Type', tipo);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  } catch (e) {
    res.status(502).send('Não consegui baixar essa imagem.');
  }
};
