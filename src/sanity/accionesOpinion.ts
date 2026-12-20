// Botones de una opinión en el Studio: publicarla en la web o rechazarla.
import { useEffect, useState } from 'react';
import { useDocumentOperation, type DocumentActionComponent, type DocumentActionProps } from 'sanity';
import { MOTIVOS_RECHAZO } from './estadosOpinion';

type Opinion = { status?: string };
const opinionDe = (props: DocumentActionProps) => (props.draft ?? props.published) as Opinion | null;

const accionPublicar: DocumentActionComponent = (props) => {
  const { patch, publish } = useDocumentOperation(props.id, props.type);
  const [enCurso, setEnCurso] = useState(false);

  // Al publicar, el borrador desaparece: es la señal de que terminó.
  useEffect(() => {
    if (enCurso && !props.draft) {
      setEnCurso(false);
      props.onComplete();
    }
  }, [enCurso, props.draft]);

  const opinion = opinionDe(props);
  if (!opinion || opinion.status === 'published') return null;
  return {
    label: enCurso ? 'Publicando…' : 'Publicar en la web',
    tone: 'positive',
    disabled: enCurso,
    onHandle: () => {
      setEnCurso(true);
      patch.execute([{ set: { status: 'published' } }, { unset: ['rejectReason'] }]);
      publish.execute();
    },
  };
};
accionPublicar.displayName = 'Opinion_publicar';

// Rechazar la deja como borrador, que es privado. Si ya estaba publicada,
// además la retira de la web.
function accionRechazar(motivo: (typeof MOTIVOS_RECHAZO)[number]): DocumentActionComponent {
  const Accion: DocumentActionComponent = (props) => {
    const { patch, unpublish } = useDocumentOperation(props.id, props.type);
    const [confirmando, setConfirmando] = useState(false);
    const opinion = opinionDe(props);
    if (!opinion || opinion.status === 'rejected') return null;
    return {
      label: `Rechazar: ${motivo.title.toLowerCase()}`,
      tone: 'critical',
      onHandle: () => setConfirmando(true),
      dialog: confirmando && {
        type: 'confirm',
        tone: 'critical',
        message: `¿Rechazar esta opinión por "${motivo.title.toLowerCase()}"? No saldrá en la web. Una nota baja no es motivo: en ese caso, publícala y respóndele.`,
        onCancel: () => {
          setConfirmando(false);
          props.onComplete();
        },
        onConfirm: () => {
          setConfirmando(false);
          patch.execute([{ set: { status: 'rejected', rejectReason: motivo.value, featured: false } }]);
          if (props.published) unpublish.execute();
          props.onComplete();
        },
      },
    };
  };
  Accion.displayName = `Opinion_rechazar_${motivo.value}`;
  return Accion;
}

// El "Publish" de Sanity publicaría una opinión pendiente sin cambiar su
// estado, así que solo aparece en las ya publicadas (para guardar la respuesta
// o el destacado).
function soloSiPublicada(original: DocumentActionComponent): DocumentActionComponent {
  const Accion: DocumentActionComponent = (props) => {
    const descripcion = original(props);
    return opinionDe(props)?.status === 'published' ? descripcion : null;
  };
  Accion.action = original.action;
  Accion.displayName = 'Opinion_guardar';
  return Accion;
}

export const accionesDeOpinion = (anteriores: DocumentActionComponent[]): DocumentActionComponent[] => [
  accionPublicar,
  ...anteriores
    .filter((a) => !['duplicate', 'unpublish'].includes(a.action ?? ''))
    .map((a) => (a.action === 'publish' ? soloSiPublicada(a) : a)),
  ...MOTIVOS_RECHAZO.map(accionRechazar),
];
