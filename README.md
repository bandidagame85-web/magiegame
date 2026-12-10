# Magie Game — Colocar online (grátis, para testar)

Site de hospedagem de imagens igual ao Postimages, com conta de verdade:
cada pessoa cria sua conta com e-mail e senha, guarda as imagens nas
próprias pastas (galerias), desloga, e entra de novo de qualquer computador
para ver as imagens dela.

**O que já está pronto nesta pasta:** o site inteiro, em português, sem
precisar instalar nada para programar. É só seguir os passos abaixo.

**O que o site usa (tudo grátis para testar):**
- **Vercel** — deixa o site no ar na internet.
- **Supabase** — guarda as contas (login e senha), as pastas e as imagens.
- **GitHub** — guarda o código do site, para a Vercel pegar de lá.

---

## Antes de começar — o que você precisa

- [ ] Um e-mail (o mesmo que você usa no GitHub, pode ser).
- [ ] Conta no GitHub — a Marilia já tem: **bandidagame85-web** (já logada).
- [ ] Conta no Supabase — ainda falta criar (Passo 1).
- [ ] Conta na Vercel — ainda falta criar (Passo 6).
- [ ] **Não precisa de cartão de crédito** para o plano grátis dos dois.

> **Nunca mande sua senha para ninguém** — nem para quem fez o site.
> As senhas do Magie Game ficam guardadas pelo Supabase, criptografadas.
> Ninguém consegue ver a senha de ninguém.

---

## Passo 1 — Criar o projeto no Supabase

1. Abra o Chrome e vá em **https://supabase.com**
2. Clique em **Start your project** (ou “Sign in” se já tiver conta).
3. Entre com a conta do GitHub (é o jeito mais fácil: clique em
   “Continue with GitHub” e autorize) ou crie com e-mail e senha.
4. Clique em **New project**.
5. Preencha:
   - **Name:** `magie-game`
   - **Database Password:** crie uma senha forte e **guarde num lugar
     seguro** (é a senha do banco, não é a senha do site).
   - **Region:** escolha a mais perto do Brasil (ex.: São Paulo, se aparecer;
     se não aparecer, deixe a que vier marcada).
6. Clique em **Create new project** e espere 1 ou 2 minutinhos — ele vai
   criar o banco de dados.

Pronto. Você está dentro do painel do projeto `magie-game`.

## Passo 2 — Criar as tabelas (rodar o SQL)

1. No painel do Supabase, no menu da esquerda, clique em **SQL Editor**.
2. Clique em **New query**.
3. Abra o arquivo **`supabase-schema.sql`** desta pasta, copie **todo**
   o conteúdo dele e cole na janela do SQL Editor.
4. Clique em **Run** (ou aperte Ctrl + Enter).
5. Se aparecer “Success. No rows returned.”, deu certo.

O que foi criado: as tabelas `profiles` (contas), `galleries` (pastas)
e `images` (imagens), com as regras de segurança (RLS) — cada pessoa
só vê e só mexe nas próprias galerias e imagens.

> Se der erro dizendo que algo “already exists”, não tem problema:
> é porque aquela parte já tinha sido criada. Rode de novo ou siga em frente.

## Passo 3 — Conferir o bucket de imagens

O arquivo SQL do Passo 2 já cria o bucket chamado **`images`**.
Só confira:

1. No menu da esquerda, clique em **Storage**.
2. Tem que aparecer um bucket chamado **images**, com a bolinha
   “Public” (público). É público para os links de compartilhar
   funcionarem — mas só o dono consegue enviar ou apagar.
3. Se não aparecer, clique em **New bucket**, nome `images`,
   marque **Public bucket** e clique em **Create bucket**.
   Depois rode o SQL do Passo 2 de novo, para criar as regras.

## Passo 4 — Copiar a URL e a chave, e colar no site

1. No painel do Supabase, clique em **Settings** (engrenagem, embaixo
   à esquerda) → **API**.
2. Copie dois valores:
   - **Project URL** — começa com `https://...supabase.co`
   - **anon public** — uma chave bem longa, que começa com `eyJ...`
3. Abra o arquivo **`supabase-config.js`** desta pasta.
4. Troque os dois textos `COLOQUE_AQUI_...` pelos valores copiados:
   ```js
   window.MAGIE_GAME_CONFIG = {
     SUPABASE_URL: "https://seu-projeto.supabase.co",
     SUPABASE_ANON_KEY: "eyJhbGciOi..."
   };
   ```
5. Salve o arquivo.

> **ATENÇÃO:** use SOMENTE a chave **anon public**.
> **NUNCA** use a chave **service_role** aqui. Ela dá acesso total
> ao banco e nunca pode ir para o site.

## Passo 5 — Colocar o código no GitHub

