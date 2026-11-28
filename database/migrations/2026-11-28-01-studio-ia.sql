-- Studio IA : profils d'entreprise, identité de marque, générations, sites IA, newsletters, publications.
-- Idempotent et non destructif : crée seulement les tables manquantes, ne modifie ni ne supprime aucune donnée.
-- Les demandes de sites (v46_website_*) et les générations Magnific (v46_magnific_generations) existantes sont conservées.
-- À exécuter AVANT de déployer le code correspondant, après validation explicite.
begin;

do $$
declare t text;
begin
  foreach t in array array[
    'v46_studio_profiles',
    'v46_studio_brands',
    'v46_studio_workspaces',
    'v46_studio_generations',
    'v46_studio_assets',
    'v46_studio_websites',
    'v46_studio_website_versions',
    'v46_studio_newsletters',
    'v46_studio_social_posts',
    'v46_studio_settings'
  ] loop
    execute format('create table if not exists public.%I (
      id text primary key,
      organization_id text references public.v46_organizations(id) on delete set null,
      payload jsonb not null default ''{}''::jsonb,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )', t);
    execute format('create index if not exists %I on public.%I (organization_id)', t || '_org_idx', t);
    execute format('drop trigger if exists %I on public.%I', t || '_updated_at', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.allneeds_set_updated_at()', t || '_updated_at', t);
    -- RLS activée sans politique : ni anon ni authenticated n'y accèdent, seul le serveur (service_role) lit et écrit.
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

create index if not exists v46_studio_profiles_owner_idx on public.v46_studio_profiles ((payload->>'ownerId'));
create index if not exists v46_studio_generations_profile_idx on public.v46_studio_generations ((payload->>'profileId'));
create index if not exists v46_studio_assets_profile_idx on public.v46_studio_assets ((payload->>'profileId'));
create index if not exists v46_studio_websites_profile_idx on public.v46_studio_websites ((payload->>'profileId'));
create index if not exists v46_studio_website_versions_site_idx on public.v46_studio_website_versions ((payload->>'websiteId'));

-- Le bucket privé allneeds-private est créé par la migration 2026-11-24-01 ; on vérifie seulement qu'il reste privé.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets set public = false where id = 'allneeds-private';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
