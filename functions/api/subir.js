// /api/subir?c=<caminho> (POST, corpo = imagem) — grava em Tigris + B2, basta um aceitar.
import {cofres,pedidoAssinado,sha256hex,usuarioLogado,json} from './_sigv4.js';
export async function onRequestPost({request,env}){
  const lista=cofres(env);
  if(!lista.length)return json({erro:'Cofre ainda não ligado.'},503);
  try{
    const usuario=await usuarioLogado(request,env);
    if(!usuario)return json({erro:'Entre na sua conta primeiro.'},401);
    const caminho=new URL(request.url).searchParams.get('c')||'';
    if(!caminho||!caminho.startsWith(usuario.id+'/')||caminho.includes('..'))
      return json({erro:'Caminho inválido.'},400);
    const buf=await request.arrayBuffer();
    if(!buf.byteLength)return json({erro:'Imagem vazia.'},400);
    const tipo=request.headers.get('content-type')||'image/jpeg';
    const hashCorpo=await sha256hex(buf);
    const resultados={};
    await Promise.all(lista.map(async cofre=>{
      try{const p=await pedidoAssinado(cofre,'PUT',caminho,{tipo,hashCorpo});
        const r=await fetch(p.url,{method:'PUT',headers:p.headers,body:buf});
        resultados[cofre.nome]=r.ok;
      }catch(e){resultados[cofre.nome]=false;}
    }));
    if(!Object.values(resultados).some(Boolean))
      return json({erro:'Os cofres recusaram o envio.',cofres:resultados},502);
    return json({urlPublica:new URL(request.url).origin+'/api/imagem?c='+encodeURIComponent(caminho),cofres:resultados});
  }catch(e){return json({erro:'Não consegui falar com o cofre.'},500);}
}
