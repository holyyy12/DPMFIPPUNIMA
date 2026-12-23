export type Account = {
  name: string;
  email: string;
  avatar: string | null;
  admin: boolean;
  /** An admin registration of this account still waits for a Super Admin. */
  waiting: boolean;
};

/** Only pages of this site, so a crafted link cannot send people elsewhere. */
export function localPath(value: string | null | undefined, fallback = '/') {
  return value && /^\/(?![/\\])[\w\-./?=&%#]*$/.test(value) ? value : fallback;
}

export const avatarUrl = (path: string | null | undefined) =>
  path
    ? `${process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '')}/storage/v1/object/public/avatars/${path}`
    : null;
