-- Remove the legacy daily cap of five community submissions per user.
-- The submit_multi RPC already performs validation, duplicate and account-ban checks.
drop trigger if exists trg_limit_community_submit on public.communities;
