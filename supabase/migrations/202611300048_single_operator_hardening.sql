-- 048 · Un solo operador, de verdad. ADITIVA salvo la redefinición de `private.is_onza()`.
-- Auditoría 2026-11-29: `private.platform_operators` solo tenía el candado de escritura (`onza.allow_operator_change`); nada impedía una
-- segunda fila y `onza-dev` llegó a tener dos operadores. Y `is_onza()` aceptaba además una membresía heredada con rol `onza`, que
-- ninguna ruta de la aplicación puede conceder pero que daba funciones de plataforma sin pasar por el operador único.
--  1) Una sola fila en la lista de operadores (índice único sobre una constante).
--  2) El correo de esa fila solo puede ser el del dueño. El sandbox, con su cuenta ficticia, declara la excepción con
--     `onza.allow_sandbox_operator` dentro de su propia transacción (supabase/sandbox/accounts.sql).
--  3) `is_onza()` = operador con sesión de Google. La membresía `onza` queda inerte para funciones de plataforma.
create unique index platform_operators_single on private.platform_operators((true));

create or replace function private.platform_operators_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if coalesce(current_setting('onza.allow_operator_change',true),'')<>'on' then raise exception 'OPERATOR_LIST_LOCKED'; end if;
 if tg_op<>'DELETE' and lower(btrim(new.email))<>'admin.choliempresas@gmail.com'
    and coalesce(current_setting('onza.allow_sandbox_operator',true),'')<>'on' then raise exception 'OPERATOR_EMAIL_FIXED'; end if;
 return coalesce(new,old);
end $$;

create or replace function private.is_onza() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false and private.auth_is_google() and private.is_platform_operator() $$;
