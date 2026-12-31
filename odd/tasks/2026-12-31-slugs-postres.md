# Slugs de postres: enlaces rotos como /menu/Flan

Tamaño: **mediana** (varios archivos, datos del cliente en producción).

## Problema
`https://jjdesserts.com/menu/Flan` manda al menú: ningún postre tiene ese slug exacto. El
Flan 10" tiene el slug `Flan ` (espacio al final) y al compartir el enlace el espacio se pierde.
11 de 16 postres tienen slugs escritos a mano con espacios, mayúsculas o comillas.

## Objetivo
1. Que un enlace viejo o mal escrito lleve al postre correcto en vez de al menú.
2. Slugs limpios (`minusculas-con-guiones`) en todos los postres.
3. Que no vuelva a pasar: el Studio genera slugs limpios y no deja publicar uno inválido.

## Criterios de aceptación
- `/menu/Flan` lleva al Flan 10" (no al Flan 18", que tiene el slug `flan`).
- Tras limpiar los slugs, cada dirección antigua redirige (301) a la nueva del mismo postre.
- Si una dirección es ambigua (podría ser dos postres), va al menú, nunca a un postre equivocado.
- Lo mismo en inglés (`/en/menu/...`).
- El Studio genera `flan-10` a partir de `Flan 10"` y rechaza slugs con espacios o mayúsculas.
- Pruebas de `src/lib/slugs.ts` en verde; `astro build` y `tsc` sin errores.

## Diseño
- `src/lib/slugs.ts` (puro, probado): `slugify`, `esSlugValido`, `resolverSlug`.
- Campo nuevo `slugsAnteriores` en el postre: las direcciones viejas siguen funcionando.
- Las fichas: si no hay coincidencia exacta, buscan por alias y luego por slug normalizado;
  solo redirigen si el resultado es único.
- Orden en producción: primero el código (funciona con los slugs actuales), después los datos.
  Al revés, las direcciones actuales se romperían hasta el despliegue.

## Riesgos
- Cambiar slugs rompe enlaces ya compartidos → se guardan como `slugsAnteriores`.
- Borrador sin publicar (Basque Cheesecake 4"): si solo se cambia el publicado, al publicar el
  borrador volvería el slug viejo → se cambia también el borrador, solo el slug.
- Carritos guardados en navegadores con el slug viejo → sus enlaces pasan por la búsqueda tolerante.
- Colisiones al normalizar (`Topping` / `topping `, `flan` / `Flan `) → ambiguas = menú.

## Revisión independiente (subagente) y cambios que provocó
- Redirecciones 301 → **302**: un 301 lo guarda el navegador y, con la caché de Sanity justo
  después de cambiar un slug, podía mandar para siempre una ficha válida al menú.
- Si la búsqueda tolerante devuelve el mismo slug pedido (caché atrasada), se vuelve a pedir el
  postre sin caché en vez de redirigir.
- `try/catch` en la búsqueda tolerante: si Sanity falla, al menú (antes: error 500).
- Paso nuevo "alias exacto" antes de comparar recortado (prueba añadida).
- Script en el repo (`scripts/limpiar-slugs-postres.mjs`): antes de escribir comprueba con
  `resolverSlug` que cada dirección vieja lleva a su postre; junta alias de borrador y publicado;
  valida la respuesta de Sanity; lee el dataset del `.env`.
- Descartado a propósito: excluir los postres no disponibles de la búsqueda. Sus alias evitan que
  un enlace viejo caiga en otro postre parecido.

## Resultado (31/12/2026, antes de publicar)
- `npm test`: 9/9. `tsc`: 0 errores. `astro build`: OK.
- En local, con los datos actuales: `/menu/Flan` → 302 → Flan 10"; `/menu/FLAN` y
  `/menu/no-existe` → menú; igual en inglés.
- Simulación del script: 12 cambios (11 postres + el borrador del Basque 4"); las 18 direcciones
  viejas llevan cada una a su postre.

## Riesgos que quedan
- Entre el despliegue y el script, el Studio marca error en los 11 slugs y no deja publicar esos
  postres: aplicar el script justo después del despliegue y pedir a Jose que no los toque.
- Cambiar un slug en el futuro desde el Studio no guarda alias automáticamente: el enlace viejo
  irá al menú (nunca a otro postre).
- Cada dirección inexistente hace una consulta más a la CDN de Sanity (lista de ~16 postres).

## Publicado (31/12/2026, con el sí de Raul)
- Código: commit b8d8681, desplegado en Netlify. `/menu/Flan` → Flan 10" ya antes del script.
- Script aplicado: transacción `Jv0d37taywKniKMwONGjVo`, 12 documentos. Repetirlo da 0 cambios.
- En vivo: los 16 enlaces del menú son slugs limpios; las direcciones viejas (con y sin espacios,
  `Flan`, `Flan Original`, `Cookie Cake`, `Topping`/`topping`, `Mango`, `Cobertura`,
  `cobertura 4 oz`, `Basque Cheesecake 4"`, y en inglés) llevan cada una a su postre; `FLAN` y
  direcciones inexistentes, al menú. La opinión de Laura sigue en las fichas de flan.
- Visto justo después: durante unos segundos tras el script, alguna dirección vieja pudo ir al
  menú por la caché de Sanity (el 302 no se queda guardado; al recargar funciona).
