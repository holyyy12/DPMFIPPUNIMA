/**
 * Phone photos are several megabytes, and chat apps skip a link picture that
 * heavy. Articles get a lighter copy; other files pass through unchanged.
 */
export async function shrinkPhoto(
  file: File,
  longest = 1600,
  small = 500 * 1024,
): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size <= small)
    return file;
  try {
    const picture = await createImageBitmap(file);
    const scale = Math.min(
      1,
      longest / Math.max(picture.width, picture.height),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    const context = canvas.getContext('2d');
    if (!context) return file;
    // JPEG has no transparency, so clear areas become white instead of black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.82),
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]*$/, '') + '.jpg', {
      type: 'image/jpeg',
    });
  } catch {
    // The original still works; only the link picture may stay hidden.
    return file;
  }
}

/** Turns a picture that was embedded as text back into a file. */
export function fileFromDataUrl(url: string, name: string): File | null {
  const [, type, data] =
    /^data:(image\/[a-z+.-]+);base64,(.+)$/.exec(url) ?? [];
  if (!type || !data) return null;
  const bytes = Uint8Array.from(atob(data), (sign) => sign.charCodeAt(0));
  const ending = type === 'image/jpeg' ? 'jpg' : type.slice(6);
  return new File([bytes], `${name}.${ending}`, { type });
}
