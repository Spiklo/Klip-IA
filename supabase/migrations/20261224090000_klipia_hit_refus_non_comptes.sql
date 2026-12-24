-- Compteur de demandes par jour : une demande refusée n'est plus comptée.
-- Avant, un seul membre qui insistait après sa limite pouvait épuiser la limite commune à tout le site.
create or replace function public.klipia_hit(p_who text, p_kind text, p_max_who integer, p_max_all integer)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare v_who int; v_all int;
begin
  if p_max_who < 1 then return false; end if;
  select coalesce(sum(n),0) into v_all from klipia_usage where day = current_date and kind = p_kind;
  if v_all >= p_max_all then return false; end if;
  insert into klipia_usage(day, who, kind, n) values (current_date, p_who, p_kind, 1)
  on conflict (day, who, kind) do update set n = klipia_usage.n + 1 where klipia_usage.n < p_max_who
  returning n into v_who;
  return v_who is not null;
end $$;
revoke all on function public.klipia_hit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.klipia_hit(text, text, integer, integer) to service_role;
