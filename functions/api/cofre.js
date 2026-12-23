// /api/cofre (POST) — link assinado B2 p/ PUT/DELETE; ao apagar, apaga do Tigris também.
import {cofres,pedidoAssinado,linkAssinadoB2,usuarioLogado,json} from './_sigv4.js';
export async function onRequestPost({request,env}){
  if(!env.B2_KEY_ID||!env.B2_APP_KEY||!env.B2_BUCKET||!env.B2_REGION)
    return json({erro:'Cofre ainda não ligado.'},503);
  try{
    const usuario=await usuarioLogado(request,env);
    if(!usuario)return json({erro:'Entre na sua conta primeiro.'},401);
    const corpo=await request.json().catch(()=>({}));
    const acao=corpo.acao==='apagar'?'DELETE':'PUT';
    const caminho=String(corpo.caminho||'');
    if(!caminho||!caminho.startsWith(usuario.id+'/')||caminho.includes('..'))
      return json({erro:'Caminho inválido.'},400);
    if(acao==='DELETE'){
      const tigris=cofres(env).find(c=>c.nome==='tigris');
      if(tigris){try{const p=await pedidoAssinado(tigris,'DELETE',caminho);
        await fetch(p.url,{method:'DELETE',headers:p.headers});}catch(e){}}
    }
    return json({urlAssinada:await linkAssinadoB2(env,acao,caminho),
      urlPublica:new URL(request.url).origin+'/api/imagem?c='+encodeURIComponent(caminho)});
  }catch(e){return json({erro:'Não consegui falar com o cofre.'},500);}
}