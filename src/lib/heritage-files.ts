import { supabase } from "@/integrations/supabase/client";

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
/** Longest edge, in pixels, of the photo people open and of its small preview. */
export const WEB_EDGE = 1920;
export const THUMB_EDGE = 400;
const MAX_PORTRAIT_BYTES = 10 * 1024 * 1024;
const SHRINK_OVER_BYTES = 500 * 1024;

type StoredFile = { path: string; body: Blob; contentType: string };

const encode = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The photo could not be resized"))),
      type,
      0.82,
    ),
  );

async function drawCopy(image: ImageBitmap, longestEdge: number) {
  const scale = Math.min(1, longestEdge / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The photo could not be resized");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  let copy = await encode(canvas, "image/webp");
  if (copy.type !== "image/webp") {
    // Safari can't write WebP and hands back a large PNG. JPEG has no transparency, so
    // see-through areas get a white background.
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    copy = await encode(canvas, "image/jpeg");
  }
  // iPhones hold on to canvas memory until it is given back.
  canvas.width = 0;
  return copy;
}

/** Smaller copies of a photo, or null when it is small already or this browser can't read it. */
async function shrinkPhoto(file: File, edges: number[]) {
  // Animated and drawn pictures would lose their movement or sharpness.
  if (file.size <= SHRINK_OVER_BYTES || /gif|svg/.test(file.type)) return null;
  let image: ImageBitmap | undefined;
  try {
    image = await createImageBitmap(file);
    const copies: Blob[] = [];
    for (const edge of edges) copies.push(await drawCopy(image, edge));
    return copies;
  } catch {
    return null;
  } finally {
    image?.close();
  }
}

const audioTypes: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  wav: "audio/wav",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  webm: "audio/webm",
};
const documentTypes: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
const endingOf = (file: File) => file.name.split(".").pop()?.toLowerCase() ?? "";
const typeOf = (file: File) => file.type.toLowerCase().split(";")[0] ?? "";

export function memoryKind(file: File) {
  if (typeOf(file).startsWith("image/")) return "photo";
  return typeOf(file).startsWith("audio/") || endingOf(file) in audioTypes ? "audio" : "document";
}

/**
 * The type to store a file with. Some phones give a voice note no type, or call it a video, and
 * the family's storage would refuse both.
 */
export function storedType(file: File) {
  if (memoryKind(file) === "audio" && !typeOf(file).startsWith("audio/"))
    return audioTypes[endingOf(file)] ?? "audio/mpeg";
  return typeOf(file) || documentTypes[endingOf(file)] || "application/octet-stream";
}

/** A file stored exactly as it was chosen, under a name no other file has. */
export function originalFile(folder: string, file: File, contentType = file.type): StoredFile {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-110);
  return {
    path: `${folder}/${crypto.randomUUID()}-${safeName}`,
    // Uploading reads the type from the file itself, so a corrected one has to be put on it.
    body: file.type === contentType ? file : file.slice(0, file.size, contentType),
    contentType,
  };
}

/**
 * The files to store for a photo: the photo itself, then a preview for each further edge.
 * A photo over 500 KB is made smaller first; any other is stored as it is, without previews.
 */
export async function photoFiles(
  folder: string,
  file: File,
  ...edges: [number, ...number[]]
): Promise<[StoredFile, ...StoredFile[]]> {
  const original = originalFile(folder, file);
  const [main, ...previews] = (await shrinkPhoto(file, edges)) ?? [];
  if (!main) return [original];
  const stem = original.path.replace(/\.[^./]+$/, "");
  const named = (body: Blob, suffix: string): StoredFile => ({
    path: `${stem}${suffix}.${body.type === "image/webp" ? "webp" : "jpg"}`,
    body,
    contentType: body.type,
  });
  return [
    main.size < file.size ? named(main, "") : original,
    ...previews.map((preview) => named(preview, ".thumb")),
  ];
}

/** Uploads files, then saves the record that uses them. If anything fails, no file is left behind. */
export async function uploadAndSave<T>(files: StoredFile[], save: () => Promise<T>): Promise<T> {
  const bucket = supabase.storage.from("heritage-media");
  try {
    for (const { path, body, contentType } of files) {
      const { error } = await bucket.upload(path, body, { contentType, upsert: false });
      if (error) throw error;
    }
    return await save();
  } catch (error) {
    await bucket.remove(files.map((file) => file.path));
    throw error;
  }
}

/** A reason a photo can't be used, worded for the person who chose it. */
export class PhotoProblem extends Error {}

/** Stores someone's new photo, records it with `save`, then removes the photo it replaces. */
export async function savePortrait({
  folder,
  file,
  longestEdge,
  previousPath,
  save,
}: {
  folder: string;
  file: File;
  longestEdge: number;
  previousPath: string | null;
  save: (path: string) => Promise<void>;
}) {
  if (!file.type.startsWith("image/")) throw new PhotoProblem("Please choose a photo.");
  const [photo] = await photoFiles(folder, file, longestEdge);
  // Checked after shrinking, so a large phone photo is fine.
  if (photo.body.size > MAX_PORTRAIT_BYTES)
    throw new PhotoProblem("Please choose a photo smaller than 10 MB.");
  await uploadAndSave([photo], () => save(photo.path));
  // Editors may only delete files they uploaded, so an older photo from someone else can stay.
  if (previousPath) await supabase.storage.from("heritage-media").remove([previousPath]);
}
