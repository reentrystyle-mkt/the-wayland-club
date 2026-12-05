const { put, head } = require('@vercel/blob');

const LEADS_PATH = 'leads.json';

async function readLeads() {
  try {
    const info = await head(LEADS_PATH);
    // Vercel Blob public URLs are served through a CDN with long immutable
    // cache headers; a cache-busting query param is needed since this blob
    // is overwritten in place rather than versioned by URL.
    const res = await fetch(info.url + (info.url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return [];
    return await res.json();
  } catch (err) {
    return [];
  }
}

async function writeLeads(leads) {
  await put(LEADS_PATH, JSON.stringify(leads, null, 2), {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

module.exports = { readLeads, writeLeads };
