function confirmarExclusao(texto) {
  return new Promise(function (resolve) {
    const fundo = document.createElement('div');
    fundo.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px';
    const caixa = document.createElement('div');
    caixa.style.cssText = 'background:#fff;color:#111;border-radius:16px;padding:24px;max-width:420px;width:100%;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.35)';
    const pergunta = document.createElement('p');
    pergunta.textContent = texto;
    pergunta.style.cssText = 'font-size:19px;line-height:1.45;margin:0 0 20px';
    const botoes = document.createElement('div');
    botoes.style.cssText = 'display:flex;gap:12px;justify-content:center;flex-wrap:wrap';
    const cancelar = document.createElement('button');
    cancelar.type = 'button';
    cancelar.textContent = 'Cancelar';
    cancelar.style.cssText = 'font-size:17px;padding:12px 22px;border-radius:10px;border:2px solid #555;background:#fff;color:#111;cursor:pointer';
    const excluir = document.createElement('button');
    excluir.type = 'button';
    excluir.textContent = 'Sim, excluir';
    excluir.style.cssText = 'font-size:17px;padding:12px 22px;border-radius:10px;border:2px solid #b91c1c;background:#b91c1c;color:#fff;cursor:pointer';
    function fechar(resposta) {
      document.removeEventListener('keydown', aoTeclar);
      fundo.remove();
      resolve(resposta);
    }
    function aoTeclar(e) { if (e.key === 'Escape') fechar(false); }
    cancelar.addEventListener('click', function () { fechar(false); });
    excluir.addEventListener('click', function () { fechar(true); });
    fundo.addEventListener('click', function (e) { if (e.target === fundo) fechar(false); });
    document.addEventListener('keydown', aoTeclar);
    botoes.appendChild(cancelar);
    botoes.appendChild(excluir);
    caixa.appendChild(pergunta);
    caixa.appendChild(botoes);
    fundo.appendChild(caixa);
    document.body.appendChild(fundo);
    cancelar.focus();
  });
}
// ============================================================
// FotoMagia — aplicativo (Minhas imagens)
// Usa Supabase Auth + Postgres + Storage.
// ============================================================
const cfg = window.MAGIE_GAME_CONFIG || {};
const configurado = cfg.SUPABASE_URL && cfg.SUPABASE_URL.indexOf('COLOQUE_AQUI') === -1
  && cfg.SUPABASE_ANON_KEY && cfg.SUPABASE_ANON_KEY.indexOf('COLOQUE_AQUI') === -1;

let sb = null;
let usuario = null;
let perfil = null;
let galerias = [];
let imagensAtuais = [];
let galeriaAtual = null;
let modoSelecao = false;
let selecionadas = new Set();
let indiceView = 0;
let imagensVisiveis = 60; // mostra em lotes: pasta de 500 nao trava a abertura
let imagemEmEdicao = null;

function $(id) { return document.getElementById(id); }
function erro(msg) {
  const el = $('erro-app');
  el.textContent = msg;
  el.style.display = 'block';
  setTimeout(function () { el.style.display = 'none'; }, 6000);
}
function ok(msg) {
  const el = $('ok-app');
  el.textContent = msg;
  el.style.display = 'block';
  setTimeout(function () { el.style.display = 'none'; }, 4000);
}
function urlPublica(path) {
  // Imagem no cofre grande já guarda o link direto completo.
  if (path && path.indexOf('http') === 0) return path.replace('https://magiegame.vercel.app', window.location.origin);
  return sb.storage.from('images').getPublicUrl(path).data.publicUrl;
}
// Envia pro cofre grande (10 GB grátis). Se ele não estiver ligado ou falhar,
// devolve null e o envio cai no armazenamento antigo, sem perder a imagem.

function urlMiniatura(path) {
  const url = urlPublica(path);
  if (url.indexOf('/api/imagem?c=') !== -1) return url + '.mini.jpg';
  return url;
}
async function subirMiniatura(caminho, blob, token) {
  try {
    if (!blob || (blob.type && blob.type.indexOf('image/') !== 0)) return;
    const bmp = await createImageBitmap(blob);
    const escala = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bmp.width * escala));
    canvas.height = Math.max(1, Math.round(bmp.height * escala));
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const mini = await new Promise(function (res) { canvas.toBlob(res, 'image/jpeg', 0.82); });
    if (!mini) return;
    await fetch('/api/subir?c=' + encodeURIComponent(caminho + '.mini.jpg'), {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg', Authorization: 'Bearer ' + token },
      body: mini
    });
  } catch (e) { /* miniatura é economia, não pode travar o envio */ }
}

async function subirParaCofre(caminho, blob, tipo) {
  try {
    const sessao = await sb.auth.getSession();
    const token = sessao.data.session && sessao.data.session.access_token;
    if (!token) return null;
    // Até 4 MB vai pelo servidor do FotoMagia (garantido); maior que isso, direto.
    if (blob.size <= 4000000) {
      const rs = await fetch('/api/subir?c=' + encodeURIComponent(caminho), {
        method: 'POST',
        headers: { 'Content-Type': tipo || 'image/jpeg', Authorization: 'Bearer ' + token },
        body: blob
      });
      if (rs.ok) { const u = (await rs.json()).urlPublica; await subirMiniatura(caminho, blob, token); return u; }
    }
    const r = await fetch('/api/cofre', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ acao: 'enviar', caminho: caminho })
    });
    if (!r.ok) return null;
    const links = await r.json();
    const envio = await fetch(links.urlAssinada, {
      method: 'PUT',
      headers: { 'Content-Type': tipo || 'image/jpeg' },
      body: blob
    });
    if (!envio.ok) return null;
    await subirMiniatura(caminho, blob, token);
    return links.urlPublica;
  } catch (e) { return null; }
}
async function apagarDoCofre(url) {
  try {
    const caminho = new URL(url).searchParams.get('c') || decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
    const sessao = await sb.auth.getSession();
    const token = sessao.data.session && sessao.data.session.access_token;
    if (!token) return;
    const r = await fetch('/api/cofre', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ acao: 'apagar', caminho: caminho })
    });
    if (!r.ok) return;
    const links = await r.json();
    await fetch(links.urlAssinada, { method: 'DELETE' });
  } catch (e) { /* apagar o registro continua mesmo se o cofre falhar */ }
}
function nomeSeguro(nome) {
  return nome.replace(/[^a-zA-Z0-9._-]/g, '_');
}
function copiar(texto, botao) {
  navigator.clipboard.writeText(texto).then(function () {
    if (botao) { const t = botao.textContent; botao.textContent = 'Copiado!'; setTimeout(function () { botao.textContent = t; }, 1500); }
  });
}

