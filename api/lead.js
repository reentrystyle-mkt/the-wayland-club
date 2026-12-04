const crypto = require('crypto');
const { readLeads, writeLeads } = require('../lib/leads-store');

const PIXEL_ID = process.env.PIXEL_ID;
const META_TOKEN = process.env.META_TOKEN;

function sha256(value) {
  return crypto.createHash('sha256').update(String(value).trim().toLowerCase()).digest('hex');
}

async function sendCapiEvent({ eventName, eventId, eventTime, userData, customData, eventSourceUrl }) {
  if (!META_TOKEN || !PIXEL_ID) return { skipped: true, reason: 'META_TOKEN o PIXEL_ID no configurados' };
  const body = {
    data: [
      {
        event_name: eventName,
        event_time: eventTime,
        event_id: eventId,
        action_source: 'website',
        event_source_url: eventSourceUrl,
        user_data: userData,
        custom_data: customData,
      },
    ],
  };
  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${PIXEL_ID}/events?access_token=${META_TOKEN}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );
    return await res.json();
  } catch (err) {
    return { error: String(err) };
  }
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body || {};

  const {
    audience,
    cta,
    event_id,
    fbp,
    fbc,
    page_url,
    utm_source,
    utm_medium,
    utm_campaign,
    name,
    phone,
    email,
    rubro,
    zona,
    volumen,
    urgencia,
    presupuesto,
    alcance,
  } = body;

  if (!audience || !event_id) {
    return res.status(400).json({ error: 'audience y event_id son requeridos' });
  }

  const lead = {
    id: event_id,
    event_id,
    audience,
    cta: cta || null,
    status: 'Nuevo',
    source: 'anuncio',
    created_at: new Date().toISOString(),
    utm: {
      source: utm_source || null,
      medium: utm_medium || null,
      campaign: utm_campaign || null,
    },
    fbp: fbp || null,
    fbc: fbc || null,
    contact: { name: name || null, phone: phone || null, email: email || null },
    fields: {
      rubro: rubro || null,
      zona: zona || null,
      volumen: volumen || null,
      urgencia: urgencia || null,
      presupuesto: presupuesto || null,
      alcance: alcance || null,
    },
    value: null,
  };

  try {
    const leads = await readLeads();
    leads.push(lead);
    await writeLeads(leads);
  } catch (err) {
    return res.status(500).json({ error: 'no se pudo guardar el lead', detail: String(err) });
  }

  const userData = {};
  if (fbp) userData.fbp = fbp;
  if (fbc) userData.fbc = fbc;
  if (phone) userData.ph = [sha256(String(phone).replace(/\D/g, ''))];
  if (email) userData.em = [sha256(email)];
  if (name) userData.fn = [sha256(String(name).split(' ')[0])];
  const ipHeader = req.headers['x-forwarded-for'];
  const ip = Array.isArray(ipHeader) ? ipHeader[0] : (ipHeader || '').split(',')[0].trim();
  if (ip) userData.client_ip_address = ip;
  if (req.headers['user-agent']) userData.client_user_agent = req.headers['user-agent'];

  const capi = await sendCapiEvent({
    eventName: 'Lead',
    eventId: event_id,
    eventTime: Math.floor(Date.now() / 1000),
    userData,
    customData: { content_name: cta || audience },
    eventSourceUrl: page_url || null,
  });

  return res.status(200).json({ ok: true, capi });
};
