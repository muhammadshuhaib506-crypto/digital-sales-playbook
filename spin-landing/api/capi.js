// Meta Conversions API relay for the SPIN Selling landing page.
// Browser events are sent with the same event_id, so Meta deduplicates them.
// Purchase is NOT sent from here: it is recorded by SuperProfile only after a successful payment.
const PIXEL_ID = process.env.META_PIXEL_ID || '710376855144132';
const ALLOWED = new Set(['PageView', 'ViewContent', 'InitiateCheckout']);

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  const token = process.env.META_CAPI_TOKEN;
  if (!token) return res.status(204).end(); // inert until the token is configured

  let body = req.body;
  try { if (typeof body === 'string') body = JSON.parse(body); } catch { return res.status(400).end(); }
  if (Buffer.isBuffer(body)) { try { body = JSON.parse(body.toString('utf8')); } catch { return res.status(400).end(); } }
  if (!body || !ALLOWED.has(body.event_name) || typeof body.event_id !== 'string') return res.status(400).end();

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || undefined;
  const user_data = { client_ip_address: ip, client_user_agent: req.headers['user-agent'] };
  if (body.fbp) user_data.fbp = String(body.fbp).slice(0, 200);
  if (body.fbc) user_data.fbc = String(body.fbc).slice(0, 500);

  const cd = body.custom_data && typeof body.custom_data === 'object' ? body.custom_data : {};
  const custom_data = {};
  for (const k of ['content_name', 'content_ids', 'content_type', 'num_items', 'currency', 'value']) if (k in cd) custom_data[k] = cd[k];

  const payload = {
    data: [{
      event_name: body.event_name,
      event_time: Math.floor(Date.now() / 1000),
      event_id: body.event_id.slice(0, 100),
      action_source: 'website',
      event_source_url: String(body.event_source_url || '').slice(0, 1000),
      user_data,
      custom_data,
    }],
  };
  if (process.env.META_TEST_EVENT_CODE) payload.test_event_code = process.env.META_TEST_EVENT_CODE;

  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${PIXEL_ID}/events?access_token=${encodeURIComponent(token)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    return res.status(r.ok ? 200 : 502).end();
  } catch {
    return res.status(502).end();
  }
};
