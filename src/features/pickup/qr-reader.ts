/**
 * Lectura de QR desde el video de la cámara.
 *
 * Usa el detector nativo (`BarcodeDetector`) cuando el navegador lo trae (Chrome de Android, por ejemplo).
 * Si no lo trae (Safari de iPhone, navegadores embebidos de apps), lee el cuadro en un canvas con jsQR,
 * una librería JavaScript que corre en cualquier navegador. jsQR se carga solo cuando hace falta.
 */

type NativeDetector = {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
};
type NativeDetectorConstructor = new (options: { formats: string[] }) => NativeDetector;

/** Ancho máximo del cuadro que se analiza: más resolución no mejora la lectura y vuelve lento el canvas. */
const MAX_FRAME_WIDTH = 640;

export type QrReader = {
  /** Devuelve el texto del primer QR visible en el cuadro actual, o null si no hay ninguno. */
  read: (video: HTMLVideoElement) => Promise<string | null>;
};

/** Hay forma de leer QR en este navegador: cámara disponible y, al menos, el lector JavaScript (siempre disponible). */
export function canUseCamera(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

/** Decodifica un cuadro RGBA con jsQR. Función pura: no toca el DOM, así se prueba sin navegador. */
export async function decodeRgbaFrame(rgba: Uint8ClampedArray, width: number, height: number): Promise<string | null> {
  const { default: jsQR } = await import("jsqr");
  return jsQR(rgba, width, height, { inversionAttempts: "dontInvert" })?.data ?? null;
}

export async function createQrReader(): Promise<QrReader> {
  const Native = (window as Window & { BarcodeDetector?: NativeDetectorConstructor }).BarcodeDetector;
  if (Native) {
    const detector = new Native({ formats: ["qr_code"] });
    return {
      read: async (video) => (await detector.detect(video)).at(0)?.rawValue ?? null,
    };
  }
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  return {
    read: async (video) => {
      if (!context || video.videoWidth === 0) return null;
      const scale = Math.min(1, MAX_FRAME_WIDTH / video.videoWidth);
      const width = Math.round(video.videoWidth * scale);
      const height = Math.round(video.videoHeight * scale);
      canvas.width = width;
      canvas.height = height;
      context.drawImage(video, 0, 0, width, height);
      const frame = context.getImageData(0, 0, width, height);
      return decodeRgbaFrame(frame.data, width, height);
    },
  };
}
