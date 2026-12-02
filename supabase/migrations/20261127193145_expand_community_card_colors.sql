BEGIN;
alter table public.communities drop constraint if exists communities_card_theme_check;
alter table public.communities add constraint communities_card_theme_check
check (card_theme = any (array[
'default','violet','ocean','sunset','emerald','ruby','gold','blue','midnight',
'crimson','coral','pink','lavender','ice','turquoise','lime','forest','amber','copper','graphite','plum','mint','sand'
]::text[]));

ALTER TABLE public.communities DROP CONSTRAINT IF EXISTS communities_card_frame_check;
ALTER TABLE public.communities ADD CONSTRAINT communities_card_frame_check CHECK (card_frame IN ('none','claws','thorns','chain','royal'));
UPDATE public.communities SET card_frame='none' WHERE card_frame NOT IN ('none','claws','thorns','chain','royal');
COMMIT;
