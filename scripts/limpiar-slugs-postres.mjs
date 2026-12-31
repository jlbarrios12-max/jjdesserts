// Limpia los slugs inválidos de los postres en Sanity (31/12/2026) y guarda los
// viejos en slugsAnteriores, para que los enlaces antiguos sigan llevando al
// mismo postre. Ver odd/tasks/2026-12-31-slugs-postres.md.
//
// Uso (desde la raíz del repo):
//   node scripts/limpiar-slugs-postres.mjs            → simulación, no cambia nada
//   node scripts/limpiar-slugs-postres.mjs --aplicar  → una sola transacción
//
// Seguro de repetir: si ya está aplicado, sale "0 cambios". Si alguien edita un
// postre mientras corre, la transacción falla entera (ifRevisionID) sin dejar
// nada a medias: basta con volver a ejecutarlo.
import fs from 'node:fs';
import { resolverSlug, esSlugValido } from '../src/lib/slugs.ts';

const aplicar = process.argv.includes('--aplicar');
const env = Object.fromEntries(
  fs.readFileSync('.env', 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')])
);
const dataset = env.PUBLIC_SANITY_DATASET || 'production';
const API = `https://${env.PUBLIC_SANITY_PROJECT_ID}.api.sanity.io/v2024-10-01/data`;
const H = { Authorization: `Bearer ${env.SANITY_API_TOKEN}`, 'Content-Type': 'application/json' };

// _id del postre publicado → slug nuevo.
const NUEVOS = {
  'a07cfe60-58d7-4b56-b5a2-bd12720c198b': 'cheesecake-basque-4',      // Basque Cheesecake 4"
  '7fd889b0-a458-4661-8569-6b3a41b387f7': 'cheesecake-basque-5',      // Basque Cheesecake 5"
  'c12fcbd1-87c4-4a9f-846f-3cc6b1ad7d0b': 'flan-clasico-4',           // Clásico 4"
  'e377d2a4-85ac-434e-850a-3b3367a4466a': 'flan-10',                  // Flan 10"
  '9ea7ee6f-f7aa-4471-8028-0cc3c5106ae2': 'pastel-de-galleta-5',      // Pastel de galleta 5"
  '01426f76-643b-42e4-9cbe-65cdbaffbbef': 'cobertura-mango',
  '0311e2c8-1cfa-4e0a-b4b7-c6014e248a99': 'cobertura-coco-rallado',
  '4af4e0d4-c455-4410-a9e5-b90fa71c2a52': 'cobertura-oreo',
  '7ab7345e-56b1-4c53-ba8f-6ecdb0ccec01': 'cobertura-dulce-de-leche',
  'a28eb74a-fedb-4b08-a7de-6f06a8d3f42c': 'cobertura-queso-manchego',
  'fece9d60-4372-483d-ae5b-6b489110254f': 'cobertura-fresa',
};

const q = encodeURIComponent('*[_type=="dessert"]{_id,_rev,nameEs,"slug":slug.current,slugsAnteriores,"sabores":sizes[].labelEs}');
const resp = await fetch(`${API}/query/${dataset}?perspective=raw&query=${q}`, { headers: H });
if (!resp.ok) { console.error('ABORTADO: Sanity respondió', resp.status, await resp.text()); process.exit(1); }
const docs = (await resp.json()).result;
const idPublicado = (id) => id.replace(/^drafts\./, '');
const publicados = docs.filter((d) => !d._id.startsWith('drafts.'));

// Alias finales por postre: los que ya tuviera (publicado y borrador) + el slug
// viejo de ambos (tal cual y sin espacios), menos el slug nuevo.
const aliasFinales = new Map();
for (const d of docs) {
  const id = idPublicado(d._id);
  const nuevo = NUEVOS[id];
  if (!nuevo) continue;
  const prev = aliasFinales.get(id) ?? [];
  const mas = [...(d.slugsAnteriores ?? []), d.slug, d.slug?.trim()].filter((s) => typeof s === 'string' && s && s !== nuevo);
  aliasFinales.set(id, [...new Set([...prev, ...mas])]);
}

// --- Comprobaciones con la misma función que usa la web -----------------
const errores = [];
const final = publicados.map((d) => ({ id: d._id, slug: NUEVOS[d._id] ?? d.slug, aliases: NUEVOS[d._id] ? aliasFinales.get(d._id) : (d.slugsAnteriores ?? []) }));
for (const id of Object.keys(NUEVOS)) if (!publicados.some((d) => d._id === id)) errores.push(`no existe el postre ${id}`);
for (const p of final) {
  if (!esSlugValido(p.slug)) errores.push(`slug inválido sin plan: ${JSON.stringify(p.slug)}`);
  if (final.filter((o) => o.slug === p.slug).length > 1) errores.push(`slug repetido: ${p.slug}`);
  if (resolverSlug(p.slug, final) !== p.slug) errores.push(`el slug ${p.slug} no lleva a su postre`);
  for (const a of p.aliases ?? []) {
    const destino = resolverSlug(a, final);
    if (destino !== p.slug) errores.push(`la dirección vieja ${JSON.stringify(a)} llevaría a ${JSON.stringify(destino)} y no a ${p.slug}`);
  }
}
if (errores.length) { console.error('ABORTADO, no se cambió nada:\n  ' + [...new Set(errores)].join('\n  ')); process.exit(1); }

// --- Cambios -------------------------------------------------------------
const mutaciones = [];
for (const d of docs) {
  const id = idPublicado(d._id);
  const nuevo = NUEVOS[id];
  if (!nuevo) continue;
  const anteriores = aliasFinales.get(id);
  const igual = d.slug === nuevo && JSON.stringify(d.slugsAnteriores ?? []) === JSON.stringify(anteriores);
  if (igual) continue;
  console.log(`${d._id.startsWith('drafts.') ? '[borrador] ' : ''}${d.nameEs.trim()}${d.sabores?.length === 1 ? ' (' + d.sabores[0].trim() + ')' : ''}: ${JSON.stringify(d.slug)} → ${nuevo}   anteriores=${JSON.stringify(anteriores)}`);
  mutaciones.push({ patch: { id: d._id, ifRevisionID: d._rev, set: { slug: { _type: 'slug', current: nuevo }, slugsAnteriores: anteriores } } });
}
console.log(`\nComprobado: las ${final.reduce((n, p) => n + (p.aliases?.length ?? 0), 0)} direcciones viejas llevan cada una a su postre.`);
console.log(`${mutaciones.length} cambios. ${aplicar ? 'Aplicando…' : 'Simulación: no se cambió nada.'}`);
if (aplicar && mutaciones.length) {
  const r = await fetch(`${API}/mutate/${dataset}?returnIds=true`, { method: 'POST', headers: H, body: JSON.stringify({ mutations: mutaciones }) });
  const j = await r.json();
  if (!r.ok) { console.error('ERROR, no se cambió nada:', r.status, JSON.stringify(j)); process.exit(1); }
  console.log(`Aplicado. Transacción ${j.transactionId} (${j.results?.length} documentos). Para deshacer: historial de Sanity.`);
}
