/** A profile picture, or the first letter of the name while there is none. */
export function Avatar({ name, src }: { name: string; src: string | null }) {
  return (
    <span className="r-avatar" aria-hidden="true">
      {src ? <img src={src} alt="" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}
