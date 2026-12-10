// ============================================================
// MagieGame — Configuração do Supabase
// ============================================================
// COMO PREENCHER (passo a passo no README.md):
// 1. Crie o projeto no Supabase (grátis).
// 2. No painel do Supabase, vá em Settings → API.
// 3. Copie o "Project URL" e cole em SUPABASE_URL abaixo.
// 4. Copie a chave "anon public" e cole em SUPABASE_ANON_KEY abaixo.
//
// ATENÇÃO — SEGURANÇA:
// - Use SOMENTE a chave "anon public" aqui. Ela é segura para
//   colocar no site, porque as regras (RLS) protegem os dados.
// - NUNCA coloque aqui a chave "service_role". Ela é secreta,
//   dá acesso total ao banco, e nunca pode ir para o site.
// - NÃO invente valores: se deixar os textos abaixo como estão,
//   o site vai mostrar um aviso pedindo para configurar.

window.MAGIE_GAME_CONFIG = {
  SUPABASE_URL: "https://pztjkpuhcnuxssecuimw.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB6dGprcHVoY251eHNzZWN1aW13Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4OTQ1ODAsImV4cCI6MjExMjQ3MDU4MH0.G7nm4sSxOiHGha-2QLjV5W6Gdv5bgWCnZIJeOrhVuGY"
};
