const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
const maxFileSize = 5 * 1024 * 1024;
const maxDimension = 256;

export async function prepareTenantLogo(file: File): Promise<string> {
  if (!allowedTypes.includes(file.type)) throw Error("Choose a PNG, JPG, or WEBP logo.");
  if (file.size > maxFileSize) throw Error("Logo file must be 5 MB or smaller.");

  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw Error("Could not open this image. Choose another logo."); }
  try {
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw Error("Could not process this logo.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", 0.82);
  } finally { bitmap.close(); }
}
