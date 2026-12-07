# Limpieza de ramas remotas (pendiente de una persona)

Quedan dos ramas permanentes: `main` (demo publicada) y `dev` (desarrollo local y lo social). Todo lo demás está fusionado o se archiva con una etiqueta antes de borrarlo.

Las sesiones de Claude Code no pueden hacerlo: el proxy solo deja empujar la rama de la sesión. Probado el 7 dic 2026: `git push` de etiquetas, la API `git/refs` y `git push --delete` respondieron 403. Lo corre alguien con permiso de escritura, desde un clon al día.

Inventario del 7 dic 2026 (`git merge-base --is-ancestor` contra `origin/dev` y `origin/main`). La única PR abierta era la #29, ya fusionada.

## 1. Archivar las 12 ramas sin fusionar

Ninguna tiene una PR abierta. Las etiquetas guardan el trabajo único de los dos fundadores. Lo único que no está en `main` ni en `dev` es `feat/mapa-interactivo`, superado por `delivery_map`, y las dos líneas de `claude/dazzling-ramanujan-xrjnpy`. Las otras diez son squash ya aplicados o trabajo reemplazado.

```sh
git fetch origin --prune
for b in claude/affectionate-fermat-s2u74m claude/cool-hawking-4i6xag claude/dazzling-ramanujan-xrjnpy \
  claude/determined-edison-qkcp2e claude/determined-edison-qkcp2e-cierre claude/eager-hamilton-nj0lut \
  claude/fervent-dijkstra-kp6nod claude/keen-ptolemy-mvwr23 claude/kind-cannon-4gv720 \
  claude/social-funcional feat/mapa-interactivo fix/demo-local; do
  git tag "archive/${b//\//-}" "origin/$b"
done
git push origin --tags
```

## 2. Borrar las ramas remotas

Son las 12 recién archivadas, más las 25 que ya están dentro de `dev` o `main`. `claude/eloquent-hamilton-rw4w0y` además tiene en su DIARIO la contraseña demo filtrada (PEN-025): borrarla la saca del listado de ramas, pero sigue en el historial y la rotación sigue pendiente.

```sh
git push origin --delete \
  claude/affectionate-fermat-s2u74m claude/cool-hawking-4i6xag claude/dazzling-ramanujan-xrjnpy \
  claude/determined-edison-qkcp2e claude/determined-edison-qkcp2e-cierre claude/eager-hamilton-nj0lut \
  claude/fervent-dijkstra-kp6nod claude/keen-ptolemy-mvwr23 claude/kind-cannon-4gv720 \
  claude/social-funcional feat/mapa-interactivo fix/demo-local \
  claude/brave-clarke-rqrbip claude/eloquent-hamilton-rw4w0y claude/peaceful-allen-onhf61 \
  claude/serene-bohr-guegup claude/social-a-main docs/cierre-2026-12-03 docs/publicacion-main \
  feat/bar-night-tools feat/mega-admin feat/portales feat/social-flag feat/social-map feat/social-real \
  feat/unificado feat/workers fix/barra-atraso-en-pestana fix/cabecera-tablet-cuenta fix/demo-barra-local \
  fix/demo-puertos-windows fix/deploy-config-guard fix/foco-al-cerrar-hoja fix/motivo-de-rechazo \
  fix/nombre-mapa fix/realtime-listo test/latencia-barra
```

La rama de la sesión (`claude/stoic-carson-tlm3bc`) se borra cuando su última PR esté fusionada.

## 3. Comprobar

```sh
git ls-remote --heads origin          # main, dev y ramas con PR abierta
git ls-remote --tags origin 'archive/*'   # 12 etiquetas
```

Para recuperar una rama archivada: `git switch -c <rama> archive/<rama-con-guiones>`.
