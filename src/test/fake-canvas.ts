import { vi } from "vitest";

/** A 4000 × 3000 photo of about 3 MB, as a phone camera makes. */
export function phonePhoto(name = "IMG 2041.jpg", type = "image/jpeg", bytes = 3 * 1024 * 1024) {
  const file = new File(["photo"], name, { type });
  Object.defineProperty(file, "size", { value: bytes });
  return file;
}

/** jsdom has no canvas, so this one only remembers the size of each copy it is asked for. */
export function stubCanvas({
  writesWebp = true,
  sizeAt = () => 5,
}: { writesWebp?: boolean; sizeAt?: (quality: number) => number } = {}) {
  const copies: string[] = [];
  vi.stubGlobal("createImageBitmap", async () => ({ width: 4000, height: 3000, close: () => {} }));
  const create = document.createElement.bind(document);
  vi.spyOn(document, "createElement").mockImplementation((tag: string, options?) => {
    if (tag !== "canvas") return create(tag, options);
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage: () => {}, fillRect: () => {} }),
      toBlob: (done: (blob: Blob) => void, wanted: string, quality: number) => {
        const type = wanted === "image/webp" && !writesWebp ? "image/png" : wanted;
        copies.push(`${canvas.width}x${canvas.height} ${type}`);
        done(new Blob([new Uint8Array(sizeAt(quality))], { type }));
      },
    };
    return canvas as unknown as HTMLCanvasElement;
  });
  return copies;
}
