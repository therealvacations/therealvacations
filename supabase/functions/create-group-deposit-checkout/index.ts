// Legacy TRV trip booking is retired. Deploy separately to Supabase after
// reconciling outstanding bookings and scheduled charges. This is not VIP billing.
Deno.serve((request) => {
  const headers = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-cron-secret',
    'access-control-allow-methods': 'POST, OPTIONS',
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  return new Response(JSON.stringify({ error: 'TRV trip booking and payments have moved to SquadTrip.', trips: '/trips' }), { status: 410, headers });
});
