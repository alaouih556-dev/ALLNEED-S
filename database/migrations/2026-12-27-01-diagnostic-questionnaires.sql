-- =====================================================================
-- Diagnostic 360° : versions de questionnaire créées par l'administrateur
-- À exécuter une fois dans Supabase (SQL Editor). Relançable sans effet.
-- N'efface et ne modifie aucune ligne existante. Les questionnaires de 40 et
-- de 20 questions livrés avec l'application n'ont pas besoin de cette table.
-- =====================================================================
begin;

create table if not exists public.v46_diagnostic_questionnaires (
  id text primary key,
  organization_id text references public.v46_organizations(id) on delete set null, -- toujours vide : un questionnaire est commun à un secteur
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists v46_diagnostic_questionnaires_updated_at on public.v46_diagnostic_questionnaires;
create trigger v46_diagnostic_questionnaires_updated_at before update on public.v46_diagnostic_questionnaires for each row execute function public.allneeds_set_updated_at();

-- RLS activée sans politique : seul le serveur (service_role) lit et écrit.
alter table public.v46_diagnostic_questionnaires enable row level security;
revoke all on table public.v46_diagnostic_questionnaires from public, anon, authenticated;
grant all on table public.v46_diagnostic_questionnaires to service_role;

-- Une seule fois chaque numéro de version, une seule version active et un seul brouillon par secteur.
create unique index if not exists v46_diagnostic_questionnaires_version_uq on public.v46_diagnostic_questionnaires ((payload->>'sector'), (payload->>'version'));
create unique index if not exists v46_diagnostic_questionnaires_active_uq on public.v46_diagnostic_questionnaires ((payload->>'sector')) where payload->>'status' = 'active';
create unique index if not exists v46_diagnostic_questionnaires_draft_uq on public.v46_diagnostic_questionnaires ((payload->>'sector')) where payload->>'status' = 'draft';

-- Un seul diagnostic à 20 questions par entreprise et par secteur. Les anciens diagnostics ne sont pas concernés.
create unique index if not exists v46_diagnostics_session_uq on public.v46_diagnostics (organization_id, (payload->>'sector')) where (payload->>'questionnaireVersion') is not null;

commit;

notify pgrst, 'reload schema';
