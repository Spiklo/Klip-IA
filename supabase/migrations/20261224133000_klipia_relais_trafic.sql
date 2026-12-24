-- Trafic relayé par klipia-media (vidéos, sons) : forfait gratuit de 5 Go par mois pour toute l'organisation.
-- Compté en ko dans klipia_usage ; refusé au-delà de la limite du jour ou de 30 jours glissants.
-- Retour arrière : drop function public.klipia_relais(integer, integer, integer);
create or replace function public.klipia_relais(p_ko integer, p_max_jour integer, p_max_mois integer)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare v_jour bigint; v_mois bigint;
begin
  if p_ko is null or p_ko < 0 then return false; end if;
  select coalesce(sum(n) filter (where day = current_date), 0), coalesce(sum(n), 0) into v_jour, v_mois
    from klipia_usage where kind = 'relais' and day > current_date - 30;
  if v_jour + p_ko > p_max_jour or v_mois + p_ko > p_max_mois then return false; end if;
  insert into klipia_usage(day, who, kind, n) values (current_date, 'tous', 'relais', p_ko)
  on conflict (day, who, kind) do update set n = klipia_usage.n + excluded.n;
  return true;
end $$;
revoke all on function public.klipia_relais(integer, integer, integer) from public, anon, authenticated;
grant execute on function public.klipia_relais(integer, integer, integer) to service_role;
