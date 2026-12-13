-- Restore the three pre-2C.1 policies and column grants. Pair with the
-- previous client. No rows are changed, including internal reservations.
begin;

revoke insert (status) on public.bookings from authenticated;

alter policy visible on public.bookings
  to authenticated
  using (
    (select ceit.membership()) in ('admin', 'owner')
    or ((select ceit.membership()) is not null and user_id = (select auth.uid()))
  );

alter policy request on public.bookings
  to authenticated
  with check (
    (select ceit.membership()) is not null
    and user_id = (select auth.uid())
    and status = 'pending'
  );

alter policy decide on public.bookings
  to authenticated
  using (
    (select ceit.membership()) in ('admin', 'owner')
    or (
      (select ceit.membership()) is not null
      and user_id = (select auth.uid())
      and status in ('approved', 'pending')
    )
  )
  with check (
    (select ceit.membership()) in ('admin', 'owner')
    or (
      (select ceit.membership()) is not null
      and user_id = (select auth.uid())
      and status = 'cancelled'
    )
  );

commit;
