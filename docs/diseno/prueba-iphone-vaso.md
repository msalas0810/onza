# Prueba de la piel Vaso en un iPhone (PEN-002)

Esto **no se pudo hacer desde la sesión de Claude** (corre en la nube, sin iPhone ni WebKit). Es una guía para hacerlo en 15 minutos y dejar el resultado en el diario. Hasta que se haga, no se enciende `ONZA_SKIN=vaso` en la demo.

## Preparar (en tu computadora, misma red wifi que el iPhone)

```bash
git fetch origin claude/sharp-thompson-k8t5h7 && git switch claude/sharp-thompson-k8t5h7
npm ci
ONZA_SKIN=vaso npm run demo:local -- --prod --scenarios --lan
```

El comando imprime la dirección de red. Abrila en Safari del iPhone. Sin https no hay cámara: el retiro se valida con el código. Entrá con `/interno` y el código `onza-demo-local-2026`, o como cliente con `maria@correo.demo`.

## Qué mirar

| # | Pantalla | Qué debe verse | Resultado |
| --- | --- | --- | --- |
| 1 | Barra (`/equipo`, rol empleado) | Cada comanda con vaso vertical a la izquierda, línea punteada al 70 %. Las cifras del tiempo no se cortan. | |
| 2 | Barra, comanda atrasada | Vaso lleno hasta el borde, cifra en rosa. El rosa y el vacío no se confunden con «nuevo». | |
| 3 | Barra con luz baja o sol | ¿Se distingue vino / ámbar / rosa / verde a un brazo de distancia? | |
| 4 | Menú del local | Filas como tarjetas, precio a la derecha, botón «+» de 44 px cómodo con el pulgar. | |
| 5 | Pedido en curso | Vaso a la izquierda de los pasos; sube al cambiar de estado. | |
| 6 | Tema claro y oscuro | Cambiá el tema del iPhone: fondo y vaso coherentes en ambos. | |
| 7 | Rotar a horizontal | Nada se corta; la barra en tres columnas si hay ancho. | |
| 8 | VoiceOver sobre un vaso | Lee algo como «Lleva 7 de 10 minutos» (no un número suelto). | |
| 9 | Movimiento reducido (Ajustes ▸ Accesibilidad) | El vaso cambia de nivel sin animación. | |

Lo que usa la piel y exige iOS reciente: *container queries* (16+), `color-mix()` (16.2+), `:has()` (15.4+), `clip-path`. Anotá la versión de iOS y el modelo.

## Cómo reportar

Agregá una entrada en `DIARIO.md` con modelo, versión de iOS y la tabla completa, y adjuntá capturas de pantalla (sin datos personales). Si algo falla, anotá el número de fila y la captura: con eso se corrige antes de la fase 6.
