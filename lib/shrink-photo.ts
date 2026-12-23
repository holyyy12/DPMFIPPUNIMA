const LONGEST = 1600;
const SMALL = 500 * 1024;

/**
 * Phone photos are several megabytes, and chat apps skip a link picture that
 * heavy. Articles get a lighter copy; other files pass through unchanged.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size <= SMALL)
    return file;
  try {
    const picture = await createImageBitmap(file);
    const scale = Math.min(
      1,
      LONGEST / Math.max(picture.width, picture.height),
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
