-- Limite par membre réglable sans redéployer : klipia_cfg, clé « limite_<fonction> ».
-- Le total du site (p_max_all) ne change pas : le plafond de dépense reste le même.
-- Retour arrière : delete from klipia_cfg where k = 'limite_media';
create or replace function public.klipia_hit(p_who text, p_kind text, p_max_who integer, p_max_all integer)
returns boolean language plpgsql security definer set search_path to 'public' as $function$
declare v_who int; v_all int; v_max int := p_max_who; v_cfg text;
begin
  if p_max_who < 1 then return false; end if;
  select v into v_cfg from klipia_cfg where k = 'limite_' || p_kind;
  if v_cfg ~ '^[0-9]{1,6}$' then v_max := v_cfg::int; end if;
  if v_max < 1 then return false; end if;
  select coalesce(sum(n),0) into v_all from klipia_usage where day = current_date and kind = p_kind;
  if v_all >= p_max_all then return false; end if;
  insert into klipia_usage(day, who, kind, n) values (current_date, p_who, p_kind, 1)
  on conflict (day, who, kind) do update set n = klipia_usage.n + 1 where klipia_usage.n < v_max
  returning n into v_who;
  return v_who is not null;
end $function$;
insert into klipia_cfg(k, v) values ('limite_media', '1000') on conflict (k) do update set v = excluded.v;
