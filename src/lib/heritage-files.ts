import { supabase } from "@/integrations/supabase/client";

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
/** Longest edge, in pixels, of the photo people open and of its small preview. */
export const WEB_EDGE = 1920;
export const THUMB_EDGE = 400;
const MAX_PORTRAIT_BYTES = 10 * 1024 * 1024;
const SHRINK_OVER_BYTES = 600 * 1024;
/** A photo still larger than this is saved again at a slightly lower quality. */
const WANTED_BYTES = 500 * 1024;
const QUALITIES = [0.82, 0.74, 0.66];

/** The longest edge of a photo, then of each preview of it. */
export type PhotoEdges = readonly [number, ...number[]];
export const MEMORY_EDGES: PhotoEdges = [WEB_EDGE, THUMB_EDGE];
export const COVER_EDGES: PhotoEdges = [WEB_EDGE];

type StoredFile = { path: string; body: Blob; contentType: string };

/** The first quality that is small enough, or a single try when the browser can't write `type`. */
async function encode(canvas: HTMLCanvasElement, type: string) {
  let copy: Blob | null = null;
  for (const quality of QUALITIES) {
    copy = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
    if (!copy) throw new Error("The photo could not be resized");
    if (copy.type !== type || copy.size <= WANTED_BYTES) break;
  }
  if (!copy) throw new Error("The photo could not be resized");
  return copy;
}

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

/** Whether a file is a photo large enough to be made smaller. */
export const canShrink = (file: File) =>
  file.size > SHRINK_OVER_BYTES &&
  file.size <= MAX_UPLOAD_BYTES &&
  memoryKind(file) === "photo" &&
  // Animated and drawn pictures would lose their movement or sharpness.
  !/gif|svg/.test(file.type);

async function shrinkPhoto(file: File, edges: PhotoEdges): Promise<Blob[]> {
  if (!canShrink(file)) return [file];
  let image: ImageBitmap | undefined;
  try {
    image = await createImageBitmap(file);
    const copies: Blob[] = [];
    for (const edge of edges) copies.push(await drawCopy(image, edge));
    const [main, ...previews] = copies;
    return main && main.size < file.size ? copies : [file, ...previews];
  } catch {
    // This browser can't read the photo, so it is kept as it is.
    return [file];
  } finally {
    image?.close();
  }
}

const preparedPhotos = new WeakMap<File, Map<string, Promise<Blob[]>>>();

/**
 * What is sent for a photo: the photo itself, made smaller when it is large, then its previews.
 * The work is done once for each file, so showing the new size and saving share it.
 */
export function preparePhoto(file: File, edges: PhotoEdges) {
  const known = preparedPhotos.get(file) ?? new Map<string, Promise<Blob[]>>();
  preparedPhotos.set(file, known);
  const size = edges.join();
  const copies = known.get(size) ?? shrinkPhoto(file, edges);
  known.set(size, copies);
  return copies;
}

// A no-break space keeps the number and its unit on one line.
const describeSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.ceil(bytes / 1024)}\u00a0KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)}\u00a0MB`;

/** How much data making photos smaller saved, worded for the person sending them. */
export const describeSaving = (before: number, after: number) =>
  after < before
    ? `Made smaller to save your data: ${describeSize(before)} is now ${describeSize(after)}.`
    : `This will be sent at its full size, ${describeSize(before)}.`;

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
 * A photo over 600 KB is made smaller first; any other is stored as it is, without previews.
 */
export async function photoFiles(
  folder: string,
  file: File,
  edges: PhotoEdges,
): Promise<[StoredFile, ...StoredFile[]]> {
  const original = originalFile(folder, file);
  const [main, ...previews] = await preparePhoto(file, edges);
  const stem = original.path.replace(/\.[^./]+$/, "");
  const named = (body: Blob, suffix: string): StoredFile => ({
    path: `${stem}${suffix}.${body.type === "image/webp" ? "webp" : "jpg"}`,
    body,
    contentType: body.type,
  });
  return [
    main && main !== file ? named(main, "") : original,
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

/**
 * Stores someone's new photo, records it with `save`, then removes the photo it replaces.
 * Returns how many bytes were sent.
 */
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
  const [photo] = await photoFiles(folder, file, [longestEdge]);
  // Checked after shrinking, so a large phone photo is fine.
  if (photo.body.size > MAX_PORTRAIT_BYTES)
    throw new PhotoProblem("Please choose a photo smaller than 10 MB.");
  await uploadAndSave([photo], () => save(photo.path));
  // Editors may only delete files they uploaded, so an older photo from someone else can stay.
  if (previousPath) await supabase.storage.from("heritage-media").remove([previousPath]);
  return photo.body.size;
}