if (!configurado) {
  $('aviso-config').style.display = 'block';
} else if (!window.supabase) {
  $('aviso-config').style.display = 'block';
} else {
  try {
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { storage: window.sessionStorage } });
    iniciar();
  } catch (err) {
    $('aviso-config').style.display = 'block';
  }
}

async function iniciar() {
  const sessao = await sb.auth.getSession();
  if (!sessao.data.session) { window.location.href = 'entrar.html'; return; }
  usuario = sessao.data.session.user;
  const p = await sb.from('profiles').select('*').eq('id', usuario.id).single();
  perfil = p.data || { display_name: usuario.email.split('@')[0] };
  $('nome-usuario').textContent = perfil.display_name || usuario.email;
  await carregarGalerias();
  const m = window.location.hash.match(/galeria=([^&]+)/);
  if (m) { const g = galerias.find(function (x) { return x.id === decodeURIComponent(m[1]); }); if (g) await abrirGaleria(g); }
}

// ---------- Conta ----------
$('btn-sair').addEventListener('click', async function () {
  await sb.auth.signOut();
  window.location.href = 'index.html';
});
// ---------- Minha conta ----------
$('nome-usuario').addEventListener('click', function () {
  $('conta-nome').value = perfil.display_name || '';
  $('conta-email').textContent = usuario.email || '';
  $('confirmar-excluir').style.display = 'none';
  $('status-conta').textContent = '';
  $('status-feedback').textContent = '';
  abrirModal('modal-conta');
});
$('fechar-conta').addEventListener('click', function () { fecharModal('modal-conta'); });
$('btn-salvar-nome').addEventListener('click', async function () {
  const novo = $('conta-nome').value.trim();
  if (!novo) return erro('Escreva um nome.');
  const r = await sb.from('profiles').update({ display_name: novo }).eq('id', usuario.id);
  if (r.error) return erro('Não deu para trocar o nome: ' + r.error.message);
  perfil.display_name = novo;
  $('nome-usuario').textContent = novo;
  ok('Nome trocado.');
});
$('btn-enviar-feedback').addEventListener('click', async function () {
  const texto = $('feedback-texto').value.trim();
  if (!texto) return erro('Escreva seu feedback primeiro.');
  const r = await sb.from('feedback').insert({ user_id: usuario.id, mensagem: texto });
  if (r.error) return erro('Não deu para enviar: ' + r.error.message);
  $('feedback-texto').value = '';
  $('status-feedback').textContent = 'Obrigada pelo feedback!';
});
$('btn-excluir-conta').addEventListener('click', function () {
  $('confirmar-excluir').style.display = 'block';
});
$('btn-cancelar-excluir').addEventListener('click', function () {
  $('confirmar-excluir').style.display = 'none';
});
$('btn-confirmar-excluir').addEventListener('click', async function () {
  $('status-conta').textContent = 'Excluindo sua conta... aguarde.';
  try {
    const lista = await sb.from('images').select('file_path').eq('user_id', usuario.id);
    const caminhos = (lista.data || []).map(function (i) { return i.file_path; }).filter(function (p) { return p && p.indexOf('http') !== 0; });
    if (caminhos.length) await sb.storage.from('images').remove(caminhos);
    const r = await sb.rpc('delete_own_account');
    if (r.error) throw new Error(r.error.message);
    await sb.auth.signOut();
    window.location.href = 'entrar.html';
  } catch (err) {
    $('status-conta').textContent = 'Não deu para excluir: ' + err.message;
  }
});

// ---------- Galerias ----------
async function carregarGalerias() {
  const vazio = $('vazio-galerias');
  if (!galerias.length) { vazio.textContent = 'Carregando suas pastas…'; vazio.style.display = 'block'; }
  const r = await sb.from('galleries').select('*').eq('user_id', usuario.id).order('created_at', { ascending: false });
  if (r.error) { vazio.textContent = 'Não consegui carregar suas pastas. Recarregue a página.'; return erro('Não consegui carregar suas galerias: ' + r.error.message); }
  galerias = r.data || [];
  galerias.forEach(function (g) { g._total = '…'; g._capa = null; });
  mostrarGalerias(); // mostra as pastas já, sem esperar as capas
  // Uma consulta só para todas as imagens (antes era uma por pasta: demorava muito)
  // Busca em páginas de 1000: sem isso o banco corta a lista e pasta aparece zerada
  const todas = [];
  for (let inicio = 0; ; inicio += 1000) {
    const imgs = await sb.from('images').select('gallery_id,file_path,is_cover').eq('user_id', usuario.id).order('id', { ascending: true }).range(inicio, inicio + 999);
    if (imgs.error || !imgs.data || !imgs.data.length) break;
    todas.push.apply(todas, imgs.data);
    if (imgs.data.length < 1000) break;
  }
  const porGaleria = {};
  todas.forEach(function (i) { (porGaleria[i.gallery_id] = porGaleria[i.gallery_id] || []).push(i); });
  galerias.forEach(function (g) {
    const lista = porGaleria[g.id] || [];
    g._total = lista.length;
    const capa = lista.find(function (i) { return i.is_cover; }) || lista[0];
    g._capa = capa ? urlMiniatura(capa.file_path) : null;
    g._capaCheia = capa ? urlPublica(capa.file_path) : null;
  });
  mostrarGalerias();
}

