-- US-106 (#440), ADR-057: cuotas de una deuda y mes de vencimiento.
-- Fija el par de C7 de debt_installments, I19 e I20 (vista debt_installment_violations), el vencimiento en
-- create_debt y update_debt (C6), y saldar/reabrir sobre las cuotas. Datos ficticios; todo se revierte (ADR-015).
begin;
select plan(55);

insert into auth.users (id, instance_id, aud, role, email) values
  ('10600000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','us106a@test.local'),
  ('10600000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','us106b@test.local');
insert into categories (id, user_id, name) values
  ('c1060000-0000-0000-0000-000000000001','10600000-0000-0000-0000-00000000000a','Comida');
insert into accounts (id, user_id, name, type, currency) values
  ('a1060000-0000-0000-0000-000000000001','10600000-0000-0000-0000-00000000000a','Visa','credit_card','ARS');

-- Una deuda ya saldada insertada por el dueño de la tabla: el trigger le da su cuota paga.
insert into debts (id, user_id, person, amount, currency, fx_rate, direction, status, settled_at, incurred_on) values
  ('d1060000-0000-0000-0000-000000000001','10600000-0000-0000-0000-00000000000a','Vieja',300.00,'ARS',null,'owed_to_me','settled','2026-08-20 12:00:00+00','2026-08-01');

set local role authenticated;
set local request.jwt.claims = '{"sub":"10600000-0000-0000-0000-00000000000a","role":"authenticated"}';

create temp table d as
select
  public.create_debt('owed_to_me', 'Juan', 10000, 'ARS', null, '2026-08-15') as sin_venc,
  public.create_debt('i_owe', 'Marcos', 33.33, 'USD', 1234.5678, '2026-08-16', 'Pasajes', '2027-03-15') as con_venc,
  public.create_debt('owed_to_me', 'Ana', 500, 'ARS', null, '2026-08-17', null, '2026-08-01') as mismo_mes,
  public.create_debt('owed_to_me', 'Borde', 500, 'ARS', null, '2026-08-17', null, '2031-08-31') as borde,
  public.create_transaction('expense', 40000, 'ARS', null, 'c1060000-0000-0000-0000-000000000001',
    'a1060000-0000-0000-0000-000000000001', 1, '2026-08-19', null, array['Sofía'], array[15000]) as gasto;
select set_config('t.linked', (select id::text from debts where transaction_id = (select gasto from d)), true);

-- ---------------------------------------------------------------------------
-- Toda deuda nace con una cuota (I19)
-- ---------------------------------------------------------------------------
select is((select count(*) from debt_installments), 6::bigint, 'I19: cada una de las 6 deudas tiene su cuota');
select is((select array[installment_number::text, amount::text, amount_ars::text, coalesce(due_period::text, '-'), coalesce(paid_at::text, '-')]
             from debt_installments where debt_id = (select sin_venc from d)),
  array['1', '10000.00', '10000.00', '-', '-'], 'create_debt sin vencimiento: cuota 1 por el total, sin vencimiento ni pago');
select is((select array[amount::text, amount_ars::text] from debt_installments where debt_id = (select con_venc from d)),
  (select array[amount::text, amount_ars::text] from debts where id = (select con_venc from d)),
  'en US$, la cuota lleva el monto y el amount_ars congelado de la deuda (C5)');
select is((select amount::text from debt_installments where debt_id = current_setting('t.linked')::uuid), '15000.00',
  'la deuda de un gasto (create_transaction, sin cambios) también nace con su cuota');
select is((select paid_at from debt_installments where debt_id = 'd1060000-0000-0000-0000-000000000001'),
  '2026-08-20 12:00:00+00'::timestamptz, 'una deuda insertada ya saldada tiene la cuota paga en su settled_at (I20)');
select is((select installments_count from debts where id = (select sin_venc from d)), 1, 'installments_count es 1 por defecto');

-- ---------------------------------------------------------------------------
-- Vencimiento en create_debt (ADR-057 §5)
-- ---------------------------------------------------------------------------
select is((select due_period::text from debt_installments where debt_id = (select con_venc from d)), '2027-03-01',
  'CA-1: el vencimiento se guarda como el día 1 de su mes');
select is((select due_period::text from debt_installments where debt_id = (select mismo_mes from d)), '2026-08-01',
  'el mismo mes de la deuda es un vencimiento válido');
select is((select due_period::text from debt_installments where debt_id = (select borde from d)), '2031-08-01',
  'CA-4: 60 meses después del mes de la deuda se acepta');
select throws_ok($$select public.create_debt('owed_to_me', 'Juan', 100, 'ARS', null, '2026-08-17', null, '2026-07-31')$$,
  '23514', 'El vencimiento no puede ser anterior al mes de la deuda', 'CA-3: un vencimiento anterior al mes de la deuda se rechaza');
select throws_ok($$select public.create_debt('owed_to_me', 'Juan', 100, 'ARS', null, '2026-08-17', null, '2031-09-01')$$,
  '23514', 'El vencimiento puede ser hasta 5 años después de la deuda', 'CA-4: 61 meses después se rechaza');

-- ---------------------------------------------------------------------------
-- Vencimiento en update_debt
-- ---------------------------------------------------------------------------
select lives_ok(format($f$select public.update_debt(%L, 'Juan', 10000, p_due_period => '2026-12-09')$f$, (select sin_venc from d)),
  'se pone un vencimiento a una deuda que no tenía');
select is((select due_period::text from debt_installments where debt_id = (select sin_venc from d)), '2026-12-01', 'queda en diciembre');
select lives_ok(format($f$select public.update_debt(%L, 'Juan Pérez', 10000, 'Nota')$f$, (select sin_venc from d)),
  'editar otra cosa sin p_due_period');
select is((select due_period::text from debt_installments where debt_id = (select sin_venc from d)), '2026-12-01',
  'CA-5: editar otra cosa conserva el vencimiento');
select lives_ok(format($f$select public.update_debt(%L, 'Juan Pérez', 12000.55)$f$, (select sin_venc from d)),
  'cambiar el monto reparte de nuevo');
select is((select array[amount::text, amount_ars::text, due_period::text] from debt_installments where debt_id = (select sin_venc from d)),
  array['12000.55', '12000.55', '2026-12-01'], 'la cuota sigue al monto nuevo y conserva el vencimiento');
select lives_ok(format($f$select public.update_debt(%L, 'Juan Pérez', 12000.55, p_clear_due_period => true)$f$, (select sin_venc from d)),
  'p_clear_due_period saca el vencimiento');
select is((select due_period from debt_installments where debt_id = (select sin_venc from d)), null, 'CA-5: queda sin vencimiento');
select throws_ok(format($f$select public.update_debt(%L, 'Juan', 100, p_due_period => '2027-01-01', p_clear_due_period => true)$f$, (select sin_venc from d)),
  '23514', 'Elegí un vencimiento o sacalo, no las dos cosas', 'poner y sacar a la vez se rechaza');
select throws_ok(format($f$select public.update_debt(%L, 'Juan', 100, p_due_period => '2026-07-01')$f$, (select sin_venc from d)),
  '23514', 'El vencimiento no puede ser anterior al mes de la deuda', 'CA-3: también por update_debt');
select throws_ok(format($f$select public.update_debt(%L, 'Ana', 500, p_incurred_on => '2026-09-05')$f$, (select mismo_mes from d)),
  '23514', 'El vencimiento no puede ser anterior al mes de la deuda',
  'mover la fecha de la deuda después de su vencimiento se rechaza: se revalida el que ya tenía');
select is((select incurred_on::text from debts where id = (select mismo_mes from d)), '2026-08-17', 'el rechazo no cambió nada');
select lives_ok(format($f$select public.update_debt(%L, 'Sofía', 15000, p_due_period => '2026-10-01')$f$, current_setting('t.linked')),
  'la deuda de un gasto también acepta un vencimiento');
select is((select due_period::text from debt_installments where debt_id = current_setting('t.linked')::uuid), '2026-10-01',
  'queda en octubre');

-- ---------------------------------------------------------------------------
-- Saldar y reabrir mantienen I20
-- ---------------------------------------------------------------------------
select public.settle_debt((select con_venc from d));
select is((select paid_at from debt_installments where debt_id = (select con_venc from d)),
  (select settled_at from debts where id = (select con_venc from d)), 'CA-7: saldar paga la cuota con el settled_at de la deuda');
select throws_ok(format($f$select public.update_debt(%L, 'Marcos', 33.33, p_due_period => '2027-05-01')$f$, (select con_venc from d)),
  '23514', 'Una deuda saldada no se puede editar: volvela a pendiente primero', 'una saldada no cambia su vencimiento');
select public.reopen_debt((select con_venc from d));
select is((select paid_at from debt_installments where debt_id = (select con_venc from d)), null, 'CA-7: reabrir deja la cuota pendiente');
select is((select due_period::text from debt_installments where debt_id = (select con_venc from d)), '2027-03-01',
  'saldar y reabrir no tocan el vencimiento');
select public.reopen_debt('d1060000-0000-0000-0000-000000000001');
select is((select paid_at from debt_installments where debt_id = 'd1060000-0000-0000-0000-000000000001'), null,
  'reabrir una deuda que nació saldada también deja su cuota pendiente');

-- ---------------------------------------------------------------------------
-- Varias cuotas (preparadas por el dueño; la UI llega con US-107): reabrir deshace solo el último pago
-- ---------------------------------------------------------------------------
reset role;
update debts set installments_count = 3, amount = 100 where id = (select mismo_mes from d);
select public.regenerate_debt_installments((select mismo_mes from d), '2026-11-20');
update debt_installments set paid_at = '2026-11-25 10:00:00+00'
 where debt_id = (select mismo_mes from d) and installment_number = 1;
set local role authenticated;
set local request.jwt.claims = '{"sub":"10600000-0000-0000-0000-00000000000a","role":"authenticated"}';

select is((select array_agg(amount::text || '@' || due_period::text order by installment_number) from debt_installments where debt_id = (select mismo_mes from d)),
  array['33.33@2026-11-01', '33.33@2026-12-01', '33.34@2027-01-01'],
  'I19: $100 en 3 cuotas reparte 33,33 + 33,33 + 33,34 en meses consecutivos (C3)');
select throws_ok(format($f$select public.update_debt(%L, 'Ana', 90)$f$, (select mismo_mes from d)),
  '23514', 'Deshacé los pagos de la deuda antes de cambiar el monto o las cuotas', 'con una cuota paga no cambia el monto');
select lives_ok(format($f$select public.update_debt(%L, 'Ana María', 100)$f$, (select mismo_mes from d)),
  'con una cuota paga sí cambia la persona');
select public.settle_debt((select mismo_mes from d));
select is((select count(*) from debt_installments where debt_id = (select mismo_mes from d) and paid_at = now()), 2::bigint,
  '«Saldar todo» paga las dos pendientes con el mismo now()');
select is((select settled_at from debts where id = (select mismo_mes from d)), now(), 'settled_at es el último pago (I20)');
select public.reopen_debt((select mismo_mes from d));
select is((select array_agg(installment_number order by installment_number) from debt_installments
            where debt_id = (select mismo_mes from d) and paid_at is not null), array[1],
  'reabrir deshace solo el último pago: la cuota pagada antes sigue paga');
select is((select status::text from debts where id = (select mismo_mes from d)), 'pending', 'y la deuda vuelve a pendiente');

select throws_ok(format($f$select public.update_debt(%L, 'Ana', 100, p_clear_due_period => true)$f$, (select mismo_mes from d)),
  '23514', 'Elegí el mes de la primera cuota', 'I19: una deuda de varias cuotas no se queda sin vencimiento');

-- Una cuota paga por fuera de las RPC (sin coincidir con settled_at): reabrir igual deja una pendiente (I20).
select public.settle_debt((select sin_venc from d));
reset role;
update debt_installments set paid_at = '2026-09-01 10:00:00+00' where debt_id = (select sin_venc from d);
update debts set settled_at = '2026-09-01 10:00:00+00' where id = (select sin_venc from d);
update debt_installments set paid_at = '2026-08-31 10:00:00+00' where debt_id = (select sin_venc from d);
set local role authenticated;
set local request.jwt.claims = '{"sub":"10600000-0000-0000-0000-00000000000a","role":"authenticated"}';
select public.reopen_debt((select sin_venc from d));
select is((select paid_at from debt_installments where debt_id = (select sin_venc from d)), null,
  'reopen_debt deshace la cuota de pago más reciente aunque no coincida con settled_at');
select is((select status::text from debts where id = (select sin_venc from d)), 'pending', 'y la deuda queda pendiente');

select is_empty($$select debt_id from debt_installment_violations$$, 'I19 e I20: la vista de integridad no devuelve filas');

-- ---------------------------------------------------------------------------
-- La vista detecta lo que se escribe por fuera de las RPC
-- ---------------------------------------------------------------------------
reset role;
update debt_installments set amount = amount + 0.01 where debt_id = (select sin_venc from d);
update debts set status = 'settled', settled_at = now() where id = (select borde from d);
select set_config('t.bad', (select string_agg(debt_id::text, ',' order by debt_id) from debt_installment_violations), true);
select is(current_setting('t.bad'),
  (select string_agg(x::text, ',' order by x) from unnest(array[(select sin_venc from d), (select borde from d)]) as x),
  'la vista marca una suma que no cuadra (I19) y una saldada con la cuota pendiente (I20)');
update debt_installments set amount = amount - 0.01 where debt_id = (select sin_venc from d);
update debts set status = 'pending', settled_at = null where id = (select borde from d);

-- ---------------------------------------------------------------------------
-- C7: par de autorización y escritura solo por RPC
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"10600000-0000-0000-0000-00000000000b","role":"authenticated"}';
select is((select count(*) from debt_installments), 0::bigint, 'C7: otra sesión no ve las cuotas de A');
select is((select count(*) from debt_installment_violations), 0::bigint, 'C7: otra sesión no ve filas de A en la vista');
select throws_ok($$insert into debt_installments (debt_id, installment_number, amount, amount_ars) values (gen_random_uuid(), 1, 1, 1)$$,
  '42501', null, 'authenticated no inserta cuotas directo');
