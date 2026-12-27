/** Phone photos are far bigger than reading needs, and the host refuses uploads over 4.5 MB. */
const LONGEST_SIDE = 2200;
const SMALL_ENOUGH = 900 * 1024;

/** A photo turned the right way up and made smaller. PDFs, and pictures the browser cannot open, are left alone. */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) return file;
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!picture) return file;
  try {
    const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
    if (scale === 1 && file.size <= SMALL_ENOUGH && /^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    const pen = canvas.getContext("2d");
    if (!pen) return file;
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.86));
    return blob ? new File([blob], `${file.name.replace(/\.\w+$/, "") || "page"}.jpg`, { type: "image/jpeg" }) : file;
  } finally {
    picture.close();
  }
}

const NUMBERED = /^\s*(?:[#>*-]\s*)*(?:Q(?:uestion)?\.?\s*)?(?:\(?\d{1,2}|[०-९]{1,2}|[౦-౯]{1,2}|[௦-௯]{1,2})\s*[.):]\s*(?=\S)/i;

/** The separate questions on a worksheet. Empty unless there are at least two, so a page of text is left whole. */
export function questionsIn(text: string): string[] {
  const found: string[] = [];
  let open = false;
  for (const line of text.split(/\n/)) {
    if (NUMBERED.test(line)) {
      found.push(line.replace(NUMBERED, "").trim());
      open = true;
    } else if (!line.trim() || /^#/.test(line.trim())) open = false;
    // A long question runs on to the next line.
    else if (open) found[found.length - 1] += ` ${line.trim()}`;
  }
  const good = found.map((q) => q.replace(/\s+/g, " ").slice(0, 400)).filter((q) => q.length >= 6);
  return good.length > 1 ? good.slice(0, 8) : [];
}