1. No GitHub (logada como **bandidagame85-web**), clique em **New repository**
   (botão “Criar novo…” → “Novo repositório”).
2. Nome: **`magie-game`** (tudo minúsculo, sem espaço).
3. Deixe como **Public** e clique em **Create repository**.
4. Na página do repositório novo, clique em **“uploading an existing file”**
   (ou “Add file” → “Upload files”).
5. Arraste **todos os arquivos desta pasta** para lá:
   `index.html`, `app.html`, `app.js`, `styles.css`,
   `supabase-config.js`, `supabase-schema.sql`, `README.md`,
   `vercel.json`, `.gitignore`.
6. Clique em **Commit changes**.

Pronto: o código do Magie Game agora está no seu GitHub.

## Passo 6 — Colocar no ar na Vercel

1. Vá em **https://vercel.com** e clique em **Sign Up**.
2. Entre com **Continue with GitHub** (use a conta bandidagame85-web)
   e autorize a Vercel a ver seus repositórios.
3. Clique em **Add New… → Project**.
4. Escolha o repositório **`magie-game`** e clique em **Import**.
5. Não precisa mudar nada: o projeto não tem passo de build.
   Deixe o “Framework Preset” como está (Other) e clique em **Deploy**.
6. Espere 1 minutinho. Quando aparecer “Congratulations!”, clique no
   endereço que a Vercel deu — algo como
   `https://magie-game-seu-nome.vercel.app`.
   **Esse é o endereço público do Magie Game.**

> Cada vez que você subir um arquivo novo no GitHub, a Vercel
> atualiza o site sozinha em 1 minutinho.

## Passo 7 — Testar de verdade (de outro computador também)

1. Abra o endereço da Vercel no seu computador.
2. Clique em **Criar conta grátis**, crie uma conta com e-mail e senha.
3. Olhe seu e-mail e confirme a conta (o Supabase manda um e-mail).
4. Entre, crie uma galeria (ex.: “Teste”), envie uma imagem.
5. Clique em **Sair**.
6. Abra o mesmo endereço **em outro computador ou no celular**,
   entre com o mesmo e-mail e senha — suas galerias e imagens
   têm que estar lá.

Se aparecer, funcionou: o Magie Game está público, com conta de verdade.

---

## Limites do grátis (importante saber)

| Coisa | Limite grátis |
|---|---|
| Banco de dados (Supabase) | 500 MB |
| Guardar arquivos/imagens (Supabase) | 1 GB |
| Tráfego de saída (Supabase) | 5 GB por mês |
| Usuários por mês (Supabase) | 50.000 |
| Hospedagem do site (Vercel) | 100 GB por mês, uso pessoal |

- **1 GB de imagens é pouco:** dá para testar e aprender, mas se
  muita gente subir muita foto, enche rápido. Quando encher, o
  Supabase Pro custa a partir de US$ 25 por mês.
- **Projeto pausa:** se ninguém usar o projeto do Supabase por
  **1 semana**, ele pausa sozinho. Para voltar, entre no painel
  do Supabase e clique em **Restore / Reativar**.
- **Vercel grátis é para uso pessoal**, não comercial. Se o site
  virar um negócio, precisa do plano pago da Vercel.

## Arquivos desta pasta

| Arquivo | Para que serve |
|---|---|
| `index.html` | Página inicial: apresenta o site, criar conta e entrar |
| `app.html` | O aplicativo: Minhas imagens, galeria, enviar, visualizador |
| `app.js` | Toda a lógica: login, galerias, upload, compartilhar |
| `styles.css` | O visual: topo escuro, quadradinhos, botões |
| `supabase-config.js` | **Você preenche aqui** a URL e a chave do Supabase |
| `supabase-schema.sql` | Cria as tabelas e as regras de segurança no Supabase |
| `vercel.json` | Configuração mínima da Vercel |
| `README.md` | Este guia |

## Se der errado — o que conferir primeiro

- **“Site ainda não configurado”:** a URL ou a chave no
  `supabase-config.js` ainda está com `COLOQUE_AQUI_...`. Volte ao Passo 4.
- **“Não consegui entrar / e-mail não confirmado”:** olhe o e-mail
  (e o spam) e clique no link de confirmação do Supabase.
- **“Não deu para criar a galeria / enviar imagem”:** confira se o
  SQL do Passo 2 rodou até o fim, sem erro.
- **Site fora do ar depois de uma semana sem usar:** projeto do
  Supabase pausado — reative no painel do Supabase.
- **Imagem não aparece no link de compartilhar:** confira se o
  bucket `images` está como **Public** (Passo 3).

---

Feito para a Marilia, em português, passo a passo, do zero.
Boa sorte com o Magie Game!
