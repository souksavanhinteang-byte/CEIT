-- Review only. Apply together with the classroom client.
-- Keep the pending default, status check, exclusion constraint, signals
-- and busy_room_slots SECURITY DEFINER function unchanged.
begin;

alter policy visible on public.bookings
  to authenticated
  using ((select ceit.membership()) in ('owner', 'admin'));

-- Existing grants allow insertion of room, purpose and timestamps only.
-- user_id continues to default to auth.uid() and cannot be supplied.
grant insert (status) on public.bookings to authenticated;
alter policy request on public.bookings
  to authenticated
  with check (
    (select ceit.membership()) in ('owner', 'admin')
    and user_id = (select auth.uid())
    and status = 'approved'
    and exists (
      select 1 from public.rooms r
      where r.code = bookings.room and r.status <> 'closed'
    )
  );

-- Only status is writable. Retain legacy decisions and allow cancellation
-- even if the room has since closed. No DELETE privilege is granted.
alter policy decide on public.bookings
  to authenticated
  using (
    (select ceit.membership()) in ('owner', 'admin')
    and status in ('pending', 'approved')
  )
  with check (
    (select ceit.membership()) in ('owner', 'admin')
    and (
      status in ('cancelled', 'rejected')
      or (status = 'approved' and exists (
        select 1 from public.rooms r
        where r.code = bookings.room and r.status <> 'closed'
      ))
    )
  );

commit;
