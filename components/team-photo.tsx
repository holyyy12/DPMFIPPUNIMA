export const teamPhoto = '/dpm-2026-2027.webp';
/** The six members without the banner lettering, for small screens. */
const teamPhotoPeople = '/dpm-2026-2027-people.webp';
/** Wide crop of the same picture, for thumbnails. */
export const teamPhotoCrop = '/dpm-2026-2027-crop.webp';

/** The team photo, framed so that all six members stay visible at any width. */
export function TeamPhoto() {
  return (
    <picture className="r-team-photo">
      <source media="(max-width: 1023px)" srcSet={teamPhotoPeople} />
      <img
        src={teamPhoto}
        width={2000}
        height={833}
        alt="Enam anggota Dewan Perwakilan Mahasiswa FIPP UNIMA periode 2026–2027"
        fetchPriority="high"
      />
    </picture>
  );
}
