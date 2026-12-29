-- Run in Supabase > SQL Editor. First create the person under Authentication > Users > Add user (email + password).
-- Uses your existing table public.user_dsd_access (user_id, district, dsd, can_edit).
-- can_edit = false: they can view this dashboard, but get no edit right in the UMW "User Input" page.

-- 1. One DSD
insert into public.user_dsd_access (user_id, district, dsd, can_edit)
select id, 'Matale', 'Naula', false from auth.users where email = 'person@example.com';

-- 2. A whole district
-- insert into public.user_dsd_access (user_id, district, dsd, can_edit)
-- select id, 'Matale', 'ALL', false from auth.users where email = 'district@example.com';

-- 3. Everything (project office)
-- insert into public.user_dsd_access (user_id, district, dsd, can_edit)
-- select id, 'ALL', 'ALL', false from auth.users where email = 'office@example.com';

-- Check who has what
select u.email, a.district, a.dsd, a.can_edit from public.user_dsd_access a join auth.users u on u.id = a.user_id order by 1, 2, 3;

-- Only if login works but the dashboard says "No district or DSD is assigned": let people read their own rows.
-- create policy "read own access" on public.user_dsd_access for select to authenticated using (user_id = auth.uid());

/* District and DSD names with surveyed tanks or anicuts (the full list is the DSD layer, 50 DSDs)
   Matale:       Ambanganga, Dambulla, Galewela, Laggala, Matale, Naula, Pallepola, Rattota, Ukuwela, Wilgamuwa, Yatawatta
   Anuradhapura: Galenbidunuwewa, Ipalogama, Kahatagasdigiliya, Mihinthale, Nachchaduwa, Nuwaragam Palatha Central, Nuwaragam Palatha East, Thalawa, Thirappane
   Kandy:        Kundasale, Medadumbara, Minipe, Ududumbara
   Polonnaruwa:  Elahera, Higurakgoda, Thamankaduwa */
