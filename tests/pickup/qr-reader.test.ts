import { describe, it, expect } from "vitest";
import QRCode from "qrcode";
import { decodeRgbaFrame } from "@/features/pickup/qr-reader";

/** Dibuja un QR en RGBA con zona silenciosa, como lo vería la cámara del local. */
function qrFrame(text: string, scale = 6, margin = 4) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const side = modules.size + margin * 2;
  const width = side * scale;
  const rgba = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (!modules.data[row * modules.size + col]) continue;
      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          const px = ((row + margin) * scale + y) * width + (col + margin) * scale + x;
          rgba[px * 4] = 0;
          rgba[px * 4 + 1] = 0;
          rgba[px * 4 + 2] = 0;
        }
      }
    }
  }
  return { rgba, width, height: width };
}

describe("lectura de QR sin BarcodeDetector (jsQR)", () => {
  it("decodifica el código de retiro con prefijo onza:", async () => {
    const payload = "onza:TOKEN-de-prueba-0001";
    const { rgba, width, height } = qrFrame(payload);
    expect(await decodeRgbaFrame(rgba, width, height)).toBe(payload);
  });

  it("devuelve null cuando el cuadro no tiene QR", async () => {
    const width = 320;
    const blank = new Uint8ClampedArray(width * width * 4).fill(255);
    expect(await decodeRgbaFrame(blank, width, width)).toBeNull();
  });
});
