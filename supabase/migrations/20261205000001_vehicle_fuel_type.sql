-- Fuel type on listings: gas (internal combustion), hybrid or electric.
-- Hosts choose it in the listing editor; renters see it on search results,
-- the listing page and checkout, and can filter search by it.

alter table public.vehicles
  add column fuel_type text not null default 'gas'
    check (fuel_type in ('gas', 'hybrid', 'electric'));

-- Existing listings: infer from what the host already typed.
update public.vehicles
set fuel_type = 'electric'
where make ~* '^(tesla|rivian|lucid|polestar)$'
   or concat_ws(' ', model, transmission) ~* '(electric|\mev\d?\M|ioniq [56]|lightning|mach-e|bolt|leaf|id\.4)';

update public.vehicles
set fuel_type = 'hybrid'
where fuel_type = 'gas'
  and concat_ws(' ', model, transmission) ~* '(hybrid|prius)';

create index vehicles_fuel_type_idx on public.vehicles (fuel_type);
