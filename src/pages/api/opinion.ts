// POST /api/opinion — guarda la opinión de un cliente, pendiente de revisar.
// Responde { ok: true } o { error: CODIGO }; el texto lo pone el formulario.
import type { APIRoute } from 'astro';
import { ErrorOpinion, guardarOpinion } from '../../lib/opiniones';

export const prerender = false;

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ request }) => {
  try {
    await guardarOpinion(await request.json().catch(() => null));
    return json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorOpinion) return json({ error: e.codigo }, e.codigo === 'USADA' ? 409 : 400);
    console.error('[opinion] error', e);
    return json({ error: 'INTERNO' }, 500);
  }
};
