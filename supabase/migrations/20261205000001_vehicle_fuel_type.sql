-- Fuel type on listings: gas (internal combustion), hybrid or electric.
-- Hosts choose it in the listing editor; renters see it on search results,
-- the listing page and checkout, and can filter search by it.

-- Some hosted databases already received this column before their migration
-- history was recorded. Allow deployment to continue without overwriting the
-- fuel selections hosts have made since then. Infer values only on first add.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'vehicles' and column_name = 'fuel_type'
  ) then
    alter table public.vehicles add column fuel_type text not null default 'gas';

    update public.vehicles
    set fuel_type = 'electric'
    where make ~* '^(tesla|rivian|lucid|polestar)$'
       or concat_ws(' ', model, transmission) ~* '(electric|\mev\d?\M|ioniq [56]|lightning|mach-e|bolt|leaf|id\.4)';

    update public.vehicles
    set fuel_type = 'hybrid'
    where fuel_type = 'gas'
      and concat_ws(' ', model, transmission) ~* '(hybrid|prius)';
  elsif exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'vehicles' and column_name = 'fuel_type'
      and data_type <> 'text'
  ) then
    raise exception 'Existing vehicles.fuel_type must be text; review schema before deploying';
  end if;

  alter table public.vehicles alter column fuel_type set default 'gas';
  alter table public.vehicles alter column fuel_type set not null;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.vehicles'::regclass and conname = 'vehicles_fuel_type_check'
  ) then
    alter table public.vehicles add constraint vehicles_fuel_type_check
      check (fuel_type in ('gas', 'hybrid', 'electric'));
  end if;
end;
$$;

create index if not exists vehicles_fuel_type_idx on public.vehicles (fuel_type);