function mostrarGalerias() {
  const busca = ($('busca-galeria').value || '').toLowerCase();
  const grade = $('grade-galerias');
  grade.innerHTML = '';
  const lista = galerias.filter(function (g) { return g.name.toLowerCase().includes(busca); });
  $('vazio-galerias').style.display = lista.length ? 'none' : 'block';
  for (const g of lista) {
    const botao = document.createElement('div');
    botao.className = 'quadrado';
    botao.innerHTML =
      (g._capa ? '<img loading="lazy" decoding="async" src="' + g._capa + '" onerror="this.onerror=null;this.src=\'' + (g._capaCheia || '') + '\'" alt="">' : '<div class="capa-vazia">Sem capa</div>') +
      '<div class="info"><div class="nome"></div><div class="contagem">' + g._total + ' imagem(ns)</div></div>' +
      '<div class="acoes"><button class="mini-btn" type="button">Configurações</button></div>';
    botao.querySelector('.nome').textContent = g.name;
    botao.addEventListener('click', function () { abrirGaleria(g); });
    botao.querySelector('.mini-btn').addEventListener('click', function (e) {
      e.stopPropagation();
      configurarGaleria(g);
    });
    grade.appendChild(botao);
  }
}

$('busca-galeria').addEventListener('input', mostrarGalerias);

$('btn-criar-galeria').addEventListener('click', async function () {
  const nome = $('nome-galeria').value.trim();
  if (!nome) return erro('Escreva o nome da galeria primeiro.');
  const r = await sb.from('galleries').insert({ user_id: usuario.id, name: nome }).select().single();
  if (r.error) return erro('Não deu para criar a galeria: ' + r.error.message);
  $('nome-galeria').value = '';
  ok('Galeria criada.');
  await carregarGalerias();
  // Garante que a pasta nova aparece na lista mesmo se a primeira leitura vier antes dela:
  await new Promise(function (res) { setTimeout(res, 800); });
  await carregarGalerias();
});

let galeriaEmEdicao = null;

async function configurarGaleria(g) {
  galeriaEmEdicao = g;
  $('gal-nome').value = g.name;
  abrirModal('modal-galeria');
}

$('fechar-galeria').addEventListener('click', function () { fecharModal('modal-galeria'); });

$('btn-salvar-galeria').addEventListener('click', async function () {
  if (!galeriaEmEdicao) return;
  const novo = $('gal-nome').value.trim();
  if (novo === '') return erro('O nome não pode ficar vazio.');
  const r = await sb.from('galleries').update({ name: novo }).eq('id', galeriaEmEdicao.id);
  if (r.error) return erro(r.error.message);
  fecharModal('modal-galeria');
  galeriaEmEdicao = null;
  if (galeriaAtual) { galeriaAtual.name = novo; $('nome-galeria-atual').textContent = novo; $('titulo-galeria').textContent = novo; }
  await carregarGalerias();
});

async function removerGaleria(g) {
  if (!(await confirmarExclusao('Remover a galeria "' + g.name + '" e TODAS as imagens dela? Isso não tem volta.'))) return;
  const r = await sb.from('galleries').delete().eq('id', g.id);
  if (r.error) return erro(r.error.message);
  if (galeriaAtual && galeriaAtual.id === g.id) {
    galeriaAtual = null;
    $('tela-galeria').style.display = 'none';
    $('tela-galerias').style.display = 'block';
  }
  await carregarGalerias();
}

$('btn-excluir-galeria-modal').addEventListener('click', async function () {
  if (!galeriaEmEdicao) return;
  fecharModal('modal-galeria');
  const g = galeriaEmEdicao;
  galeriaEmEdicao = null;
  await removerGaleria(g);
});

// ---------- Dentro da galeria ----------
async function abrirGaleria(g) {
  if (modoSelecao) sairSelecao();
  galeriaAtual = g;
  history.replaceState(null, '', '#galeria=' + encodeURIComponent(g.id));
  $('tela-galerias').style.display = 'none';
  $('tela-galeria').style.display = 'block';
  $('nome-galeria-atual').textContent = g.name;
  $('titulo-galeria').textContent = g.name;
  await carregarImagens();
}

$('voltar-galerias').addEventListener('click', async function (e) {
  e.preventDefault();
  galeriaAtual = null;
  history.replaceState(null, '', window.location.pathname);
  $('tela-galeria').style.display = 'none';
  $('tela-galerias').style.display = 'block';
  await carregarGalerias();
});

async function carregarImagens() {
  imagensVisiveis = 60;
  imagensAtuais = [];
  for (let inicio = 0; ; inicio += 1000) {
    const r = await sb.from('images').select('*').eq('gallery_id', galeriaAtual.id).order('created_at', { ascending: false }).order('id', { ascending: false }).range(inicio, inicio + 999);
    if (r.error) return erro('Não consegui carregar as imagens: ' + r.error.message);
    imagensAtuais = imagensAtuais.concat(r.data || []);
    if (!r.data || r.data.length < 1000) break;
  }
  $('total-imagens').textContent = '(' + imagensAtuais.length + ' imagens)';
  mostrarImagens();
}

