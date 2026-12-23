/** The proxy sends refused requests here, so the answer comes from a normal route. */
async function refuse(
  _request: Request,
  { params }: { params: Promise<{ alasan: string }> },
) {
  const tooLarge = (await params).alasan === 'besar';
  return Response.json(
    {
      ok: false,
      message: tooLarge
        ? 'Kiriman terlalu besar.'
        : 'Permintaan dari situs lain ditolak.',
    },
    {
      status: tooLarge ? 413 : 403,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

export { refuse as POST, refuse as PUT, refuse as PATCH, refuse as DELETE };
