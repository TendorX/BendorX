-- Indexes for bounded support conversation pages and the staff queue ordering.
create index if not exists support_messages_ticket_id_desc_idx
  on public.support_messages (ticket_id, id desc);

create index if not exists support_tickets_updated_id_desc_idx
  on public.support_tickets (updated_at desc, id desc);
