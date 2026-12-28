-- manager_candidate_ids() is for signed-in users only. Supabase's default
-- privileges also granted it to anon; take that back.
revoke execute on function public.manager_candidate_ids() from anon;
