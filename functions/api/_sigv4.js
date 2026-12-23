// Assinatura AWS SigV4 com WebCrypto (Cloudflare Pages Functions).
// Mesma lógica dos api/*.js do Vercel, sem Node crypto/Buffer.
const enc = new TextEncoder();
function hex(buf){return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');}
export async function sha256hex(dados){
  const bytes = typeof dados==='string'?enc.encode(dados):dados;
  return hex(await crypto.subtle.digest('SHA-256',bytes));
}
async function hmac(chave,texto){
  const k = typeof chave==='string'?enc.encode(chave):chave;
  const key = await crypto.subtle.importKey('raw',k,{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return crypto.subtle.sign('HMAC',key,enc.encode(texto));
}
export function codificar(t){return encodeURIComponent(t).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());}
export function uriDe(caminho){return '/'+caminho.split('/').map(codificar).join('/');}
function carimbos(){
  const iso=new Date().toISOString().replace(/[-:]/g,'');
  return {data:iso.slice(0,8),carimbo:iso.slice(0,8)+'T'+iso.slice(9,15)+'Z'};
}
async function chaveAssinatura(appKey,data,regiao){
  let k=await hmac('AWS4'+appKey,data); k=await hmac(k,regiao); k=await hmac(k,'s3'); return hmac(k,'aws4_request');
}
export function cofres(env){
  const lista=[],t=s=>(s||'').trim();
  if(t(env.TIGRIS_KEY_ID)&&t(env.TIGRIS_SECRET_KEY)&&t(env.TIGRIS_BUCKET))
    lista.push({nome:'tigris',keyId:t(env.TIGRIS_KEY_ID),appKey:t(env.TIGRIS_SECRET_KEY),regiao:'auto',host:t(env.TIGRIS_BUCKET)+'.t3.storage.dev'});
  if(env.B2_KEY_ID&&env.B2_APP_KEY&&env.B2_BUCKET&&env.B2_REGION)
    lista.push({nome:'b2',keyId:env.B2_KEY_ID,appKey:env.B2_APP_KEY,regiao:env.B2_REGION,host:env.B2_BUCKET+'.s3.'+env.B2_REGION+'.backblazeb2.com'});
  return lista;
}
// Pedido assinado por cabeçalho (GET/DELETE/PUT). extras: {tipo,hashCorpo}
export async function pedidoAssinado(cofre,metodo,caminho,extras={}){
  const {data,carimbo}=carimbos(),escopo=`${data}/${cofre.regiao}/s3/aws4_request`,uri=uriDe(caminho);
  const hash=extras.hashCorpo||'UNSIGNED-PAYLOAD';
  let cabecalhos='',assinados='';
  if(extras.tipo){cabecalhos+=`content-type:${extras.tipo}\n`;assinados+='content-type;';}
  cabecalhos+=`host:${cofre.host}\nx-amz-content-sha256:${hash}\nx-amz-date:${carimbo}\n`;
  assinados+='host;x-amz-content-sha256;x-amz-date';
  const canonico=[metodo,uri,'',cabecalhos,assinados,hash].join('\n');
  const paraAssinar=['AWS4-HMAC-SHA256',carimbo,escopo,await sha256hex(canonico)].join('\n');
  const chave=await chaveAssinatura(cofre.appKey,data,cofre.regiao);
  const assinatura=hex(await hmac(chave,paraAssinar));
  const headers={Authorization:`AWS4-HMAC-SHA256 Credential=${cofre.keyId}/${escopo}, SignedHeaders=${assinados}, Signature=${assinatura}`,
    'x-amz-content-sha256':hash,'x-amz-date':carimbo};
  if(extras.tipo)headers['Content-Type']=extras.tipo;
  return {url:'https://'+cofre.host+uri,headers};
}
// Link assinado por consulta (PUT/DELETE direto do navegador no B2).
export async function linkAssinadoB2(env,metodo,caminho){
  const host=env.B2_BUCKET+'.s3.'+env.B2_REGION+'.backblazeb2.com';
  const {data,carimbo}=carimbos(),escopo=`${data}/${env.B2_REGION}/s3/aws4_request`,uri=uriDe(caminho);
  const consulta=[['X-Amz-Algorithm','AWS4-HMAC-SHA256'],['X-Amz-Credential',env.B2_KEY_ID+'/'+escopo],
    ['X-Amz-Date',carimbo],['X-Amz-Expires','600'],['X-Amz-SignedHeaders','host']]
    .map(p=>codificar(p[0])+'='+codificar(p[1])).join('&');
  const canonico=[metodo,uri,consulta,'host:'+host+'\n','host','UNSIGNED-PAYLOAD'].join('\n');
  const paraAssinar=['AWS4-HMAC-SHA256',carimbo,escopo,await sha256hex(canonico)].join('\n');
  const chave=await chaveAssinatura(env.B2_APP_KEY,data,env.B2_REGION);
  const assinatura=hex(await hmac(chave,paraAssinar));
  return 'https://'+host+uri+'?'+consulta+'&X-Amz-Signature='+assinatura;
}
export async function usuarioLogado(request,env){
  const token=(request.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
  if(!token)return null;
  const r=await fetch(env.SUPABASE_URL+'/auth/v1/user',{headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:'Bearer '+token}});
  return r.ok?r.json():null;
}
export function json(obj,status=200){return new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json'}});}
