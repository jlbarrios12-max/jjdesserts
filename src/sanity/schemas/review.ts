import { defineType, defineField } from 'sanity';
import { ESTADOS_OPINION, MOTIVOS_RECHAZO } from '../estadosOpinion';

// Las opiniones las escriben los clientes desde /opinion y llegan como
// borrador. Jose las publica o rechaza con los botones de
// src/sanity/accionesOpinion.ts; solo puede responder y destacar.
//
// Al publicarse, TODO lo que haya en este documento es legible por cualquiera:
// no añadir aquí correo, teléfono ni número de pedido. Que un pedido ya tiene
// opinión se anota en el pedido (reviewedAt), que es privado.
const RO = { readOnly: true } as const;

export const review = defineType({
  name: 'review',
  title: 'Opinión / Review',
  type: 'document',
  fields: [
    defineField({
      name: 'status',
      title: 'Estado',
      type: 'string',
      ...RO,
      options: { list: ESTADOS_OPINION.map((e) => ({ title: e.title, value: e.value })) },
    }),
    defineField({
      name: 'rejectReason',
      title: 'Motivo del rechazo',
      type: 'string',
      ...RO,
      hidden: ({ value }) => !value,
      options: { list: MOTIVOS_RECHAZO.map((m) => ({ title: m.title, value: m.value })) },
    }),
    defineField({ name: 'rating', title: 'Estrellas (de 1 a 5)', type: 'number', ...RO }),
    defineField({ name: 'text', title: 'Opinión del cliente', type: 'text', rows: 5, ...RO }),
    defineField({ name: 'customerName', title: 'Nombre que se muestra', type: 'string', ...RO }),
    defineField({ name: 'category', title: 'Sobre', type: 'reference', to: [{ type: 'category' }], ...RO }),
    defineField({
      name: 'reply',
      title: 'Tu respuesta (opcional)',
      description: 'Se muestra debajo de la opinión, firmada por JJ Desserts.',
      type: 'text',
      rows: 3,
      validation: (Rule) => Rule.max(600),
    }),
    defineField({
      name: 'featured',
      title: 'Destacar en la página de inicio',
      type: 'boolean',
      initialValue: false,
    }),
    defineField({
      name: 'lang',
      title: 'Idioma',
      type: 'string',
      ...RO,
      options: { list: [{ title: 'Español', value: 'es' }, { title: 'English', value: 'en' }] },
    }),
    defineField({ name: 'createdAt', title: 'Enviada el', type: 'datetime', ...RO }),
    // La pone n8n al avisar a Jose por correo: sirve para no avisar dos veces.
    defineField({ name: 'notifiedAt', title: 'Aviso enviado a Jose', type: 'datetime', hidden: true, ...RO }),
  ],
  preview: {
    select: { nombre: 'customerName', nota: 'rating', texto: 'text', destacada: 'featured' },
    prepare: ({ nombre, nota, texto, destacada }) => ({
      title: `${'★'.repeat(nota ?? 0)}${'☆'.repeat(5 - (nota ?? 0))} ${nombre ?? ''}${destacada ? ' · destacada' : ''}`,
      subtitle: texto,
    }),
  },
});
