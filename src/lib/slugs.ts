// Slugs de los postres (la parte final de /menu/<slug>).
//
// Sin dependencias de Astro ni de Sanity: lo usan las fichas, el esquema del
// Studio y las pruebas (tests/slugs.test.ts).

/** Convierte un texto en un slug limpio: minúsculas, sin tildes, con guiones. */
export function slugify(texto: string): string {
  return (texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // tildes
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96)
    .replace(/-+$/g, '');
}

/** Solo minúsculas, números y guiones simples entre palabras. */
export function esSlugValido(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug ?? '');
}

export interface PostreSlug {
  slug: string;
  /** Slugs que tuvo antes: las direcciones viejas siguen llevando al postre. */
  aliases?: string[] | null;
}

const unico = (slugs: string[]): string | null => {
  const distintos = [...new Set(slugs)];
  return distintos.length === 1 ? distintos[0] : null;
};

/**
 * Encuentra el postre al que se refiere una dirección que no coincide exactamente
 * con ningún slug (enlace viejo, espacio perdido al compartir, mayúsculas...).
 * Devuelve su slug actual, o null si no hay ninguno o si podría ser más de uno:
 * es mejor mandar al menú que a un postre equivocado.
 *
 *   1. Coincidencia exacta con un slug.
 *   2. Coincidencia exacta con un alias (tal cual, con sus espacios).
 *   3. Coincidencia exacta, sin espacios sobrantes, con un slug o un alias.
 *   4. Coincidencia tras normalizar (slugify) con un slug o un alias.
 */
export function resolverSlug(pedido: string, postres: PostreSlug[]): string | null {
  if (!pedido || !pedido.trim()) return null;
  if (postres.some((p) => p.slug === pedido)) return pedido;

  const porAlias = postres.filter((p) => (p.aliases ?? []).includes(pedido)).map((p) => p.slug);
  if (porAlias.length) return unico(porAlias);

  const recortado = pedido.trim();
  const porTexto = postres
    .filter((p) => p.slug?.trim() === recortado || (p.aliases ?? []).some((a) => a?.trim() === recortado))
    .map((p) => p.slug);
  if (porTexto.length) return unico(porTexto);

  const normal = slugify(pedido);
  if (!normal) return null;
  const porForma = postres
    .filter((p) => slugify(p.slug) === normal || (p.aliases ?? []).some((a) => slugify(a) === normal))
    .map((p) => p.slug);
  return unico(porForma);
}