function mostrarImagens() {
  const grade = $('grade-imagens');
  grade.innerHTML = '';
  const lista = imagensAtuais.slice(0, imagensVisiveis);
  $('vazio-imagens').style.display = lista.length ? 'none' : 'block';
  lista.forEach(function (img, idx) {
    const url = urlPublica(img.file_path);
    const cartao = document.createElement('div');
    cartao.className = 'quadrado';
    cartao.innerHTML =
      '<div class="caixinha">✓</div>' +
      '<img loading="lazy" decoding="async" src="' + urlMiniatura(img.file_path) + '" onerror="this.onerror=null;this.src=\'' + url + '\'" alt="">' +
      '<div class="info"><div class="nome"></div></div>' +
      '<div class="acoes">' +
      '<button class="mini-btn" type="button" data-a="config">Configurações</button>' +
      '<button class="mini-btn" type="button" data-a="compartilhar">Compartilhar</button>' +
      '</div>';
    cartao.querySelector('.nome').textContent = img.file_name || img.original_name || 'Imagem';
    if (selecionadas.has(img.id)) cartao.classList.add('selecionada');
    cartao.querySelector('.caixinha').addEventListener('click', function (e) {
      e.stopPropagation();
      if (!modoSelecao) { modoSelecao = true; document.body.classList.add('selecionando'); $('barra-selecao').style.display = 'flex'; $('btn-selecionar').textContent = 'Cancelar seleção'; preencherSelectGaleria('sel-pasta', null); }
      if (selecionadas.has(img.id)) { selecionadas.delete(img.id); cartao.classList.remove('selecionada'); }
      else { selecionadas.add(img.id); cartao.classList.add('selecionada'); }
      atualizarBarraSelecao();
    });
    cartao.querySelector('img').addEventListener('click', function () {
      if (modoSelecao) {
        if (selecionadas.has(img.id)) { selecionadas.delete(img.id); cartao.classList.remove('selecionada'); }
        else { selecionadas.add(img.id); cartao.classList.add('selecionada'); }
        atualizarBarraSelecao();
      } else abrirVisualizador(idx);
    });
    cartao.querySelector('[data-a="config"]').addEventListener('click', function (e) { e.stopPropagation(); abrirConfigImagem(img); });
    cartao.querySelector('[data-a="compartilhar"]').addEventListener('click', function (e) { e.stopPropagation(); abrirCompartilhar(url, img.file_name || img.original_name || 'Imagem'); });
    grade.appendChild(cartao);
  });
  const antigo = document.getElementById('btn-mais-imagens');
  if (antigo) antigo.remove();
  if (imagensAtuais.length > imagensVisiveis) {
    const mais = document.createElement('button');
    mais.id = 'btn-mais-imagens';
    mais.type = 'button';
    mais.className = 'btn';
    mais.style.display = 'block';
    mais.style.margin = '18px auto';
    mais.textContent = 'Mostrar mais imagens (' + imagensVisiveis + ' de ' + imagensAtuais.length + ')';
    mais.addEventListener('click', function () { imagensVisiveis += 60; mostrarImagens(); });
    grade.after(mais);
  }
}


// ---------- Seleção em lote ----------
function atualizarBarraSelecao() {
  $('qtd-selecionadas').textContent = selecionadas.size + (selecionadas.size === 1 ? ' selecionada' : ' selecionadas');
}
function entrarSelecao() {
  modoSelecao = true; selecionadas.clear();
  document.body.classList.add('selecionando');
  $('barra-selecao').style.display = 'flex';
  $('btn-selecionar').textContent = 'Cancelar seleção';
  preencherSelectGaleria('sel-pasta', null);
  atualizarBarraSelecao(); mostrarImagens();
}
function sairSelecao() {
  modoSelecao = false; selecionadas.clear();
  document.body.classList.remove('selecionando');
  $('barra-selecao').style.display = 'none';
  $('btn-selecionar').textContent = 'Selecionar';
  mostrarImagens();
}
$('btn-selecionar').addEventListener('click', function () { modoSelecao ? sairSelecao() : entrarSelecao(); });
$('sel-cancelar').addEventListener('click', sairSelecao);
$('sel-todas').addEventListener('click', function () {
  imagensAtuais.forEach(function (i) { selecionadas.add(i.id); });
  atualizarBarraSelecao(); mostrarImagens();
});
$('sel-500').addEventListener('click', function () {
  selecionadas.clear();
  imagensAtuais.slice(0, 500).forEach(function (i) { selecionadas.add(i.id); });
  atualizarBarraSelecao(); mostrarImagens();
});
function imagensSelecionadas() { return imagensAtuais.filter(function (i) { return selecionadas.has(i.id); }); }
$('sel-mover').addEventListener('click', async function () {
  const lista = imagensSelecionadas(); if (!lista.length) return erro('Selecione pelo menos uma imagem.');
  const destino = $('sel-pasta').value; if (!destino) return erro('Escolha a pasta de destino.');
  const r = await sb.from('images').update({ gallery_id: destino }).in('id', lista.map(function (i) { return i.id; }));
  if (r.error) return erro(r.error.message);
  ok(lista.length + ' imagem(ns) movida(s).'); sairSelecao(); await carregarImagens();
});
$('sel-copiar').addEventListener('click', async function () {
  const lista = imagensSelecionadas(); if (!lista.length) return erro('Selecione pelo menos uma imagem.');
  const destino = $('sel-pasta').value; if (!destino) return erro('Escolha a pasta de destino.');
  let feitas = 0;
  for (const img of lista) {
    try {
      const resp = await fetch(urlPublica(img.file_path));
      if (!resp.ok) throw new Error('não consegui baixar a imagem');
      const blob = await resp.blob();
      const caminho = usuario.id + '/' + destino + '/' + Date.now() + '-' + nomeSeguro(img.file_name || 'imagem.png');
      let guardadoEm = await subirParaCofre(caminho, blob, blob.type || img.mime_type);
      if (!guardadoEm) {
        const up = await sb.storage.from('images').upload(caminho, blob, { contentType: blob.type || img.mime_type || 'image/png', upsert: false });
        if (up.error) throw new Error(up.error.message);
        guardadoEm = caminho;
      }
      const ins = await sb.from('images').insert({ user_id: usuario.id, gallery_id: destino, file_name: img.file_name, file_path: guardadoEm, original_name: img.original_name, size_bytes: blob.size, mime_type: blob.type || img.mime_type, expires_at: null });
      if (ins.error) throw new Error(ins.error.message);
      feitas++;
    } catch (e) { erro('Erro ao copiar ' + (img.file_name || '') + ': ' + e.message); }
  }
  ok(feitas + ' imagem(ns) copiada(s).'); sairSelecao();
});
$('sel-excluir').addEventListener('click', async function () {
  const lista = imagensSelecionadas(); if (!lista.length) return erro('Selecione pelo menos uma imagem.');
  if (!(await confirmarExclusao('Excluir ' + lista.length + ' imagem(ns) de uma vez? Isso não tem volta.'))) return;
  for (const img of lista) {
    if (img.file_path && img.file_path.indexOf('http') === 0) await apagarDoCofre(img.file_path);
    else if (img.file_path) await sb.storage.from('images').remove([img.file_path]);
  }
  const r = await sb.from('images').delete().in('id', lista.map(function (i) { return i.id; }));
  if (r.error) return erro(r.error.message);
  ok(lista.length + ' imagem(ns) excluída(s).'); sairSelecao(); await carregarImagens();
});

