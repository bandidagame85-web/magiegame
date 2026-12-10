-- ============================================================
-- Magie Game — Banco de dados (Supabase / Postgres)
-- ============================================================
-- COMO USAR:
-- 1. No painel do Supabase, abra o "SQL Editor".
-- 2. Clique em "New query", cole TODO este arquivo e clique em "Run".
-- 3. Depois crie o bucket de imagens (passo no README.md).
--
-- O QUE ISTO CRIA:
-- - Tabela profiles: dados de cada conta (ligada ao login).
-- - Tabela galleries: as pastas / galerias de cada pessoa.
-- - Tabela images: cada imagem enviada, com galeria, nome,
--   descrição, capa e data de validade.
-- - Regras de segurança (RLS): cada pessoa só vê e só mexe
--   nas SUAS galerias e nas SUAS imagens. Ninguém vê a conta
--   dos outros.
-- ============================================================

-- Ativa a extensão para gerar IDs únicos
create extension if not exists "pgcrypto";

-- ---------- TABELA: profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Cada pessoa vê só o próprio perfil" on public.profiles;
create policy "Cada pessoa vê só o próprio perfil"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Cada pessoa cria o próprio perfil" on public.profiles;
create policy "Cada pessoa cria o próprio perfil"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Cada pessoa edita o próprio perfil" on public.profiles;
create policy "Cada pessoa edita o próprio perfil"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Cria o perfil automaticamente quando alguém cria a conta
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ---------- TABELA: galleries (pastas) ----------
create table if not exists public.galleries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.galleries enable row level security;

drop policy if exists "Ver as próprias galerias" on public.galleries;
create policy "Ver as próprias galerias"
  on public.galleries for select
  using (auth.uid() = user_id);

drop policy if exists "Criar galeria própria" on public.galleries;
create policy "Criar galeria própria"
  on public.galleries for insert
  with check (auth.uid() = user_id);

drop policy if exists "Editar a própria galeria" on public.galleries;
create policy "Editar a própria galeria"
  on public.galleries for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Apagar a própria galeria" on public.galleries;
create policy "Apagar a própria galeria"
  on public.galleries for delete
  using (auth.uid() = user_id);

-- ---------- TABELA: images ----------
create table if not exists public.images (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  gallery_id uuid not null references public.galleries (id) on delete cascade,
  file_name text not null,
  file_path text not null,
  original_name text,
  description text default '',
  is_cover boolean not null default false,
  size_bytes integer,
  mime_type text,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.images enable row level security;

drop policy if exists "Ver as próprias imagens" on public.images;
create policy "Ver as próprias imagens"
  on public.images for select
  using (auth.uid() = user_id);

drop policy if exists "Enviar imagem própria" on public.images;
create policy "Enviar imagem própria"
  on public.images for insert
  with check (auth.uid() = user_id);

drop policy if exists "Editar a própria imagem" on public.images;
create policy "Editar a própria imagem"
  on public.images for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Apagar a própria imagem" on public.images;
create policy "Apagar a própria imagem"
  on public.images for delete
  using (auth.uid() = user_id);

-- Índices para a lista carregar rápido
create index if not exists idx_galleries_user_id on public.galleries (user_id);
create index if not exists idx_images_gallery_id on public.images (gallery_id);
create index if not exists idx_images_user_id on public.images (user_id);

-- ============================================================
-- BUCKET DE IMAGENS (Storage)
-- ============================================================
-- O bucket pode ser criado aqui pelo SQL. Se der erro porque
-- o bucket já existe, não tem problema: é só continuar.
insert into storage.buckets (id, name, public)
values ('images', 'images', true)
on conflict (id) do nothing;

-- Regras do Storage: cada pessoa só envia/apaga dentro da
-- própria pastinha, que tem o ID dela no nome do arquivo.
-- A leitura é pública, para os links de compartilhar funcionarem.

-- Ver / baixar imagem (público, para o link funcionar)
drop policy if exists "Qualquer pessoa pode ver a imagem pelo link" on storage.objects;
create policy "Qualquer pessoa pode ver a imagem pelo link"
  on storage.objects for select
  using (bucket_id = 'images');

-- Enviar imagem (só na própria pasta)
drop policy if exists "Enviar imagem na própria pasta" on storage.objects;
create policy "Enviar imagem na própria pasta"
  on storage.objects for insert
  with check (
    bucket_id = 'images'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Apagar a própria imagem
drop policy if exists "Apagar a própria imagem" on storage.objects;
create policy "Apagar a própria imagem"
  on storage.objects for delete
  using (
    bucket_id = 'images'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Atualizar a própria imagem
drop policy if exists "Atualizar a própria imagem" on storage.objects;
create policy "Atualizar a própria imagem"
  on storage.objects for update
  using (
    bucket_id = 'images'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'images'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
