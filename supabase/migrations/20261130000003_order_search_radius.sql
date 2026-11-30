-- Searches now go up to 500 miles, or any distance ("500+", stored as 12500).
-- The old 1-200 check made checkout fail after a wider search.
alter table public.external_demo_orders drop constraint if exists external_demo_orders_search_radius_miles_check;
alter table public.external_demo_orders
  add constraint external_demo_orders_search_radius_miles_check check (search_radius_miles between 1 and 12500);
