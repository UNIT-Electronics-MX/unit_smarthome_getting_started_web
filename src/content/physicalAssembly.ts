export type StructureSelection = { path: string; instance?: string };

/** Piezas del modelo correspondientes a MDF, acrílico y soportes impresos. */
export const STRUCTURE_PARTS = [
  { path: "MDF/MDF- A - Base", label: "A · Base" },
  { path: "MDF/MDF- B - Atras", label: "B · Panel trasero" },
  { path: "MDF/MDF- C - Frente", label: "C · Frente" },
  { path: "MDF/MDF- D - Lateral-Der", label: "D · Lateral derecho" },
  { path: "MDF/MDF- E - Lateral-Izq", label: "E · Lateral izquierdo" },
  { path: "MDF/MDF - F - Techo", label: "F · Techo de la planta baja" },
  { path: "MDF/MDF - G - Balcon-Base", label: "G · Base del balcón" },
  { path: "MDF/MDF - H - Balcon-Lateral", label: "H · Laterales del balcón" },
  { path: "MDF/MDF - I - Balcon-Frente", label: "I · Frente del balcón" },
  { path: "MDF/MDF - J - TechoEntrada", label: "J · Techo de entrada" },
  { path: "MDF/MDF - L - CS-Izq", label: "L · Lateral izquierdo del piso superior" },
  { path: "MDF/MDF - M - CS-Der", label: "M · Lateral derecho del piso superior" },
  { path: "MDF/MDF - N - CS-Techo", label: "N · Techo del piso superior" },
  { path: "MDF/MDF - O - CS-Frente", label: "O · Frente del piso superior" },
  { path: "MDF/MDF - P - CS-Atras", label: "P · Panel trasero del piso superior" },
  { path: "MDF/MDF - Q - ParedIntermedia", label: "Q · Pared intermedia" },
  { path: "MDF/Llaves", label: "Llaves de MDF" },
  { path: "Acrilico/AcVentanaInferior", label: "Acrílico de la ventana inferior" },
  { path: "Acrilico/AcVentanaSuperior", label: "Acrílico de la ventana superior" },
  { path: "Impresion3D/BaseSG90", label: "Base del servomotor" },
  { path: "Impresion3D/PuertaV2", label: "Puerta" },
  { path: "Impresion3D/Regaton", label: "Regatones" },
  { path: "Impresion3D/MontajeTechitoV2", label: "Anclaje del techo J" },
  { path: "Impresion3D/MontajePIR", label: "Soporte del PIR" },
  { path: "Impresion3D/MontajeMotorDC", label: "Soporte del motor DC" },
] as const;

export const STRUCTURE_PATHS = STRUCTURE_PARTS.map(({ path }) => path);
