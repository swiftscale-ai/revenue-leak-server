// GoHighLevel SMS service
// Uses the GHL Conversations API to send SMS via your existing GHL phone number.
// Also creates/updates the contact in your GHL CRM automatically.

const GHL_BASE = 'https://services.leadconnectorhq.com';

// Upsert contact in GHL CRM — creates if new, updates if existing phone matches.
// Returns the contactId.
export async function upsertContact(name, phone, { apiKey, locationId }) {
  const res = await fetch(`${GHL_BASE}/contacts/upsert`, {
    method: 'POST',
    headers: {
      Authorization:  `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Version:        '2021-07-28',
    },
    body: JSON.stringify({
      locationId,
      name,
      phone,
      source: 'Revenue Leak Calculator',
      tags:   ['revenue-leak-calculator', 'lead-magnet'],
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(`GHL contact upsert failed: ${JSON.stringify(data)}`);
  }
  return data.contact?.id;
}

// Send an outbound SMS to a GHL contact.
export async function sendSms(contactId, message, { apiKey }) {
  const res = await fetch(`${GHL_BASE}/conversations/messages`, {
    method: 'POST',
    headers: {
      Authorization:  `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Version:        '2021-04-15',
    },
    body: JSON.stringify({
      type:      'SMS',
      contactId,
      message,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(`GHL SMS send failed: ${JSON.stringify(data)}`);
  }
  return data;
}

// Convenience wrapper — upsert contact then send SMS in one call.
export async function sendLeadSms({ name, phone, message, apiKey, locationId }) {
  const contactId = await upsertContact(name, phone, { apiKey, locationId });
  await sendSms(contactId, message, { apiKey });
  return contactId;
}
