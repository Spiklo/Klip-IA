-- Une demande qui n'a rien livré (service en panne, réponse vide) est rendue : elle ne compte pas dans la limite du jour.
create or replace function public.klipia_rendre(p_who text, p_kind text)
returns void language sql security definer set search_path to 'public' as $$
  update klipia_usage set n = n - 1 where day = current_date and who = p_who and kind = p_kind and n > 0;
$$;
revoke all on function public.klipia_rendre(text, text) from public, anon, authenticated;
grant execute on function public.klipia_rendre(text, text) to service_role;
