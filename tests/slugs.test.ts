// Pruebas de src/lib/slugs.ts. Ejecutar: npm test (node --test, sin dependencias).
// Los datos imitan los slugs reales de Sanity a 31/12/2026.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slugify, esSlugValido, resolverSlug } from '../src/lib/slugs.ts';

test('slugify: minúsculas, sin tildes ni comillas, guiones', () => {
  assert.equal(slugify('Flan 10"'), 'flan-10');
  assert.equal(slugify('Clásico 4"'), 'clasico-4');
  assert.equal(slugify(' Cookie Cake '), 'cookie-cake');
  assert.equal(slugify("Basque Cheesecake 10''"), 'basque-cheesecake-10');
  assert.equal(slugify('Pastel de galleta 12"'), 'pastel-de-galleta-12');
  assert.equal(slugify('Crumos de Oreo & más'), 'crumos-de-oreo-mas');
  assert.equal(slugify('   '), '');
});

test('esSlugValido', () => {
  for (const ok of ['flan', 'flan-10', 'cheesecake-mediano-clasico', 'a1']) assert.ok(esSlugValido(ok), ok);
  for (const mal of ['Flan ', 'Flan', 'flan 10', 'flan--10', '-flan', 'flan-', 'Basque Cheesecake 4"', '', 'clásico'])
    assert.ok(!esSlugValido(mal), JSON.stringify(mal));
});

// Situación actual: slugs sucios, sin alias todavía.
const ahora = [
  { slug: 'flan' },             // Flan 18"
  { slug: 'Flan ' },            // Flan 10"
  { slug: 'Flan Original' },    // Clásico 4"
  { slug: 'Topping' },          // Cobertura dulce de leche
  { slug: 'topping ' },         // Cobertura fresa
  { slug: 'Cookie Cake ' },     // Pastel de galleta 5"
];

test('ahora: coincidencia exacta gana', () => {
  assert.equal(resolverSlug('flan', ahora), 'flan');
  assert.equal(resolverSlug('Flan ', ahora), 'Flan ');
  assert.equal(resolverSlug('Topping', ahora), 'Topping');
});

test('ahora: /menu/Flan (espacio perdido al compartir) lleva al Flan 10", no al 18"', () => {
  assert.equal(resolverSlug('Flan', ahora), 'Flan ');
  assert.equal(resolverSlug('Cookie Cake', ahora), 'Cookie Cake ');
  assert.equal(resolverSlug('topping', ahora), 'topping ');
});

test('ahora: lo ambiguo no se adivina', () => {
  assert.equal(resolverSlug('FLAN', ahora), null); // podría ser el 18" o el 10"
  assert.equal(resolverSlug('TOPPING', ahora), null);
  assert.equal(resolverSlug('no-existe', ahora), null);
  assert.equal(resolverSlug('', ahora), null);
});

// Después de limpiar: slugs nuevos y los viejos guardados como alias.
const despues = [
  { slug: 'flan' },
  { slug: 'flan-10', aliases: ['Flan '] },
  { slug: 'flan-clasico-4', aliases: ['Flan Original'] },
  { slug: 'cobertura-dulce-de-leche', aliases: ['Topping'] },
  { slug: 'cobertura-fresa', aliases: ['topping '] },
  { slug: 'pastel-de-galleta-5', aliases: ['Cookie Cake '] },
];

test('después: las direcciones viejas llevan al mismo postre', () => {
  assert.equal(resolverSlug('Flan ', despues), 'flan-10');
  assert.equal(resolverSlug('Flan', despues), 'flan-10'); // el enlace compartido sin espacio
  assert.equal(resolverSlug('Flan Original', despues), 'flan-clasico-4');
  assert.equal(resolverSlug('Topping', despues), 'cobertura-dulce-de-leche');
  assert.equal(resolverSlug('topping', despues), 'cobertura-fresa');
  assert.equal(resolverSlug('Cookie Cake', despues), 'pastel-de-galleta-5');
});

test('después: los slugs nuevos y variaciones de mayúsculas', () => {
  assert.equal(resolverSlug('flan', despues), 'flan');
  assert.equal(resolverSlug('flan-10', despues), 'flan-10');
  assert.equal(resolverSlug('Flan-10', despues), 'flan-10');
  assert.equal(resolverSlug('PASTEL-DE-GALLETA-5', despues), 'pastel-de-galleta-5');
});

test('un alias exacto gana aunque otro solo difiera en espacios', () => {
  const postres = [
    { slug: 'cobertura-a', aliases: ['Topping'] },
    { slug: 'cobertura-b', aliases: ['Topping  '] },
  ];
  assert.equal(resolverSlug('Topping', postres), 'cobertura-a');
  assert.equal(resolverSlug('Topping  ', postres), 'cobertura-b');
  assert.equal(resolverSlug('Topping ', postres), null); // un solo espacio: no es ninguno de los dos
});

test('después: lo ambiguo sigue sin adivinarse', () => {
  assert.equal(resolverSlug('FLAN', despues), null); // "flan" (18") o el alias "Flan " (10")
});
