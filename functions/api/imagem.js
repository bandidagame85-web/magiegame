// /api/imagem?c=<caminho> — Tigris primeiro, Backblaze B2 depois (igual ao Vercel).
import {cofres,pedidoAssinado} from './_sigv4.js';
export async function onRequestGet({request,env}){
  const caminho=new URL(request.url).searchParams.get('c')||'';
  if(!caminho||caminho.includes('..'))return new Response('Imagem inválida.',{status:400});
  const lista=cofres(env);
  if(!lista.length)return new Response('Cofre ainda não ligado.',{status:503});
  for(const cofre of lista){
    try{
      const pedido=await pedidoAssinado(cofre,'GET',caminho);
      const r=await fetch(pedido.url,{headers:pedido.headers});
      if(!r.ok)continue;
      return new Response(r.body,{headers:{
        'Content-Type':r.headers.get('content-type')||'image/jpeg',
        'Cache-Control':'public, max-age=31536000, s-maxage=31536000, immutable',
        'X-FotoMagia-Cofre':cofre.nome}});
    }catch(e){/* tenta o próximo cofre */}
  }
  return new Response('Imagem não encontrada.',{status:404});
}
