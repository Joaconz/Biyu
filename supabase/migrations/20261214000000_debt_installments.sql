-- US-106 (#440), ADR-057: toda deuda tiene una o más cuotas, cada una con su mes de vencimiento opcional.
--
-- 1. debts.installments_count (1 a 24, default 1) y unique (id, user_id), destino de la FK compuesta.
-- 2. debt_installments: las cuotas. De solo lectura para el cliente (C7); la escriben un trigger after insert en
--    debts (cuota 1 de toda deuda nueva, también las de create_transaction, que no cambia) y las RPC de deudas.
-- 3. regenerate_debt_installments: reparte de nuevo amount y amount_ars con la regla de las imputaciones (C3,
--    ADR-013: base truncada, la última absorbe el resto). Interna: sin execute para authenticated.
-- 4. Completa las deudas existentes con una cuota cada una (paid_at = settled_at, sin vencimiento).
-- 5. create_debt suma p_due_period; update_debt suma p_due_period y p_clear_due_period. Cambian las firmas: se
--    borran las funciones y se vuelven a dar los permisos (C15).
-- 6. settle_debt paga las cuotas pendientes con el mismo now(); reopen_debt deshace el último pago (las cuotas cuyo
--    paid_at es el settled_at de la deuda). Con una cuota es lo mismo que antes (I20).
-- 7. Vista debt_installment_violations (security_invoker): deudas que no cumplen I19 o I20. No debería devolver filas.

-- 1 -------------------------------------------------------------------------------------------------------------
alter table public.debts
  add column installments_count int not null default 1,
  add constraint debts_installments_count_range check (installments_count between 1 and 24),
  add constraint debts_id_user_uq unique (id, user_id);

comment on column public.debts.installments_count is
  'Cuántas cuotas tiene la deuda (ADR-057). Una deuda común tiene una. Sus filas están en debt_installments (I19).';

-- 2 -------------------------------------------------------------------------------------------------------------
create table public.debt_installments (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  debt_id            uuid not null,
  installment_number int not null,
  amount             numeric(14,2) not null,
  amount_ars         numeric(14,2) not null,
  due_period         date,
  paid_at            timestamptz,
  constraint debt_installments_debt_fk foreign key (debt_id, user_id)
    references public.debts (id, user_id) on delete cascade,
  constraint debt_installments_number_uq unique (debt_id, installment_number),
  constraint debt_installments_number_positive check (installment_number >= 1),
  constraint debt_installments_amount_positive check (amount > 0),         -- I4
  constraint debt_installments_amount_ars_positive check (amount_ars > 0), -- I4
  constraint debt_installments_due_first_day check (due_period is null or extract(day from due_period) = 1)
);

comment on table public.debt_installments is
  'Cuotas de una deuda (ADR-057). Suman exactamente la deuda en las dos monedas (I19); la deuda está saldada si y solo si todas tienen paid_at (I20).';
comment on column public.debt_installments.due_period is
  'Día 1 del mes en que vence la cuota, o null si la deuda de una cuota no tiene vencimiento.';

-- unique (debt_id, installment_number) ya indexa debt_id (la FK y su cascada). Este sirve a «qué vence este mes».
create index debt_installments_user_due_idx on public.debt_installments (user_id, due_period);

alter table public.debt_installments enable row level security;

create policy select_own_rows on public.debt_installments for select to authenticated
  using (user_id = (select auth.uid()));

-- Privilegios mínimos: solo lectura para authenticated, nada para anon (C7). Se escribe por RPC (ADR-057 §4).
revoke all on public.debt_installments from anon, authenticated;
grant select on public.debt_installments to authenticated, service_role;

-- 3 -------------------------------------------------------------------------------------------------------------
-- Reemplaza las cuotas de una deuda por installments_count cuotas nuevas, con vencimientos consecutivos desde
-- p_first_due (null: sin vencimiento). paid_at queda en settled_at si la deuda está saldada (las filas que crea la
-- migración o un insert de una deuda ya saldada) y en null si está pendiente. Quien llama valida que se pueda.
create function public.regenerate_debt_installments(p_debt_id uuid, p_first_due date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_debt     public.debts%rowtype;
  v_base     numeric(14,2);
  v_base_ars numeric(14,2);
  v_paid     timestamptz;
begin
  select * into v_debt from public.debts where id = p_debt_id;
  if not found then
    raise exception 'regenerate_debt_installments: la deuda % no existe', p_debt_id;
  end if;

  v_base := trunc(v_debt.amount / v_debt.installments_count, 2);
  v_base_ars := trunc(v_debt.amount_ars / v_debt.installments_count, 2);
  v_paid := case when v_debt.status = 'settled' then v_debt.settled_at end;

  delete from public.debt_installments where debt_id = p_debt_id;
  insert into public.debt_installments (user_id, debt_id, installment_number, amount, amount_ars, due_period, paid_at)
  select v_debt.user_id, v_debt.id, k,
         case when k = v_debt.installments_count then v_debt.amount - v_base * (v_debt.installments_count - 1) else v_base end,
         case when k = v_debt.installments_count then v_debt.amount_ars - v_base_ars * (v_debt.installments_count - 1) else v_base_ars end,
         (date_trunc('month', p_first_due::timestamp) + make_interval(months => k - 1))::date,
         v_paid
    from generate_series(1, v_debt.installments_count) as k;
end $$;

revoke execute on function public.regenerate_debt_installments(uuid, date) from public, anon, authenticated;

-- Toda deuda nueva nace con sus cuotas, sin vencimiento (I19). Cubre cualquier camino de alta.
create function public.debts_create_installments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.regenerate_debt_installments(new.id, null);
  return null;
end $$;

revoke execute on function public.debts_create_installments() from public, anon, authenticated;

create trigger debts_create_installments
  after insert on public.debts
  for each row execute function public.debts_create_installments();

-- 4 -------------------------------------------------------------------------------------------------------------
insert into public.debt_installments (user_id, debt_id, installment_number, amount, amount_ars, due_period, paid_at)
select d.user_id, d.id, 1, d.amount, d.amount_ars, null, case when d.status = 'settled' then d.settled_at end
  from public.debts d
 where not exists (select 1 from public.debt_installments i where i.debt_id = d.id);

-- Valida el vencimiento de una deuda contra su fecha (ADR-057 §5) y lo devuelve como día 1 del mes.
create function public.normalize_debt_due_period(p_due date, p_incurred_on date)
returns date
language plpgsql
immutable -- con ::timestamp, date_trunc no depende de la zona de la sesión
set search_path = ''
as $$
declare
  v_due   date := date_trunc('month', p_due::timestamp)::date;
  v_first date := date_trunc('month', p_incurred_on::timestamp)::date;
begin
  if p_due is null then
    return null;
  end if;
  if v_due < v_first then
    raise exception 'El vencimiento no puede ser anterior al mes de la deuda' using errcode = 'check_violation';
  end if;
  if v_due > (v_first::timestamp + interval '60 months')::date then
    raise exception 'El vencimiento puede ser hasta 5 años después de la deuda' using errcode = 'check_violation';
  end if;
  return v_due;
end $$;

revoke execute on function public.normalize_debt_due_period(date, date) from public, anon, authenticated;

-- 5 -------------------------------------------------------------------------------------------------------------
drop function public.create_debt(public.debt_direction, text, numeric, public.currency_code, numeric, date, text);

create function public.create_debt(
  p_direction   public.debt_direction,
  p_person      text,
  p_amount      numeric,
  p_currency    public.currency_code,
  p_fx_rate     numeric,
  p_incurred_on date,
  p_notes       text default null,
  p_due_period  date default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_person text;
  v_notes  text;
  v_ars    numeric;
  v_due    date;
  v_id     uuid;
begin
  if v_user is null then
    raise exception 'create_debt requiere una sesión' using errcode = '42501';
  end if;

  if p_direction is null or p_currency is null then
    raise exception 'Dirección y moneda son obligatorias' using errcode = 'check_violation';
  end if;

  v_person := public.trim_js(coalesce(p_person, ''));
  if v_person = '' then
    raise exception 'Ingresá el nombre de la persona' using errcode = 'check_violation';
  end if;
  if char_length(v_person) > 60 then
    raise exception 'La persona admite hasta 60 caracteres' using errcode = 'check_violation';
  end if;

  if p_amount is null or p_amount = 'NaN'::numeric or p_amount <= 0 then
    raise exception 'I4: el monto debe ser mayor a cero' using errcode = 'check_violation';
  end if;
  if p_amount <> round(p_amount, 2) then
    raise exception 'I4: el monto admite hasta 2 decimales' using errcode = 'check_violation';
  end if;

  if (p_currency = 'USD') <> (p_fx_rate is not null) then
    raise exception 'I5: fx_rate es obligatorio si y solo si la moneda es USD' using errcode = 'check_violation';
  end if;
  if p_fx_rate is not null and (p_fx_rate = 'NaN'::numeric or round(p_fx_rate, 4) <= 0) then -- la columna es numeric(14,4)
    raise exception 'I5: fx_rate debe ser mayor a cero' using errcode = 'check_violation';
  end if;
  if p_fx_rate > 9999999999.9999 then
    raise exception 'El tipo de cambio es demasiado grande' using errcode = 'check_violation';
  end if;

  -- amount_ars es una columna generada numeric(14,2) con CHECK > 0: sin esto, un overflow o un
  -- redondeo a 0,00 llegarían como errores crudos de Postgres (DEF-012, DEF-013).
  if p_currency = 'USD' then
    v_ars := round(p_amount * round(p_fx_rate, 4), 2);
    if v_ars > 999999999999.99 then
      raise exception 'En pesos daría más que el máximo de $999.999.999.999,99' using errcode = 'check_violation';
    end if;
    if v_ars = 0 then
      raise exception 'I4: en pesos daría menos de $0,01' using errcode = 'check_violation';
    end if;
  end if;

  if p_incurred_on is null then
    raise exception 'La fecha es obligatoria' using errcode = 'check_violation';
  end if;
  -- FR-06, ADR-021: "hoy" es la fecha de Argentina.
  if p_incurred_on > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'La fecha no puede ser posterior a hoy' using errcode = 'check_violation';
  end if;

  v_notes := nullif(public.trim_js(coalesce(p_notes, '')), '');
  if char_length(v_notes) > 200 then
    raise exception 'La nota admite hasta 200 caracteres' using errcode = 'check_violation';
  end if;

  v_due := public.normalize_debt_due_period(p_due_period, p_incurred_on);

  -- El trigger debts_create_installments crea la cuota 1 sin vencimiento.
  insert into public.debts (user_id, person, amount, currency, fx_rate, direction, incurred_on, notes)
  values (v_user, v_person, p_amount, p_currency, p_fx_rate, p_direction, p_incurred_on, v_notes)
  returning id into v_id;

  if v_due is not null then
    update public.debt_installments set due_period = v_due where debt_id = v_id;
  end if;

  return v_id;
end $$;

revoke execute on function public.create_debt(public.debt_direction, text, numeric, public.currency_code, numeric, date, text, date)
  from public, anon;
grant execute on function public.create_debt(public.debt_direction, text, numeric, public.currency_code, numeric, date, text, date)
  to authenticated;

drop function public.update_debt(uuid, text, numeric, text, date, public.debt_direction);

-- p_due_period en null conserva el vencimiento; p_clear_due_period = true lo saca (ADR-057 §5). Si cambian el
-- monto o el vencimiento, las cuotas se reparten de nuevo; eso no se hace con cuotas pagas (§7).
create function public.update_debt(
  p_debt_id           uuid,
  p_person            text,
  p_amount            numeric,
  p_notes             text default null,
  p_incurred_on       date default null,
  p_direction         public.debt_direction default null,
  p_due_period        date default null,
  p_clear_due_period  boolean default false
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user      uuid := auth.uid();
  v_debt      public.debts%rowtype;
  v_tx        public.transactions%rowtype;
  v_person    text;
  v_notes     text;
  v_ars       numeric;
  v_date      date;
  v_direction public.debt_direction;
  v_old_due   date;
  v_due       date;
begin
  if v_user is null then
    raise exception 'update_debt requiere una sesión' using errcode = '42501';
  end if;

  -- FOR UPDATE: dos ediciones, o una edición y saldar, se ordenan.
  select d.* into v_debt
    from public.debts d
    left join public.transactions t on t.id = d.transaction_id
   where d.id = p_debt_id
     and d.user_id = v_user
     and t.deleted_at is null
     for update of d;
  if not found then
    raise exception 'Deuda no encontrada' using errcode = 'PT404';
  end if;
  if v_debt.status = 'settled' then
    raise exception 'Una deuda saldada no se puede editar: volvela a pendiente primero' using errcode = 'check_violation';
  end if;

  v_person := public.trim_js(coalesce(p_person, ''));
  if v_person = '' then
    raise exception 'Ingresá el nombre de la persona' using errcode = 'check_violation';
  end if;
  if char_length(v_person) > 60 then
    raise exception 'La persona admite hasta 60 caracteres' using errcode = 'check_violation';
  end if;

  if p_amount is null or p_amount = 'NaN'::numeric or p_amount <= 0 then
    raise exception 'I4: el monto debe ser mayor a cero' using errcode = 'check_violation';
  end if;
  if p_amount <> round(p_amount, 2) then
    raise exception 'I4: el monto admite hasta 2 decimales' using errcode = 'check_violation';
  end if;
  -- amount_ars es una columna generada numeric(14,2) con CHECK > 0: sin esto, un overflow o un redondeo a
  -- 0,00 llegarían como errores crudos de Postgres (DEF-012, DEF-013).
  v_ars := case when v_debt.currency = 'USD' then round(p_amount * v_debt.fx_rate, 2) else p_amount end;
  if v_ars > 999999999999.99 then
    raise exception 'En pesos daría más que el máximo de $999.999.999.999,99' using errcode = 'check_violation';
  end if;
  if v_ars = 0 then
    raise exception 'I4: en pesos daría menos de $0,01' using errcode = 'check_violation';
  end if;

  v_notes := nullif(public.trim_js(coalesce(p_notes, '')), '');
  if char_length(v_notes) > 200 then
    raise exception 'La nota admite hasta 200 caracteres' using errcode = 'check_violation';
  end if;

  if v_debt.transaction_id is not null then
    -- La deuda de un gasto: fecha y dirección son las del gasto (ADR-036).
    if (p_incurred_on is not null and p_incurred_on <> v_debt.incurred_on)
       or (p_direction is not null and p_direction <> v_debt.direction) then
      raise exception 'La fecha y la dirección de una deuda de un gasto no se pueden cambiar' using errcode = 'check_violation';
    end if;
    v_date := v_debt.incurred_on;
    v_direction := v_debt.direction;

    select * into v_tx from public.transactions where id = v_debt.transaction_id;
    if p_amount > v_tx.amount then
      raise exception 'I7: la deuda no puede superar el monto del gasto' using errcode = 'check_violation';
    end if;
    -- Con varias deudas (ADR-040) la suma de todas tampoco puede superarlo, en pesos.
    if v_ars + coalesce((select sum(d.amount_ars) from public.debts d
                          where d.transaction_id = v_debt.transaction_id and d.id <> v_debt.id), 0) > v_tx.amount_ars then
      raise exception 'I7: la suma de las deudas supera el monto de la transacción' using errcode = 'check_violation';
    end if;
  else
    v_date := coalesce(p_incurred_on, v_debt.incurred_on);
    v_direction := coalesce(p_direction, v_debt.direction);
    -- FR-06, ADR-021: "hoy" es la fecha de Argentina.
    if v_date > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
      raise exception 'La fecha no puede ser posterior a hoy' using errcode = 'check_violation';
    end if;
  end if;

  -- ADR-057 §5: el vencimiento.
  if p_clear_due_period and p_due_period is not null then
    raise exception 'Elegí un vencimiento o sacalo, no las dos cosas' using errcode = 'check_violation';
  end if;
  select i.due_period into v_old_due
    from public.debt_installments i
   where i.debt_id = v_debt.id and i.installment_number = 1;
  v_due := case
    when p_clear_due_period then null
    when p_due_period is not null then p_due_period
    else v_old_due
  end;
  -- También con el vencimiento que ya tenía: si cambió la fecha de la deuda, tiene que seguir valiendo.
  v_due := public.normalize_debt_due_period(v_due, v_date);
  -- I19: con más de una cuota todas tienen vencimiento (ADR-057 §7).
  if v_debt.installments_count > 1 and v_due is null then
    raise exception 'Elegí el mes de la primera cuota' using errcode = 'check_violation';
  end if;

  if (p_amount <> v_debt.amount or v_due is distinct from v_old_due)
     and exists (select 1 from public.debt_installments i where i.debt_id = v_debt.id and i.paid_at is not null) then
    raise exception 'Deshacé los pagos de la deuda antes de cambiar el monto o las cuotas' using errcode = 'check_violation';
  end if;

  update public.debts
     set person = v_person, amount = p_amount, notes = v_notes, incurred_on = v_date, direction = v_direction
   where id = v_debt.id;

  if p_amount <> v_debt.amount or v_due is distinct from v_old_due then
    perform public.regenerate_debt_installments(v_debt.id, v_due);
  end if;
end $$;

revoke execute on function public.update_debt(uuid, text, numeric, text, date, public.debt_direction, date, boolean)
  from public, anon;
grant execute on function public.update_debt(uuid, text, numeric, text, date, public.debt_direction, date, boolean)
  to authenticated;

-- 6 -------------------------------------------------------------------------------------------------------------
-- Mismas firmas, mismos mensajes y permisos: create or replace los conserva.
create or replace function public.settle_debt(p_debt_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_status public.debt_status;
begin
  if v_user is null then
    raise exception 'settle_debt requiere una sesión' using errcode = '42501';
  end if;

  -- FOR UPDATE: dos pestañas que saldan a la vez se ordenan y la segunda ve 'settled'.
  select d.status into v_status
    from public.debts d
    left join public.transactions t on t.id = d.transaction_id
   where d.id = p_debt_id
     and d.user_id = v_user
     and t.deleted_at is null
     for update of d;

  if not found then
    raise exception 'La deuda no existe' using errcode = 'check_violation';
  end if;
  if v_status = 'settled' then
    raise exception 'La deuda ya está saldada' using errcode = 'check_violation';
  end if;

  -- «Saldar todo» (ADR-057 §7): las cuotas pendientes se pagan con el mismo now(), que es el settled_at (I20).
  update public.debt_installments
     set paid_at = now()
   where debt_id = p_debt_id and paid_at is null;

  update public.debts
     set status = 'settled', settled_at = now()
   where id = p_debt_id;
end $$;

create or replace function public.reopen_debt(p_debt_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user       uuid := auth.uid();
  v_status     public.debt_status;
  v_settled_at timestamptz;
  v_undone     int;
begin
  if v_user is null then
    raise exception 'reopen_debt requiere una sesión' using errcode = '42501';
  end if;

  select d.status, d.settled_at into v_status, v_settled_at
    from public.debts d
    left join public.transactions t on t.id = d.transaction_id
   where d.id = p_debt_id
     and d.user_id = v_user
     and t.deleted_at is null
     for update of d;

  if not found then
    raise exception 'La deuda no existe' using errcode = 'check_violation';
  end if;
  if v_status = 'pending' then
    raise exception 'La deuda ya está pendiente' using errcode = 'check_violation';
  end if;

  -- Deshace el último pago (ADR-057 §7): las cuotas que se pagaron en el mismo acto que saldó la deuda.
  update public.debt_installments
     set paid_at = null
   where debt_id = p_debt_id and paid_at = v_settled_at;
  -- Si ninguna coincide (una fila escrita por fuera de las RPC), se deshace la de pago más reciente: una deuda
  -- pendiente nunca queda con todas sus cuotas pagas (I20).
  get diagnostics v_undone = row_count;
  if v_undone = 0 then
    update public.debt_installments
       set paid_at = null
     where id = (select i.id from public.debt_installments i
                  where i.debt_id = p_debt_id and i.paid_at is not null
                  order by i.paid_at desc, i.installment_number desc
                  limit 1);
  end if;

  update public.debts
     set status = 'pending', settled_at = null
   where id = p_debt_id;
end $$;

-- 7 -------------------------------------------------------------------------------------------------------------
create view public.debt_installment_violations with (security_invoker = true) as
with i as (
  select i.*,
         first_value(i.due_period) over (partition by i.debt_id order by i.installment_number) as first_due
    from public.debt_installments i
)
select
  d.id                          as debt_id,
  d.user_id,
  d.installments_count,
  count(i.id)                   as installments,
  d.amount                      as debt_amount,
  coalesce(sum(i.amount), 0)    as installments_amount,
  d.amount_ars                  as debt_amount_ars,
  coalesce(sum(i.amount_ars), 0) as installments_amount_ars,
  d.status,
  d.settled_at,
  count(i.paid_at)              as paid_installments,
  max(i.paid_at)                as last_paid_at
from public.debts d
left join i on i.debt_id = d.id
group by d.id
having
  -- I19: cantidad, numeración sin huecos y suma exacta en las dos monedas.
  count(i.id) <> d.installments_count
  or coalesce(min(i.installment_number), 0) <> 1
  or coalesce(max(i.installment_number), 0) <> d.installments_count
  or coalesce(sum(i.amount), 0) <> d.amount
  or coalesce(sum(i.amount_ars), 0) <> d.amount_ars
  -- I19: vencimientos consecutivos desde la cuota 1, y obligatorios con más de una cuota.
  or not coalesce(bool_and(i.due_period is not distinct from
                           (i.first_due + make_interval(months => i.installment_number - 1))::date), true)
  or (d.installments_count > 1 and count(i.due_period) < count(i.id))
  -- I20: saldada si y solo si todas pagas, y settled_at es el último pago.
  or (d.status = 'settled') <> (count(i.id) > 0 and count(i.paid_at) = count(i.id))
  or (d.status = 'settled' and d.settled_at is distinct from max(i.paid_at));

revoke all on public.debt_installment_violations from anon, authenticated;
grant select on public.debt_installment_violations to authenticated, service_role;
