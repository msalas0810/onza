-- Reversión de 061: quita el ranking nacional de Juego. No toca datos ni otras funciones.
drop function if exists public.social_leaderboard_national(text);
