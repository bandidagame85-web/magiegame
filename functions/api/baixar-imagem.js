// /api/baixar-imagem?url=... — baixa imagem de outro site pelo servidor.
export async function onRequest({request}){
  const cors={'Access-Control-Allow-Origin':'*'};
  if(request.method==='OPTIONS')return new Response(null,{headers:cors});
  const url=new URL(request.url).searchParams.get('url')||'';
  if(!/^https?:\/\//i.test(url))return new Response('URL inválida.',{status:400,headers:cors});
  try{
    let origem='';try{origem=new URL(url).origin;}catch(e){}
    const r=await fetch(url,{redirect:'follow',headers:{'User-Agent':'MagieGame/1.0',Referer:origem||new URL(request.url).origin+'/'}});
    if(!r.ok)return new Response('Não consegui baixar essa imagem.',{status:502,headers:cors});
    const tipo=r.headers.get('content-type')||'';
    if(!tipo.startsWith('image/'))return new Response('Esse link não é uma imagem.',{status:400,headers:cors});
    const buf=await r.arrayBuffer();
    if(buf.byteLength>10*1024*1024)return new Response('Imagem muito grande (máximo 10 MB).',{status:400,headers:cors});
    return new Response(buf,{headers:{...cors,'Content-Type':tipo,'Cache-Control':'public, max-age=3600'}});
  }catch(e){return new Response('Não consegui baixar essa imagem.',{status:502,headers:cors});}
}