select throws_ok($$update debt_installments set paid_at = now()$$, '42501', null, 'authenticated no actualiza cuotas directo');
select throws_ok($$delete from debt_installments$$, '42501', null, 'authenticated no borra cuotas directo');
select throws_ok(format($f$select public.regenerate_debt_installments(%L, null)$f$, (select sin_venc from d)),
  '42501', null, 'regenerate_debt_installments es interna');
select throws_ok($$select public.normalize_debt_due_period('2026-08-01', '2026-08-01')$$,
  '42501', null, 'normalize_debt_due_period es interna');
select throws_ok(format($f$select public.update_debt(%L, 'x', 1, p_due_period => '2026-12-01')$f$, (select sin_venc from d)),
  'PT404', 'Deuda no encontrada', 'B no edita el vencimiento de una deuda de A');

set local role anon;
select throws_ok($$select count(*) from debt_installments$$, '42501', null, 'C7: anon recibe permission denied en debt_installments');
select throws_ok($$select count(*) from debt_installment_violations$$, '42501', null, 'C7: anon recibe permission denied en la vista');

-- ---------------------------------------------------------------------------
-- Las cuotas se van con su deuda
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"10600000-0000-0000-0000-00000000000a","role":"authenticated"}';
select public.delete_debt((select borde from d));
reset role;
select is((select count(*) from debt_installments where debt_id = (select borde from d)), 0::bigint,
  'delete_debt borra las cuotas por la cascada');
select is((select count(*) from debt_installments i where not exists (select 1 from debts x where x.id = i.debt_id)), 0::bigint,
  'no quedan cuotas sin deuda');
select col_is_fk('debt_installments', array['debt_id', 'user_id'], 'la FK a debts es compuesta (debt_id, user_id)');

select * from finish();
rollback;
