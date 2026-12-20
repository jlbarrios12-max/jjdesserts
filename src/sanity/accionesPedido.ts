// Botones de cambio de estado en un pedido: cambian el Estado y publican
// en un solo clic, para que no se quede un cambio a medias por olvidar
// "Publish". Cada botón solo aparece cuando tiene sentido según el estado.
import { useEffect, useState } from 'react';
import { useDocumentOperation, type DocumentActionComponent, type DocumentActionProps } from 'sanity';
import type { Estado } from './estadosPedido';

type Pedido = { status?: string; paymentMethod?: string; lang?: string; reviewToken?: string; reviewedAt?: string };

// Clave del enlace para opinar: 32 caracteres al azar. Solo vive en el pedido,
// que es privado, y en el enlace que recibe el cliente.
const nuevaClave = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

// Al publicar, el borrador desaparece: es la señal de que terminó.
function usePublicarEstado(props: DocumentActionProps) {
  const { patch, publish } = useDocumentOperation(props.id, props.type);
  const [enCurso, setEnCurso] = useState(false);

  useEffect(() => {
    if (enCurso && !props.draft) {
      setEnCurso(false);
      props.onComplete();
    }
  }, [enCurso, props.draft]);

  const aplicar = (cambios: Record<string, unknown>) => {
    setEnCurso(true);
    patch.execute([{ set: cambios }]);
    publish.execute();
  };
  return { enCurso, aplicar };
}

const pedidoDe = (props: DocumentActionProps) => (props.draft ?? props.published) as Pedido | null;

function accionAvanzar(destino: Estado, desde: Estado[], etiqueta: string, campoFecha?: string): DocumentActionComponent {
  const Accion: DocumentActionComponent = (props) => {
    const { enCurso, aplicar } = usePublicarEstado(props);
    const pedido = pedidoDe(props);
    if (!pedido || !desde.includes(pedido.status as Estado)) return null;
    return {
      label: enCurso ? 'Guardando…' : etiqueta,
      tone: destino === 'delivered' ? 'positive' : 'primary',
      disabled: enCurso,
      onHandle: () =>
        aplicar({
          status: destino,
          ...(campoFecha ? { [campoFecha]: new Date().toISOString() } : {}),
          ...(destino === 'delivered' && !pedido.reviewToken ? { reviewToken: nuevaClave() } : {}),
        }),
    };
  };
  Accion.displayName = `Pedido_${destino}`;
  return Accion;
}

const accionCancelar: DocumentActionComponent = (props) => {
  const { enCurso, aplicar } = usePublicarEstado(props);
  const [confirmando, setConfirmando] = useState(false);
  const pedido = pedidoDe(props);
  if (!pedido || ['delivered', 'cancelled', 'refunded'].includes(pedido.status ?? '')) return null;

  const cobrado = pedido.status !== 'pending';
  return {
    label: enCurso ? 'Guardando…' : 'Cancelar pedido',
    tone: 'critical',
    disabled: enCurso,
    onHandle: () => setConfirmando(true),
    dialog: confirmando && {
      type: 'confirm',
      tone: 'critical',
      message: cobrado
        ? '¿Cancelar este pedido? OJO: cancelar aquí NO devuelve el dinero. Si el cliente pagó con tarjeta, haz el reembolso en el panel de Stripe: al hacerlo, este pedido pasará solo a "Reembolsado".'
        : '¿Cancelar este pedido pendiente de pago?',
      onCancel: () => {
        setConfirmando(false);
        props.onComplete();
      },
      onConfirm: () => {
        setConfirmando(false);
        aplicar({ status: 'cancelled', cancelledAt: new Date().toISOString() });
      },
    },
  };
};
accionCancelar.displayName = 'Pedido_cancelar';

// Copia el enlace con el que el cliente de este pedido deja su opinión, para
// mandárselo por WhatsApp o correo. Solo en pedidos entregados y sin opinión.
const accionEnlaceOpinion: DocumentActionComponent = (props) => {
  const { patch, publish } = useDocumentOperation(props.id, props.type);
  const [aviso, setAviso] = useState<string | null>(null);
  const pedido = pedidoDe(props);
  if (!pedido || pedido.status !== 'delivered' || (pedido.reviewedAt && !aviso)) return null;

  return {
    label: 'Copiar enlace de opinión',
    tone: 'primary',
    onHandle: async () => {
      const clave = pedido.reviewToken ?? nuevaClave();
      if (!pedido.reviewToken) {
        patch.execute([{ set: { reviewToken: clave } }]);
        publish.execute();
      }
      const enlace = `${window.location.origin}${pedido.lang === 'en' ? '/en' : ''}/opinion?t=${clave}`;
      const copiado = await navigator.clipboard.writeText(enlace).then(() => true, () => false);
      setAviso(`${copiado ? 'Enlace copiado. Pégalo' : 'Copia este enlace y pégalo'} en el WhatsApp del cliente: ${enlace}`);
    },
    dialog: aviso !== null && {
      type: 'dialog',
      header: 'Enlace para opinar',
      content: aviso,
      onClose: () => {
        setAviso(null);
        props.onComplete();
      },
    },
  };
};
accionEnlaceOpinion.displayName = 'Pedido_enlaceOpinion';

export const accionesPedido: DocumentActionComponent[] = [
  accionAvanzar('preparing', ['paid'], 'Empezar preparación'),
  accionAvanzar('ready', ['paid', 'preparing'], 'Marcar como listo', 'readyAt'),
  accionAvanzar('delivered', ['paid', 'preparing', 'ready'], 'Marcar como entregado', 'deliveredAt'),
  accionEnlaceOpinion,
  accionCancelar,
];

// Acciones de Sanity que no tienen sentido en un pedido: los pedidos no se
// duplican, ni se borran (se cancelan), ni se despublican.
export const ACCIONES_QUITADAS = ['duplicate', 'delete', 'unpublish'];
