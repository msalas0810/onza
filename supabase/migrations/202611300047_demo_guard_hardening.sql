-- Endurecimiento de 045. ADITIVA (R4): solo revoca un permiso.
-- `private.configuration_demo_guard()` es la función del trigger que impide encender los flags de demo sin `demo_enabled`. Nació
-- con el permiso de ejecución por defecto para PUBLIC (la convención del repo es que toda función privada lo revoque). Un trigger
-- no necesita que quien dispara el cambio tenga EXECUTE (solo quien crea el trigger), así que revocarlo no cambia su efecto.
revoke execute on function private.configuration_demo_guard() from public,anon,authenticated;
