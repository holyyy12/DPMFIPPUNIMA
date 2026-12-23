const value = (key: string) => {
  const found = process.env[key]?.trim() ?? '';
  return /SET_IN_/.test(found) ? '' : found;
};

/** Both channels need the service role, because only it may read the queue. */
export function serviceKey() {
  return value('SUPABASE_SERVICE_ROLE_KEY');
}
export function pushKeys() {
  const publicKey = value('VAPID_PUBLIC_KEY');
  const privateKey = value('VAPID_PRIVATE_KEY');
  return serviceKey() && publicKey && privateKey
    ? { publicKey, privateKey }
    : null;
}
export function emailSender() {
  const apiKey = value('EMAIL_PROVIDER_API_KEY');
  const from = value('EMAIL_FROM');
  return serviceKey() && apiKey && from ? { apiKey, from } : null;
}
