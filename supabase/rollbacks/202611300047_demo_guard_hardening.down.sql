-- Reversión de 047: devuelve el permiso por defecto de PUBLIC (estado de 045). No es recomendable: solo existe para poder deshacer.
grant execute on function private.configuration_demo_guard() to public;
