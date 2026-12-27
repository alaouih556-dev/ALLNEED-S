-- =====================================================================
-- Pôles d'expertise, missions, devis hors offre, propositions et livrables
-- À exécuter une fois dans Supabase (SQL Editor). Relançable sans effet.
-- N'efface et ne modifie aucune ligne existante. `v46_missions` est réutilisée.
-- =====================================================================
begin;

-- 1. Deux nouveaux rôles internes.
alter table public.v46_users drop constraint if exists v46_users_role_check;
alter table public.v46_users add constraint v46_users_role_check
  check (role in ('admin','concierge','dirigeant','manager','collaborateur','prestataire','commercial','sales','agent','crm','staff','responsable_pole','employe_pole'));

-- 2. Tables, même forme que les autres collections (id, entreprise, contenu).
do $$
declare t text;
begin
  foreach t in array array[
    'v46_poles',                -- pôles : services, spécialisations, responsable, historique
    'v46_mission_templates',    -- modèles de mission reliés aux offres
    'v46_mission_tasks',        -- tâches, sous-tâches, dépendances, temps passé
    'v46_mission_proposals',    -- une ligne par version de proposition (A ou B)
    'v46_mission_deliverables', -- une ligne par version de livrable
    'v46_mission_quotes',       -- une ligne par version de devis
    'v46_mission_payments',     -- acomptes et paiements hors offre
    'v46_mission_feedback',     -- retours du client, reliés à la version exacte
    'v46_mission_events',       -- historique permanent
    'v46_mission_comments',     -- échanges internes et avec le client
    'v46_mission_files'         -- fichiers du stockage privé
  ] loop
    execute format('create table if not exists public.%I (
      id text primary key,
      organization_id text references public.v46_organizations(id) on delete set null,
      payload jsonb not null default ''{}''::jsonb,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )', t);
    execute format('create index if not exists %I on public.%I (organization_id)', t || '_org_idx', t);
    if t not in ('v46_poles', 'v46_mission_templates') then
      execute format('create index if not exists %I on public.%I ((payload->>''missionId''))', t || '_mission_idx', t);
    end if;
    execute format('drop trigger if exists %I on public.%I', t || '_updated_at', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.allneeds_set_updated_at()', t || '_updated_at', t);
    -- RLS activée sans politique : seul le serveur (service_role) lit et écrit.
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

-- 3. Dernier rempart contre les doublons, en plus des contrôles du serveur.
create unique index if not exists v46_mission_proposals_version_uq on public.v46_mission_proposals ((payload->>'missionId'), (payload->>'slot'), (payload->>'version'));
create unique index if not exists v46_mission_deliverables_version_uq on public.v46_mission_deliverables ((payload->>'key'), (payload->>'version'));
create unique index if not exists v46_mission_quotes_version_uq on public.v46_mission_quotes ((payload->>'reference'), (payload->>'version'));
create unique index if not exists v46_mission_payments_key_uq on public.v46_mission_payments ((payload->>'missionId'), (payload->>'key'));

-- 4. Le stockage reste privé et accepte les formats des livrables.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets set public = false, allowed_mime_types = (
      select array_agg(distinct m) from unnest(coalesce(allowed_mime_types, array[]::text[]) || array[
        'image/jpeg','image/png','image/webp','image/gif','image/svg+xml','video/mp4','video/webm','video/quicktime','application/pdf','text/plain','text/csv','application/zip','application/octet-stream','image/vnd.adobe.photoshop',
        'application/msword','application/vnd.ms-excel','application/vnd.ms-powerpoint','application/vnd.oasis.opendocument.text',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation'
      ]) m
    ) where id = 'allneeds-private';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
