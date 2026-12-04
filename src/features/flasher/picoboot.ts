const BOOTSEL = { vendorId: 0x2e8a, productId: 0x0003 };
const FLASH_START = 0x10000000;
const FLASH_SIZE = 2 * 1024 * 1024; // Raspberry Pi Pico (RPI_PICO)
const SECTOR_SIZE = 4096;
const PAGE_SIZE = 256;
const UF2_BLOCK_SIZE = 512;

interface UsbEndpoint {
  endpointNumber: number;
  direction: "in" | "out";
  type: string;
}

interface UsbDevice {
  configuration: { interfaces: {
    interfaceNumber: number;
    alternate: { interfaceClass: number; endpoints: UsbEndpoint[] };
  }[] } | null;
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(value: number): Promise<void>;
  claimInterface(value: number): Promise<void>;
  controlTransferOut(setup: {
    requestType: "vendor"; recipient: "interface"; request: number; value: number; index: number;
  }): Promise<{ status: string }>;
  transferOut(endpoint: number, data: Uint8Array<ArrayBuffer>): Promise<{ status: string; bytesWritten: number }>;
  transferIn(endpoint: number, length: number): Promise<{ status: string; data?: DataView }>;
}

export function getWebUsb() {
  return (navigator as Navigator & {
    usb?: { requestDevice(options: { filters: (typeof BOOTSEL)[] }): Promise<UsbDevice> };
  }).usb;
}

export function selectRp2040(usb: NonNullable<ReturnType<typeof getWebUsb>>) {
  return usb.requestDevice({ filters: [BOOTSEL] });
}

/** Reconstruct the contiguous flash image used by the site's RPI_PICO firmware. */
export function parseRp2040Uf2(buffer: ArrayBuffer) {
  const blocks = buffer.byteLength / UF2_BLOCK_SIZE;
  if (!Number.isInteger(blocks) || blocks === 0 || blocks * PAGE_SIZE > FLASH_SIZE) {
    throw new Error("El tamaño del archivo UF2 es inválido.");
  }

  const image = new Uint8Array(blocks * PAGE_SIZE);
  const addresses = new Set<number>();
  const blockNumbers = new Set<number>();
  const view = new DataView(buffer);
  for (let offset = 0; offset < buffer.byteLength; offset += UF2_BLOCK_SIZE) {
    const word = (field: number) => view.getUint32(offset + field, true);
    const address = word(12) - FLASH_START;
    const blockNumber = word(20);
    if (
      word(0) !== 0x0a324655 || word(4) !== 0x9e5d5157 || word(508) !== 0x0ab16f30 ||
      word(8) !== 0x2000 || word(28) !== 0xe48bff56 || word(16) !== PAGE_SIZE ||
      address < 0 || address % PAGE_SIZE !== 0 || address >= image.length || addresses.has(address) ||
      word(24) !== blocks || blockNumber >= blocks || blockNumbers.has(blockNumber)
    ) {
      throw new Error("El UF2 no contiene una imagen válida de MicroPython para RPI_PICO.");
    }
    addresses.add(address);
    blockNumbers.add(blockNumber);
    image.set(new Uint8Array(buffer, offset + 32, PAGE_SIZE), address);
  }
  return image;
}

/** PICOBOOT commands and acknowledgements follow the Raspberry Pi Pico SDK. */
export async function flashRp2040(device: UsbDevice, uf2: ArrayBuffer, progress: (percent: number) => void) {
  const image = parseRp2040Uf2(uf2);
  await device.open();
  try {
    if (!device.configuration) await device.selectConfiguration(1);
    const boot = device.configuration?.interfaces.find(({ alternate }) => alternate.interfaceClass === 0xff);
    const endpoints = boot?.alternate.endpoints;
    const input = endpoints?.find(({ direction, type }) => direction === "in" && type === "bulk");
    const output = endpoints?.find(({ direction, type }) => direction === "out" && type === "bulk");
    if (!boot || !input || !output) throw new Error("La interfaz PICOBOOT no está disponible.");

    const inEndpoint = input.endpointNumber;
    const outEndpoint = output.endpointNumber;
    await device.claimInterface(boot.interfaceNumber);
    const reset = await device.controlTransferOut({
      requestType: "vendor", recipient: "interface", request: 0x41, value: 0, index: boot.interfaceNumber,
    });
    if (reset.status !== "ok") throw new Error("No se pudo iniciar PICOBOOT.");

    let token = 0;
    async function send(data: Uint8Array<ArrayBuffer>) {
      const result = await device.transferOut(outEndpoint, data);
      if (result.status !== "ok" || result.bytesWritten !== data.length) {
        throw new Error("La transferencia USB quedó incompleta.");
      }
    }
    async function command(id: number, args: Uint8Array<ArrayBuffer>, payload?: Uint8Array<ArrayBuffer>) {
      const header = new Uint8Array(32);
      const fields = new DataView(header.buffer);
      fields.setUint32(0, 0x431fd10b, true);
      fields.setUint32(4, ++token, true);
      header[8] = id;
      header[9] = args.length;
      fields.setUint32(12, payload?.length ?? 0, true);
      header.set(args, 16);
      await send(header);
      if (payload) await send(payload);
      const ack = await device.transferIn(inEndpoint, 1);
      if (ack.status !== "ok" || ack.data?.byteLength !== 0) {
        throw new Error(`El RP2040 rechazó el comando PICOBOOT 0x${id.toString(16)}.`);
      }
    }

    // Exclusive access prevents concurrent writes through the mounted RPI-RP2 volume.
    await command(0x01, Uint8Array.of(1));
    try {
      await command(0x06, new Uint8Array(0)); // Exit XIP before erasing flash.
      for (let offset = 0; offset < image.length; offset += SECTOR_SIZE) {
        const data = image.subarray(offset, offset + SECTOR_SIZE);
        const range = new Uint8Array(8);
        const fields = new DataView(range.buffer);
        fields.setUint32(0, FLASH_START + offset, true);
        fields.setUint32(4, SECTOR_SIZE, true);
        await command(0x03, range);
        fields.setUint32(4, data.length, true);
        await command(0x05, range, data);
        progress(Math.floor((offset + data.length) * 100 / image.length));
      }
    } finally {
      await command(0x01, Uint8Array.of(0)).catch(() => undefined);
    }

    const reboot = new Uint8Array(12);
    new DataView(reboot.buffer).setUint32(8, 500, true);
    await command(0x02, reboot);
  } finally {
    await device.close().catch(() => undefined);
  }
}
