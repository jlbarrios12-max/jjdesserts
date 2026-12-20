// Estados de una opinión. Las pendientes y las rechazadas son BORRADORES de
// Sanity (nadie sin acceso puede leerlas); publicar la opinión la hace pública.
export const ESTADOS_OPINION = [
  { value: 'pending', title: 'Por revisar' },
  { value: 'published', title: 'Publicada' },
  { value: 'rejected', title: 'Rechazada' },
] as const;

// Una nota baja NO es motivo para rechazar: se publica y, si hace falta, se responde.
export const MOTIVOS_RECHAZO = [
  { value: 'spam', title: 'Spam o publicidad' },
  { value: 'insultos', title: 'Insultos' },
  { value: 'datos', title: 'Datos personales' },
] as const;
