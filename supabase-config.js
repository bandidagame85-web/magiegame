// ============================================================
// Magie Game — Configuração do Supabase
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
  SUPABASE_URL: "COLOQUE_AQUI_A_URL_DO_SEU_PROJETO_SUPABASE",
  SUPABASE_ANON_KEY: "COLOQUE_AQUI_A_CHAVE_ANON_PUBLIC_DO_SUPABASE"
};
