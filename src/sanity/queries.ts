import { sanityClient } from './client';
import type { Dessert, Category, Review, ReviewSummary, SiteSettings } from './types';
import { resolverSlug, type PostreSlug } from '../lib/slugs';

export async function getAllDesserts(): Promise<Dessert[]> {
  if (!sanityClient) return [];
  return sanityClient.fetch(`
    *[_type == "dessert" && available == true] | order(category->sortOrder asc, sortOrder asc, nameEs asc) {
      _id, nameEs, nameEn, "slug": slug.current,
      descriptionEs, descriptionEn, price,
      sizes[]{ _key, labelEs, labelEn, price },
      allergens, mainImage, gallery, featured,
      "category": category->{nameEs, nameEn, "slug": slug.current, sortOrder}
    }
  `);
}

/** fresh: sin la caché (CDN) de Sanity, para un slug recién cambiado. */
export async function getDessertBySlug(slug: string, fresh = false): Promise<Dessert | null> {
  if (!sanityClient) return null;
  const cliente = fresh ? sanityClient.withConfig({ useCdn: false }) : sanityClient;
  return cliente.fetch(
    `*[_type == "dessert" && slug.current == $slug][0] {
      _id, nameEs, nameEn, "slug": slug.current,
      descriptionEs, descriptionEn, price,
      sizes[]{ _key, labelEs, labelEn, price },
      allergens, mainImage, gallery, available,
      "category": category->{nameEs, nameEn, "slug": slug.current}
    }`,
    { slug }
  );
}

/**
 * Slug actual del postre al que se refiere una dirección vieja o mal escrita
 * (ver resolverSlug en src/lib/slugs.ts), o null. Solo se llama cuando no hay
 * coincidencia exacta, así que no añade nada a una visita normal.
 */
export async function resolveDessertSlug(slug: string): Promise<string | null> {
  if (!sanityClient) return null;
  const postres = await sanityClient.fetch<PostreSlug[]>(
    `*[_type == "dessert"]{ "slug": slug.current, "aliases": slugsAnteriores }`
  );
  return resolverSlug(slug, postres.filter((p) => typeof p.slug === 'string'));
}

export async function getFeaturedDesserts(): Promise<Dessert[]> {
  if (!sanityClient) return [];
  return sanityClient.fetch(`
    *[_type == "dessert" && featured == true && available == true] | order(sortOrder asc) [0...6] {
      _id, nameEs, nameEn, "slug": slug.current, price,
      shortDescriptionEs, shortDescriptionEn,
      sizes[]{ _key, labelEs, labelEn, price },
      allergens, mainImage,
      "category": category->{nameEs, nameEn, "slug": slug.current}
    }
  `);
}

export async function getDessertsByCategorySlug(categorySlug: string): Promise<Dessert[]> {
  if (!sanityClient) return [];
  return sanityClient.fetch(
    `*[_type == "dessert" && available == true && category->slug.current == $categorySlug] | order(sortOrder asc, nameEs asc) {
      _id, nameEs, nameEn, "slug": slug.current,
      descriptionEs, descriptionEn, price,
      sizes[]{ _key, labelEs, labelEn, price },
      allergens, mainImage, gallery, featured,
      "category": category->{nameEs, nameEn, "slug": slug.current}
    }`,
    { categorySlug }
  );
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  if (!sanityClient) return null;
  return sanityClient.fetch(
    `*[_type == "category" && slug.current == $slug][0] {
      _id, nameEs, nameEn, "slug": slug.current
    }`,
    { slug }
  );
}

export async function getAllCategories(): Promise<Category[]> {
  if (!sanityClient) return [];
  return sanityClient.fetch(`
    *[_type == "category"] | order(sortOrder asc) {
      _id, nameEs, nameEn, "slug": slug.current
    }
  `);
}

/**
 * Opiniones publicadas, con su media. Las pendientes y rechazadas son
 * borradores de Sanity y este cliente, sin token, no puede leerlas.
 * Si Sanity falla devuelve cero opiniones: la pagina se muestra sin ellas.
 */
export async function getReviews(
  opts: { limit: number; categorySlug?: string; featuredFirst?: boolean }
): Promise<ReviewSummary> {
  const empty: ReviewSummary = { total: 0, average: 0, counts: {}, reviews: [] };
  if (!sanityClient) return empty;
  const filter = `_type == "review" && status == "published"${opts.categorySlug ? ' && category->slug.current == $categorySlug' : ''}`;
  const order = `${opts.featuredFirst ? 'select(featured == true => 1, 0) desc, ' : ''}createdAt desc`;
  try {
    const r = await sanityClient.fetch<{ ratings: number[]; reviews: Review[] }>(
      `{
        "ratings": *[${filter}].rating,
        "reviews": *[${filter}] | order(${order}) [0...${Math.floor(opts.limit)}] {
          _id, customerName, rating, text, lang, reply, createdAt,
          "category": category->{nameEs, nameEn, "slug": slug.current}
        }
      }`,
      opts.categorySlug ? { categorySlug: opts.categorySlug } : {}
    );
    const total = r.ratings.length;
    const counts: Record<number, number> = {};
    for (const n of r.ratings) counts[n] = (counts[n] ?? 0) + 1;
    return { total, average: total ? r.ratings.reduce((a, b) => a + b, 0) / total : 0, counts, reviews: r.reviews };
  } catch (e) {
    console.error('[opiniones] no se pudieron leer', e);
    return empty;
  }
}

export async function getSiteSettings(): Promise<SiteSettings | null> {
  if (!sanityClient) return null;
  return sanityClient.fetch(`
    *[_type == "siteSettings"][0] {
      heroVideo { asset->{url, mimeType} },
      heroPoster, heroTitleEs, heroTitleEn,
      heroSubtitleEs, heroSubtitleEn, heroCtaEs, heroCtaEn,
      announcementEs, announcementEn,
      contactEmail, contactPhone, instagramUrl, businessAddress, salesTaxRate
    }
  `);
}
