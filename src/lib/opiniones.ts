// =============================================================
// Opiniones de clientes: lógica de servidor.
//
// Solo opina quien compró: el enlace lleva la clave (reviewToken) que se
// guarda en el pedido al marcarlo como entregado, y vale para una opinión.
//
// La opinión se guarda como BORRADOR de Sanity: nadie sin acceso puede leerla
// hasta que Jose la publica. Una vez publicada, todo el documento es público,
// así que aquí no se copia ningún dato privado del pedido.
// =============================================================

import { createHash } from 'node:crypto';
import { escritor, type Idioma } from './pedidos';

export const MAX_TEXTO = 600;
export const MAX_NOMBRE = 40;
const MIN_TEXTO = 5;
// Las coberturas acompañan a otro postre: no se opina sobre ellas.
const CATEGORIA_COBERTURAS = 'cobertura';

export type CodigoError = 'ENLACE' | 'USADA' | 'NOTA' | 'TEXTO' | 'NOMBRE' | 'INVALIDO';
export class ErrorOpinion extends Error {
  constructor(public codigo: CodigoError) {
    super(codigo);
  }
}

export interface CategoriaOpinion { _id: string; nameEs: string; nameEn: string }

export type Invitacion =
  | { estado: 'valida'; pedidoId: string; nombre: string; categorias: CategoriaOpinion[] }
  | { estado: 'usada' }
  | { estado: 'invalida' };

const esClave = (t: unknown): t is string => typeof t === 'string' && /^[a-f0-9]{32}$/.test(t);

/** "María González Pérez" -> "María G." */
function nombreCorto(completo?: string): string {
  const [nombre = '', apellido] = (completo ?? '').trim().split(/\s+/);
  return (apellido ? `${nombre} ${[...apellido][0].toUpperCase()}.` : nombre).slice(0, MAX_NOMBRE);
}

/** Comprueba la clave del enlace y dice sobre qué puede opinar el cliente. */
export async function leerInvitacion(clave: unknown): Promise<Invitacion> {
  if (!esClave(clave)) return { estado: 'invalida' };
  const w = escritor();
  const pedido = await w.fetch<{
    _id: string;
    customerName?: string;
    reviewedAt?: string;
    postres: (string | null)[] | null;
  } | null>(
    `*[_type == "order" && reviewToken == $clave && status == "delivered" && !(_id in path("drafts.**"))][0]{
      _id, customerName, reviewedAt, "postres": items[].dessertId
    }`,
    { clave }
  );
  if (!pedido) return { estado: 'invalida' };
  if (pedido.reviewedAt) return { estado: 'usada' };

  const todas = await w.fetch<(CategoriaOpinion & { slug?: string; pedida: boolean })[]>(
    `*[_type == "category" && !(_id in path("drafts.**"))] | order(sortOrder asc) {
      _id, nameEs, nameEn, "slug": slug.current,
      "pedida": count(*[_type == "dessert" && _id in $ids && category._ref == ^._id]) > 0
    }`,
    { ids: (pedido.postres ?? []).filter(Boolean) }
  );
  const postres = todas.filter((c) => c.slug !== CATEGORIA_COBERTURAS);
  const pedidas = postres.filter((c) => c.pedida);
  // Si el postre ya no existe en Sanity, que el cliente elija entre todos.
  const categorias = (pedidas.length ? pedidas : postres).map((c) => ({
    _id: c._id,
    nameEs: c.nameEs.trim(),
    nameEn: (c.nameEn ?? c.nameEs).trim(),
  }));
  return { estado: 'valida', pedidoId: pedido._id, nombre: nombreCorto(pedido.customerName), categorias };
}

/** Quita caracteres de control (menos el salto de línea) y espacios de los extremos. */
const limpiar = (v: unknown) =>
  typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n]/gu, ' ').trim() : '';

/** Valida y guarda la opinión como borrador pendiente. Lanza ErrorOpinion. */
export async function guardarOpinion(cuerpo: any): Promise<void> {
  if (!cuerpo || typeof cuerpo !== 'object' || cuerpo.botField) throw new ErrorOpinion('INVALIDO');

  const nota = Number(cuerpo.rating);
  if (!Number.isInteger(nota) || nota < 1 || nota > 5) throw new ErrorOpinion('NOTA');
  const texto = limpiar(cuerpo.text).replace(/\n{3,}/g, '\n\n');
  if (texto.length < MIN_TEXTO || texto.length > MAX_TEXTO) throw new ErrorOpinion('TEXTO');
  const nombre = limpiar(cuerpo.name).replace(/\s+/g, ' ');
  if (!nombre || nombre.length > MAX_NOMBRE) throw new ErrorOpinion('NOMBRE');
  const idioma: Idioma = cuerpo.lang === 'en' ? 'en' : 'es';

  const inv = await leerInvitacion(cuerpo.token);
  if (inv.estado === 'invalida') throw new ErrorOpinion('ENLACE');
  if (inv.estado === 'usada') throw new ErrorOpinion('USADA');
  const categoria = inv.categorias.find((c) => c._id === cuerpo.category);
  if (!categoria) throw new ErrorOpinion('INVALIDO');

  // El _id sale de la clave: si el cliente envía dos veces a la vez, la segunda
  // choca con la primera y no se duplica. No permite deducir la clave.
  const id = createHash('sha256').update(cuerpo.token).digest('hex').slice(0, 24);
  const ahora = new Date().toISOString();
  try {
    await escritor()
      .transaction()
      .create({
        _id: `drafts.resena-${id}`,
        _type: 'review',
        status: 'pending',
        rating: nota,
        text: texto,
        customerName: nombre,
        category: { _type: 'reference', _ref: categoria._id },
        featured: false,
        lang: idioma,
        createdAt: ahora,
      })
      .patch(inv.pedidoId, (p) => p.set({ reviewedAt: ahora }))
      .commit();
  } catch (e) {
    if ((e as { statusCode?: number }).statusCode === 409) throw new ErrorOpinion('USADA');
    throw e;
  }
}
