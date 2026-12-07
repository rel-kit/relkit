create schema if not exists "public";
create table if not exists "public"."relkit_job_runs" (
      run_id text primary key, service text not null, scope text not null,
      job_id text not null, task_id text not null, task_version text not null, build_id text not null,
      status text not null, attempt integer not null default 0, input jsonb not null, request jsonb not null,
      dedupe_key text, operation_id text not null, retry_of_run_id text, retry_identity text,
      run_at timestamptz not null, accepted_at timestamptz not null, started_at timestamptz,
      completed_at timestamptz, lease_owner text, lease_expires_at timestamptz, output jsonb,
      error jsonb, cancellation jsonb, dead_lettered boolean not null default false,
      updated_at timestamptz not null default now());
create unique index if not exists "relkit_job_runs_dedupe" on "public"."relkit_job_runs" (service, scope, dedupe_key) where dedupe_key is not null;
create unique index if not exists "relkit_job_runs_retry" on "public"."relkit_job_runs" (service, retry_of_run_id, retry_identity) where retry_of_run_id is not null;
create index if not exists "relkit_job_runs_ready" on "public"."relkit_job_runs" (service, status, run_at);
create table if not exists "public"."relkit_schedules" (
      service text not null, schedule_id text not null, job_id text not null, definition jsonb not null,
      submission jsonb not null, state text not null default 'active', next_at timestamptz not null,
      updated_at timestamptz not null default now(), primary key (service, schedule_id));
create table if not exists "public"."relkit_schedule_occurrences" (
      service text not null, schedule_id text not null, occurrence_at timestamptz not null,
      run_id text not null, claimed_by text not null, claimed_at timestamptz not null default now(),
      primary key (service, schedule_id, occurrence_at));
create table if not exists "public"."relkit_event_outbox" (
      instance_id text primary key, profile text not null, event_id text not null, version integer not null,
      envelope jsonb not null, published_at timestamptz not null default now());
create table if not exists "public"."relkit_event_consumers" (
      profile text not null, trigger_id text not null, event_id text not null, version integer not null,
      registered_at timestamptz not null default now(), primary key (profile, trigger_id));
create table if not exists "public"."relkit_event_deliveries" (
      instance_id text not null references "public"."relkit_event_outbox" (instance_id) on delete cascade,
      profile text not null, trigger_id text not null, status text not null default 'available',
      attempt integer not null default 0, run_at timestamptz not null default now(),
      lease_owner text, lease_expires_at timestamptz, error jsonb, completed_at timestamptz,
      primary key (instance_id, trigger_id));
create index if not exists "relkit_event_deliveries_ready" on "public"."relkit_event_deliveries" (profile, trigger_id, status, run_at);
