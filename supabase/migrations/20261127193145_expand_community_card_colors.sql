alter table public.communities drop constraint if exists communities_card_theme_check;
alter table public.communities add constraint communities_card_theme_check
check (card_theme = any (array[
'default','violet','ocean','sunset','emerald','ruby','gold','blue','midnight',
'crimson','coral','pink','lavender','ice','turquoise','lime','forest','amber','copper','graphite','plum','mint','sand'
]::text[]));
