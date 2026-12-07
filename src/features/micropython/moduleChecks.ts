import type { ModuleId } from "@/content/kit";

/** Guía en lenguaje simple para la prueba USB de cada módulo. */
export interface ModuleCheck {
  /** Qué hace la persona mientras corre la prueba. */
  action: string;
  /** Qué debe ver u oír si todo está bien. */
  expected: string;
  /** Qué revisar si no funciona, del motivo más común al menos común. */
  fixes: string[];
  /** Condición que la persona debe confirmar antes de iniciar la prueba. */
  requires?: string;
}

/** Módulos que se prueban al final, con la casa armada y alimentada. */
export const TEST_AT_END: readonly ModuleId[] = ["motor"];

export const MODULE_CHECKS: Record<ModuleId, ModuleCheck> = {
  ldr: {
    action: "Tapa el fotoresistor con la mano y luego destápalo.",
    expected: "En los mensajes, el número que sigue a «luz» cambia cuando lo tapas y lo destapas.",
    fixes: ["Revisa que el cable S llegue a la fila A0 del Shield.", "Revisa que + vaya a V y − vaya a G, no al revés."],
  },
  enc: {
    action: "Gira la perilla hacia un lado, luego hacia el otro y después presiónala.",
    expected: "Cada vez que la mueves o la presionas aparece una línea nueva con «CLK» y «DT».",
    fixes: ["Revisa que los tres cables de señal estén en A1, A2 y A3, en el orden del cableado.", "Revisa que + vaya a V y GND a G."],
  },
  neo: {
    action: "No toques nada: solo mira los tres LED.",
    expected: "Cada LED se enciende en rojo, verde y azul, uno tras otro. En los mensajes aparece el nombre de cada foco.",
    fixes: ["Si ninguno enciende, revisa que la señal DIN del primer LED llegue a A4.", "Si solo encienden algunos, revisa el cable entre LED: el DOUT de uno va al DIN del siguiente."],
  },
  touch: {
    action: "Toca la superficie del botón táctil y luego suelta.",
    expected: "Aparece «Tocado» cuando lo tocas y «Suelto» cuando quitas el dedo.",
    fixes: ["Revisa que la señal llegue a la fila A5 del Shield.", "No lo toques al iniciar la prueba: el sensor se calibra al encender."],
  },
  buzzer: {
    action: "No toques nada: solo escucha.",
    expected: "Suenan dos tonos cortos y aparece «Debiste oír dos tonos».",
    fixes: ["Revisa que la señal llegue a la fila D4 del Shield.", "Revisa que el pin − vaya a G."],
  },
  rfid: {
    action: "Acerca la tarjeta blanca o el llavero al lector, casi tocándolo.",
    expected: "Aparece «UID» seguido de una serie de números. Cada tarjeta tiene números distintos.",
    fixes: ["El lector va al pin 3V3 de la DualMCU ONE, nunca a 5 V.", "Revisa uno por uno los cables de D10 a D13 y D5: es el módulo con más cables."],
  },
  flame: {
    action: "Con un adulto presente, acerca un encendedor a unos 30 cm del sensor solo por un instante.",
    expected: "El valor que sigue a «flama» cambia a True mientras hay flama y vuelve a False al quitarla.",
    fixes: ["Revisa que la señal digital (DO) llegue a la fila D7 del Shield.", "Gira poco a poco el tornillo del potenciómetro azul para ajustar la sensibilidad."],
  },
  rain: {
    action: "Pon una gota de agua sobre la placa de pistas (no sobre el módulo de control).",
    expected: "El valor que sigue a «lluvia» cambia cuando la placa se moja. Sécala al terminar.",
    fixes: ["Revisa que la salida DO del módulo de control llegue a la fila D8.", "Revisa el cable de dos hilos entre la placa de pistas y el módulo de control."],
  },
  oled: {
    action: "No toques nada: solo mira la pantalla.",
    expected: "La pantalla muestra «UNIT Smart Home» y «Prueba OLED».",
    fixes: ["Si los mensajes muestran un error, revisa que SDA y SCL no estén cruzados.", "Revisa que VCC vaya a 3V3 y GND a GND en el Hub I2C."],
  },
  aht: {
    action: "Espera unos segundos. Luego acerca la mano al sensor, sin tocarlo.",
    expected: "Cada dos segundos aparece «Temperatura … | Humedad …». Con tu mano cerca, los valores suben un poco.",
    fixes: ["Revisa que el cable Qwiic esté bien metido en el sensor y en el Hub I2C.", "Si usas cable Qwiic a Dupont, revisa que SDA y SCL no estén cruzados."],
  },
  pca: {
    action: "No toques nada: la prueba busca los módulos conectados al Hub I2C.",
    expected: "En la lista aparece «0x40 PCA9685». Si también salen 0x38 o 0x3C, son otros módulos y está bien.",
    fixes: ["Si sale «Sin respuesta», revisa el cable Qwiic entre la DualMCU ONE y el Hub I2C.", "Si salen otros módulos pero no 0x40, revisa VCC, GND, SDA y SCL del PCA9685."],
  },
  servo: {
    action: "Mira el eje del servo. Hazlo sin la puerta montada.",
    expected: "El servo gira y aparecen «Abriendo» y después «Cerrando».",
    fixes: ["Revisa que el conector esté en el canal 0 del PCA9685, con el cable café hacia GND.", "Si tiembla o no se mueve, revisa que la bornera V+ reciba 3.3 V del Shield."],
  },
  motor: {
    action: "Mantén la hélice despejada y las manos lejos mientras gira.",
    expected: "El ventilador acelera poco a poco y los mensajes muestran el porcentaje subiendo.",
    requires: "El eliminador de 12 V está conectado al jack de la DualMCU ONE y el cable USB también sigue conectado. Sin el eliminador, el motor consume demasiado y la placa se reinicia.",
    fixes: [
      "Si la placa se desconecta o se reinicia al arrancar el motor, falta el eliminador de 12 V: conéctalo y vuelve a conectar el USB.",
      "Revisa CH1 y CH2 del PCA9685 hacia IN1 e IN2 del puente H, y los cables del motor en MOTOR A.",
    ],
  },
};
