-- Remove the legacy daily cap of five community submissions per user.
-- Validation, duplicate checks and account-ban checks remain in tx_submit_multi.

drop trigger if exists trg_limit_community_submit on public.communities;