$('btn-config-galeria').addEventListener('click', function () { if (galeriaAtual) configurarGaleria(galeriaAtual); });

// v23: Baixar galeria gera UM zip com os nomes originais (cópia de segurança)
const tabelaCrc = (function () {
  const t = [];
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
  return t;
})();
function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = tabelaCrc[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
$('btn-baixar-galeria').addEventListener('click', async function () {
  if (!imagensAtuais.length) return erro('Esta galeria não tem imagens para baixar.');
  const btn = $('btn-baixar-galeria'); btn.disabled = true;
  const enc = new TextEncoder();
  const partes = [], central = [];
  let deslocamento = 0, feitas = 0, falhas = 0;
  const usados = {};
  for (const img of imagensAtuais) {
    try {
      const resp = await fetch(urlPublica(img.file_path));
      if (!resp.ok) throw new Error('nao abriu');
      const dados = new Uint8Array(await resp.arrayBuffer());
      let nome = img.file_name || img.original_name || 'imagem.png';
      if (usados[nome]) { const p = nome.lastIndexOf('.'); nome = (p > 0 ? nome.slice(0, p) + '-' + (++usados[nome]) + nome.slice(p) : nome + '-' + (++usados[nome])); }
      else usados[nome] = 1;
      const nomeBytes = enc.encode(nome);
      const crc = crc32(dados);
      const cab = new DataView(new ArrayBuffer(30));
      cab.setUint32(0, 0x04034b50, true); cab.setUint16(4, 20, true); cab.setUint16(6, 0x0800, true);
      cab.setUint16(8, 0, true); cab.setUint16(10, 0, true); cab.setUint16(12, 0x21, true);
      cab.setUint32(14, crc, true); cab.setUint32(18, dados.length, true); cab.setUint32(22, dados.length, true);
      cab.setUint16(26, nomeBytes.length, true); cab.setUint16(28, 0, true);
      partes.push(new Uint8Array(cab.buffer), nomeBytes, dados);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
      cen.setUint16(10, 0, true); cen.setUint16(12, 0, true); cen.setUint16(14, 0x21, true);
      cen.setUint32(16, crc, true); cen.setUint32(20, dados.length, true); cen.setUint32(24, dados.length, true);
      cen.setUint16(28, nomeBytes.length, true); cen.setUint32(42, deslocamento, true);
      central.push(new Uint8Array(cen.buffer), nomeBytes);
      deslocamento += 30 + nomeBytes.length + dados.length;
      feitas++;
    } catch (e) { falhas++; }
    if ((feitas + falhas) % 25 === 0) ok('Preparando o zip: ' + (feitas + falhas) + ' de ' + imagensAtuais.length + '...');
  }
  const tamCentral = central.reduce(function (s, p) { return s + p.length; }, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, feitas, true); fim.setUint16(10, feitas, true);
  fim.setUint32(12, tamCentral, true); fim.setUint32(16, deslocamento, true);
  const zip = new Blob(partes.concat(central, [new Uint8Array(fim.buffer)]), { type: 'application/zip' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(zip);
  a.download = (galeriaAtual && galeriaAtual.name ? galeriaAtual.name : 'galeria') + '.zip';
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  btn.disabled = false;
  ok('Zip pronto: ' + feitas + ' imagem(ns) com os nomes originais' + (falhas ? ', ' + falhas + ' não abriram e ficaram de fora' : '') + '.');
});

$('btn-compartilhar-galeria').addEventListener('click', function () {
  const link = window.location.origin + window.location.pathname + '?galeria=' + galeriaAtual.id;
  copiar(link);
  ok('Link da galeria copiado. Quem abrir o link precisa ter conta para ver suas imagens — as galerias são só suas.');
});

// ---------- Upload ----------
function abrirModal(id) { $(id).classList.add('aberto'); }
function fecharModal(id) { $(id).classList.remove('aberto'); }

// Clicar fora da caixinha fecha ela (vale para todas as janelinhas)
document.querySelectorAll('.modal').forEach(function (m) {
  m.addEventListener('click', function (e) {
    if (e.target === m) m.classList.remove('aberto');
  });
});

// Clicar fora da imagem no visualizador fecha ele também
$('visualizador').addEventListener('click', function (e) {
  if (e.target.tagName === 'IMG') return;
  if (e.target.closest && e.target.closest('button')) return;
  fecharVisualizador();
});

$('menu-enviar').addEventListener('click', function (e) { e.preventDefault(); abrirEnvio(); });
$('btn-enviar').addEventListener('click', abrirEnvio);

// Preenche a lista de pastas dentro da janelinha de envio (para escolher onde a imagem vai)
function preencherSelectGaleria(selectId, selecionada) {
  const sel = $(selectId);
  sel.innerHTML = '';
  galerias.forEach(function (g) {
    const op = document.createElement('option');
    op.value = g.id; op.textContent = g.name;
    if (selecionada && g.id === selecionada) op.selected = true;
    sel.appendChild(op);
  });
  if (!selecionada && galerias.length) sel.value = galerias[0].id;
}

function abrirEnvio() {
  if (!galerias.length) return erro('Crie uma galeria primeiro.');
  preencherSelectGaleria('enviar-galeria', galeriaAtual ? galeriaAtual.id : null);
  $('status-envio').textContent = '';
  abrirModal('modal-enviar');
}
$('fechar-enviar').addEventListener('click', function () { fecharModal('modal-enviar'); });
$('btn-escolher').addEventListener('click', function () { $('input-arquivos').click(); });

const area = $('area-arrastar');
['dragover', 'dragenter'].forEach(function (ev) {
  area.addEventListener(ev, function (e) { e.preventDefault(); area.classList.add('arrastando'); });
});
['dragleave', 'drop'].forEach(function (ev) {
  area.addEventListener(ev, function (e) { e.preventDefault(); area.classList.remove('arrastando'); });
});
area.addEventListener('drop', function (e) { enviarArquivos(e.dataTransfer.files); });
$('input-arquivos').addEventListener('change', function (e) { enviarArquivos(e.target.files); });

async function enviarArquivos(arquivos) {
  if (!arquivos || !arquivos.length) return;
  const gid = $('enviar-galeria').value;
  if (!gid) return erro('Escolha uma galeria primeiro.');
  const maxLado = parseInt($('tamanho').value, 10);
  for (const arquivo of arquivos) {
    $('status-envio').textContent = 'Enviando ' + arquivo.name + '…';
    try {
      // GIF animado não passa pelo redimensionar: o desenho congela no 1º quadro e mata a animação
      const blob = (maxLado && arquivo.type !== 'image/gif') ? await redimensionar(arquivo, maxLado) : arquivo;
      const caminho = usuario.id + '/' + gid + '/' + Date.now() + '-' + nomeSeguro(arquivo.name);
      let guardadoEm = await subirParaCofre(caminho, blob, arquivo.type);
      if (!guardadoEm) {
        const up = await sb.storage.from('images').upload(caminho, blob, { contentType: arquivo.type || 'image/jpeg', upsert: false });
        if (up.error) throw new Error(up.error.message);
        guardadoEm = caminho;
      }
      const expires = null; // sem prazo de validade, sempre
      const ins = await sb.from('images').insert({
        user_id: usuario.id,
        gallery_id: gid,
        file_name: arquivo.name,
        file_path: guardadoEm,
        original_name: arquivo.name,
        size_bytes: blob.size,
        mime_type: arquivo.type,
        expires_at: expires
      });
      if (ins.error) throw new Error(ins.error.message);
    } catch (e2) {
      erro('Erro ao enviar ' + arquivo.name + ': ' + e2.message);
    }
  }
  $('status-envio').textContent = 'Pronto! Imagens enviadas.';
  fecharModal('modal-enviar');
  if (galeriaAtual && galeriaAtual.id === gid) await carregarImagens();
  else await carregarGalerias();
}

function redimensionar(arquivo, maxLado) {
  return new Promise(function (resolve, reject) {
    const img = new Image();
    const leitor = new FileReader();
    leitor.onload = function () { img.src = leitor.result; };
    leitor.onerror = reject;
    img.onload = function () {
      let w = img.width, h = img.height;
      if (w > maxLado || h > maxLado) {
        const escala = Math.min(maxLado / w, maxLado / h);
        w = Math.round(w * escala); h = Math.round(h * escala);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      canvas.toBlob(function (b) { resolve(b || arquivo); }, arquivo.type || 'image/jpeg', 0.9);
    };
    img.onerror = function () { resolve(arquivo); };
    leitor.readAsDataURL(arquivo);
  });
}

// ---------- Enviar via URL ----------
function abrirUrl() {
  if (!galerias.length) return erro('Crie uma galeria primeiro.');
  preencherSelectGaleria('url-galeria', galeriaAtual ? galeriaAtual.id : null);
  $('status-url').textContent = '';
  abrirModal('modal-url');
}
$('menu-enviar-url').addEventListener('click', function (e) { e.preventDefault(); abrirUrl(); });
$('fechar-url').addEventListener('click', function () { fecharModal('modal-url'); });
async function enviarUmaUrl(url, gid) {
  // 1) primeiro pelo nosso servidor: ele pede a imagem avisando a origem,
  // e alguns sites (ex.: Photobucket) mandam a versão limpa, sem marca d'água.
  let resp = await fetch('/api/baixar-imagem?url=' + encodeURIComponent(url)).catch(function () { return null; });
  // 2) se o servidor não conseguiu, tenta baixar direto no navegador
  if (!resp || !resp.ok) {
    resp = await fetch(url).catch(function () { return null; });
  }
  // 3) se o link é http, tenta a versão https dele
  if ((!resp || !resp.ok) && url.indexOf('http://') === 0) {
    resp = await fetch(url.replace('http://', 'https://')).catch(function () { return null; });
  }
  if (!resp || !resp.ok) throw new Error('não consegui baixar');
  const blob = await resp.blob();
  const nome = url.split('/').pop().split('?')[0] || 'imagem.jpg';
  const caminho = usuario.id + '/' + gid + '/' + Date.now() + '-' + nomeSeguro(nome);
  let guardadoEm = await subirParaCofre(caminho, blob, blob.type);
  if (!guardadoEm) {
    const up = await sb.storage.from('images').upload(caminho, blob, { contentType: blob.type || 'image/jpeg' });
    if (up.error) throw new Error(up.error.message);
    guardadoEm = caminho;
  }
  const ins = await sb.from('images').insert({
    user_id: usuario.id, gallery_id: gid,
    file_name: nome, file_path: guardadoEm, original_name: nome,
    size_bytes: blob.size, mime_type: blob.type
  });
  if (ins.error) throw new Error(ins.error.message);
}

$('btn-enviar-url').addEventListener('click', async function () {
  // Aceita vários links de uma vez: um por linha, ou colados do Postimages
  // naquele formato de fórum [url=...][img]link direto[/img][/url].
  // Pega só os links diretos da imagem e ignora os links da página.
  const achados = $('input-url').value.match(/https?:\/\/[^\s\[\]"'<>]+/gi) || [];
  const diretos = achados.filter(function (l) {
    return /\.(jpe?g|png|gif|webp|avif|bmp)(\?|$)/i.test(l);
  });
  const links = Array.from(new Set(diretos.length ? diretos : achados));
  if (!links.length) { $('status-url').textContent = 'Cole pelo menos um link de imagem.'; return; }
  const gid = $('url-galeria').value;
  if (!gid) { $('status-url').textContent = 'Escolha uma galeria primeiro.'; return; }
  $('btn-enviar-url').disabled = true;
  const falharam = [];
  let prontas = 0;
  let feitas = 0;
  let proxima = 0;
  // Quatro de cada vez: álbum de 500-800 links anda rápido sem travar a página.
  async function trabalhadora() {
    while (proxima < links.length) {
      const link = links[proxima++];
      try {
        await enviarUmaUrl(link, gid);
        prontas++;
      } catch (e2) {
        falharam.push(link);
      }
      feitas++;
      $('status-url').textContent = 'Guardando… ' + feitas + ' de ' + links.length + ' (' + prontas + ' prontas). Não feche esta página.';
    }
  }
  await Promise.all([trabalhadora(), trabalhadora(), trabalhadora(), trabalhadora()]);
  $('btn-enviar-url').disabled = false;
  if (galeriaAtual && galeriaAtual.id === gid) await carregarImagens();
  else await carregarGalerias();
  if (!falharam.length) {
    $('input-url').value = '';
    $('status-url').textContent = 'Pronto! ' + prontas + (prontas === 1 ? ' imagem guardada.' : ' imagens guardadas.');
    fecharModal('modal-url');
    ok(prontas + (prontas === 1 ? ' imagem guardada.' : ' imagens guardadas.'));
  } else {
    // Deixa só os links que falharam na caixinha, pra tentar de novo sem recopiar tudo.
    $('input-url').value = falharam.join('\n');
    $('status-url').textContent = prontas + ' guardadas. ' + falharam.length + ' não deu pra baixar (ficaram na caixinha pra tentar de novo).';
  }
});

// ---------- Configuração da imagem ----------
function abrirConfigImagem(img) {
  imagemEmEdicao = img;
  $('img-nome').value = img.file_name || '';
  $('img-descricao').value = img.description || '';
  $('img-capa').checked = !!img.is_cover;
  const sel = $('img-galeria');
  sel.innerHTML = '';
  galerias.forEach(function (g) {
    const op = document.createElement('option');
    op.value = g.id; op.textContent = g.name;
    if (g.id === img.gallery_id) op.selected = true;
    sel.appendChild(op);
  });
  abrirModal('modal-imagem');
}
$('fechar-imagem').addEventListener('click', function () { fecharModal('modal-imagem'); });
$('btn-salvar-imagem').addEventListener('click', async function () {
  if (!imagemEmEdicao) return;
  const novaGaleria = $('img-galeria').value;
  const querCapa = $('img-capa').checked;
  if (querCapa) {
    await sb.from('images').update({ is_cover: false }).eq('gallery_id', novaGaleria);
  }
  const r = await sb.from('images').update({
    file_name: $('img-nome').value.trim(),
    description: $('img-descricao').value.trim(),
    gallery_id: novaGaleria,
    is_cover: querCapa
  }).eq('id', imagemEmEdicao.id);
  if (r.error) return erro(r.error.message);
  fecharModal('modal-imagem');
  ok('Imagem salva.');
  if (galeriaAtual) await carregarImagens();
});
$('btn-remover-imagem-modal').addEventListener('click', async function () {
  if (imagemEmEdicao) { fecharModal('modal-imagem'); await removerImagem(imagemEmEdicao); }
});

async function removerImagem(img) {
  if (!(await confirmarExclusao('Remover esta imagem? Isso não tem volta.'))) return;
  if (img.file_path && img.file_path.indexOf('http') === 0) await apagarDoCofre(img.file_path);
  else await sb.storage.from('images').remove([img.file_path]);
  const r = await sb.from('images').delete().eq('id', img.id);
  if (r.error) return erro(r.error.message);
  fecharVisualizador();
  await carregarImagens();
}

// ---------- Compartilhar: 8 formatos ----------
function abrirCompartilhar(url, nome) {
  $('compartilhar-nome').textContent = nome;
  const mini = url; // miniatura = mesma imagem; o Supabase serve a imagem completa
  // Link do FotoMagia: com o nome do site e o nome de quem enviou (cada conta usa o seu).
  const caminho = (url.split('/images/')[1] || url);
  const nomeUsuario = (perfil && perfil.display_name) || (usuario && usuario.email ? usuario.email.split('@')[0] : 'FotoMagia');
  const linkMagie = window.location.origin + '/ver.html?u=' + encodeURIComponent(nomeUsuario) + '&f=' + encodeURIComponent(caminho) + '&n=' + encodeURIComponent(nome);
  const formatos = [
    ['Link do FotoMagia', linkMagie, '#7c3aed'],
    ['Link', url, '#2563eb'],
    ['Link direto', url, '#000000'],
    ['Markdown (texto)', '[' + nome + '](' + url + ')', '#ea580c'],
    ['Markdown (imagem)', '![' + nome + '](' + url + ')', '#db2777'],
    ['Miniatura para fóruns', '[url=' + url + '][img]' + mini + '[/img][/url]', '#16a34a'],
    ['Miniatura para sites', '<a href="' + url + '"><img src="' + mini + '"></a>', '#dc2626'],
    ['Hotlink para fóruns', '[url=' + url + '][img]' + url + '[/img][/url]', '#4f46e5'],
    ['Hotlink para sites', '<a href="' + url + '"><img src="' + url + '"></a>', '#b45309']
  ];
  const caixa = $('links-compartilhar');
  caixa.innerHTML = '';
  formatos.forEach(function (f) {
    const linha = document.createElement('div');
    linha.innerHTML = '<label></label><div class="link-linha"><input readonly><button class="mini-btn" type="button">Copiar</button></div>';
    const rotulo = linha.querySelector('label');
    rotulo.textContent = f[0];
    rotulo.style.color = f[2];
    linha.querySelector('input').value = f[1];
    const btnCopiar = linha.querySelector('button');
    btnCopiar.style.background = f[2];
    btnCopiar.style.borderColor = f[2];
    btnCopiar.style.color = '#fff';
    btnCopiar.addEventListener('click', function (e) { copiar(f[1], e.target); });
    caixa.appendChild(linha);
  });
  abrirModal('modal-compartilhar');
}
$('fechar-compartilhar').addEventListener('click', function () { fecharModal('modal-compartilhar'); });

// ---------- Premium ----------
function abrirPremium() { abrirModal('modal-premium'); }
$('btn-premium-topo').addEventListener('click', abrirPremium);
$('fechar-premium').addEventListener('click', function () { fecharModal('modal-premium'); });

// ---------- Doação ----------
var CHAVE_PIX = ''; // chave Pix do FotoMagia — preencher quando a Marilia passar a chave
function abrirDoacao() {
  $('chave-pix-texto').textContent = CHAVE_PIX || 'A chave Pix será adicionada em breve.';
  $('btn-copiar-pix').style.display = CHAVE_PIX ? '' : 'none';
  abrirModal('modal-doacao');
}
$('menu-doacao').addEventListener('click', function (e) { e.preventDefault(); abrirDoacao(); });
$('fechar-doacao').addEventListener('click', function () { fecharModal('modal-doacao'); });
$('btn-copiar-pix').addEventListener('click', function (e) { if (CHAVE_PIX) copiar(CHAVE_PIX, e.target); });

// ---------- Visualizador ----------
function abrirVisualizador(idx) {
  indiceView = idx;
  atualizarView();
  $('visualizador').classList.add('aberto');
}
function fecharVisualizador() { $('visualizador').classList.remove('aberto'); }
function atualizarView() {
  const img = imagensAtuais[indiceView];
  if (!img) return fecharVisualizador();
  $('view-imagem').src = urlPublica(img.file_path);
  $('view-nome').textContent = img.file_name || img.original_name || 'Imagem';
  $('view-contador').textContent = (indiceView + 1) + ' de ' + imagensAtuais.length;
}
$('view-fechar').addEventListener('click', fecharVisualizador);
$('view-anterior').addEventListener('click', function () { indiceView = (indiceView - 1 + imagensAtuais.length) % imagensAtuais.length; atualizarView(); });
$('view-proxima').addEventListener('click', function () { indiceView = (indiceView + 1) % imagensAtuais.length; atualizarView(); });
$('view-remover').addEventListener('click', function () { removerImagem(imagensAtuais[indiceView]); });
$('view-config').addEventListener('click', function () { fecharVisualizador(); abrirConfigImagem(imagensAtuais[indiceView]); });
$('view-compartilhar').addEventListener('click', function () {
  const img = imagensAtuais[indiceView];
  abrirCompartilhar(urlPublica(img.file_path), img.file_name || img.original_name || 'Imagem');
});
document.addEventListener('keydown', function (e) {
  if (!$('visualizador').classList.contains('aberto')) return;
  if (e.key === 'Escape') fecharVisualizador();
  if (e.key === 'Delete') removerImagem(imagensAtuais[indiceView]);
  if (e.key === 'e' || e.key === 'E') { fecharVisualizador(); abrirConfigImagem(imagensAtuais[indiceView]); }
  if (e.key === 'c' || e.key === 'C') {
    const img = imagensAtuais[indiceView];
    abrirCompartilhar(urlPublica(img.file_path), img.file_name || img.original_name || 'Imagem');
  }
  if (e.key === 'ArrowLeft') $('view-anterior').click();
  if (e.key === 'ArrowRight') $('view-proxima').click();
});
