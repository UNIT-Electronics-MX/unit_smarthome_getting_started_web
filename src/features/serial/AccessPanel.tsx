import { useState } from "react";
import { DeviceIcon } from "./DeviceIcon";
import s from "./SerialPanel.module.css";

export type Card = { uid: string; name: string; enabled: boolean };
export type AccessAttempt = { uid: string; name: string; granted: boolean; uptime_ms: number };
export type DoorMovement = { open: boolean; time: string };

type Props = {
  connected: boolean;
  cards: Card[] | undefined;
  attempts: AccessAttempt[] | undefined;
  door: boolean | undefined;
  movements: DoorMovement[];
  send: (payload: Record<string, unknown>) => Promise<void>;
};

export function AccessPanel({ connected, cards, attempts, door, movements, send }: Props) {
  const [editing, setEditing] = useState("");
  const [uid, setUid] = useState("");
  const [name, setName] = useState("");
  const normalizedUid = uid.replace(/[\s:-]/g, "").toUpperCase();
  const normalizedName = name.trim().toUpperCase();
  const valid = /^(?:[0-9A-F]{8}|[0-9A-F]{14}|[0-9A-F]{20})$/.test(normalizedUid)
    && /^[A-Z0-9 _-]{1,8}$/.test(normalizedName);

  return (
    <div className={s.grid}>
      <section className={s.card}>
        <div className={s.sectionHead}>
          <h2 className={s.deviceHeading}><DeviceIcon name="door" /> Puerta y accesos</h2>
          <span className={s.state}>{door === undefined ? "Estado pendiente" : door ? "Abierta" : "Cerrada"}</span>
        </div>
        <fieldset className={s.actions} disabled={!connected} aria-label="Control de la puerta">
          <button type="button" className={s.primary} onClick={() => void send({ cmd: "door.set", state: "open" })}>Abrir puerta</button>
          <button type="button" onClick={() => void send({ cmd: "door.set", state: "closed" })}>Cerrar puerta</button>
          <button type="button" onClick={() => void send({ cmd: "access.log" })}>Actualizar accesos</button>
        </fieldset>
        <p className={s.note}>El lector RFID registra intentos de acceso. Para confirmar entradas y salidas de personas hace falta detección de dirección.</p>
        <h3>Intentos RFID desde el arranque</h3>
        <div className={s.tableScroll}>
          {attempts?.length ? <table className={s.table}>
            <thead><tr><th scope="col">Usuario / UID</th><th scope="col">Resultado</th><th scope="col">Desde arranque</th></tr></thead>
            <tbody>{attempts.map((attempt, index) => (
              <tr key={`${attempt.uptime_ms}-${attempt.uid}-${index}`}>
                <td><strong>{attempt.name === "--" ? "Sin registrar" : attempt.name}</strong><br /><code>{attempt.uid}</code></td>
                <td>{attempt.granted ? "Permitido" : "Denegado"}</td>
                <td>{Math.floor(attempt.uptime_ms / 1000)} s</td>
              </tr>
            ))}</tbody>
          </table> : <p>{attempts ? "Sin intentos registrados." : "Conecta la placa y consulta los accesos."}</p>}
        </div>
        <h3>Aperturas y cierres de esta sesión</h3>
        {movements.length ? <ul className={s.movements}>{movements.map((movement, index) => (
          <li key={`${movement.time}-${index}`}><span>{movement.open ? "Apertura" : "Cierre"}</span><span>{movement.time}</span></li>
        ))}</ul> : <p>Sin movimientos recibidos.</p>}
      </section>

      <section className={s.card}>
        <div className={s.sectionHead}>
          <h2 className={s.deviceHeading}><DeviceIcon name="users" /> Usuarios RFID</h2>
          <button type="button" disabled={!connected} onClick={() => void send({ cmd: "cards.list" })}>Actualizar usuarios</button>
        </div>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (!connected || !valid) return;
          void send(editing
            ? { cmd: "cards.update", uid: editing, new_uid: normalizedUid, name: normalizedName }
            : { cmd: "cards.add", uid: normalizedUid, name: normalizedName });
        }}>
          <fieldset disabled={!connected} aria-label={editing ? "Editar usuario RFID" : "Registrar usuario RFID"}>
            <div className={s.accessFields}>
              <label>Nombre <input value={name} maxLength={8} placeholder="ANA" onChange={(event) => setName(event.target.value)} /></label>
              <label>UID de la tarjeta <input value={uid} maxLength={29} spellCheck={false} placeholder="A1B2C3D4" onChange={(event) => setUid(event.target.value)} /></label>
            </div>
            <p className={s.note}>Nombre de hasta 8 caracteres. UID hexadecimal de 8, 14 o 20 caracteres.</p>
            <div className={s.actions}>
              <button className={s.primary} disabled={!valid}>{editing ? "Guardar cambios" : "Registrar usuario"}</button>
              {editing && <button type="button" onClick={() => { setEditing(""); setName(""); setUid(""); }}>Terminar edición</button>}
            </div>
          </fieldset>
        </form>
        {cards?.length ? <ul className={s.userList}>{cards.map((card) => (
          <li key={card.uid}>
            <div><strong>{card.name}</strong><br /><code>{card.uid}</code></div>
            <span className={s.state}>{card.enabled ? "Activa" : "Desactivada"}</span>
            <div className={s.actions}>
              <button type="button" disabled={!connected} onClick={() => {
                setEditing(card.uid);
                setUid(card.uid);
                setName(card.name);
              }}>Editar</button>
              <button type="button" disabled={!connected} onClick={() => void send({ cmd: "cards.update", uid: card.uid, enabled: !card.enabled })}>
                {card.enabled ? "Desactivar" : "Activar"}
              </button>
              <button type="button" disabled={!connected} onClick={() => {
                if (window.confirm(`¿Eliminar la tarjeta de ${card.name} (${card.uid})?`)) {
                  void send({ cmd: "cards.delete", uid: card.uid });
                }
              }}>Eliminar</button>
            </div>
          </li>
        ))}</ul> : <p>{cards ? "Aún no hay usuarios registrados." : "Conecta la placa y consulta los usuarios."}</p>}
      </section>
    </div>
  );
}
