import { afterEach, describe, expect, it, vi } from "vitest";
import { describeSaving, photoFiles, preparePhoto } from "@/lib/heritage-files";
import { phonePhoto, stubCanvas } from "@/test/fake-canvas";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const prepare = (file: File) => photoFiles("family", file, [1920, 400]);

describe("preparing a photo", () => {
  it("makes a 1920 px photo and a 400 px preview of a large phone photo", async () => {
    const copies = stubCanvas();
    const [web, thumb] = await prepare(phonePhoto());
    expect(copies).toEqual(["1920x1440 image/webp", "400x300 image/webp"]);
    expect(web.path).toMatch(/^family\/[0-9a-f-]{36}-IMG_2041\.webp$/);
    expect(thumb?.path).toBe(web.path.replace(".webp", ".thumb.webp"));
  });

  it("uses JPEG where the browser cannot write WebP, as on an iPhone", async () => {
    stubCanvas({ writesWebp: false });
    const [web, thumb] = await prepare(phonePhoto());
    expect([web.contentType, thumb?.contentType]).toEqual(["image/jpeg", "image/jpeg"]);
    expect(web.path).toMatch(/\.jpg$/);
  });

  it("keeps a photo of 600 KB or less exactly as it is", async () => {
    stubCanvas();
    const small = phonePhoto("small.jpg", "image/jpeg", 600 * 1024);
    const files = await prepare(small);
    expect(files).toHaveLength(1);
    expect(files[0].body).toBe(small);
  });

  it("lowers the quality a little only while a photo is still over 500 KB", async () => {
    const sizes = [900, 700, 480].map((kilobytes) => kilobytes * 1024);
    const tried: number[] = [];
    stubCanvas({ sizeAt: (quality) => sizes[tried.push(quality) - 1] ?? 0 });
    const [web] = await photoFiles("family", phonePhoto(), [1920]);
    expect(tried).toEqual([0.82, 0.74, 0.66]);
    expect(web.body.size).toBe(480 * 1024);
  });

  it("makes each photo smaller only once, for the size shown and for saving", async () => {
    const copies = stubCanvas();
    const photo = phonePhoto();
    const [shown] = await preparePhoto(photo, [1920]);
    const [saved] = await photoFiles("family", photo, [1920]);
    expect(saved.body).toBe(shown);
    expect(copies).toHaveLength(1);
  });

  it("says how much data was saved", () => {
    expect(describeSaving(5 * 1024 * 1024, 412 * 1024).replaceAll("\u00a0", " ")).toBe(
      "Made smaller to save your data: 5.0 MB is now 412 KB.",
    );
  });

  it("keeps the original when the browser cannot read the photo", async () => {
    vi.stubGlobal("createImageBitmap", () => Promise.reject(new Error("unsupported")));
    const heic = phonePhoto("IMG_1.heic", "image/heic");
    const files = await prepare(heic);
    expect(files.map((file) => file.body)).toEqual([heic]);
  });
});

it("gives an untyped voice note a sound type and uploads it with that type", async () => {
  const { memoryKind, originalFile, storedType } = await import("@/lib/heritage-files");
  const voice = new File(["voice"], "voice.m4a");
  expect(memoryKind(voice)).toBe("audio");
  expect(storedType(voice)).toBe("audio/mp4");
  expect(originalFile("family", voice, storedType(voice)).body.type).toBe("audio/mp4");
});
