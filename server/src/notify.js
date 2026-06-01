// Server-side notifications to the shop owner via a VK community token.
// Requires env vars:
//   VK_GROUP_TOKEN - community access token with "messages" permission
//   NOTIFY_VK_ID   - numeric VK id of the owner who should receive messages
// The owner must allow messages from the community (write to it once / enable
// community messages), otherwise VK returns error 901.

const VK_API = 'https://api.vk.com/method';
const API_VERSION = '5.199';

let _seq = 0;

export function notifyEnabled() {
  return Boolean(process.env.VK_GROUP_TOKEN);
}

// Send a message to an arbitrary VK user from the community.
// The recipient must have allowed messages from the community
// (via VKWebAppAllowMessagesFromGroup or by writing to it once).
export async function sendUserMessage(userId, message) {
  const token = process.env.VK_GROUP_TOKEN;
  if (!token || !userId) return { ok: false, skipped: true };

  _seq += 1;
  const randomId = (Date.now() % 2_000_000_000) + _seq;

  const params = new URLSearchParams({
    user_id: String(userId),
    random_id: String(randomId),
    message,
    access_token: token,
    v: API_VERSION,
  });

  try {
    const res = await fetch(`${VK_API}/messages.send`, { method: 'POST', body: params });
    const data = await res.json();
    if (data.error) {
      console.error('[notify] vk error', data.error.error_code, data.error.error_msg);
      return { ok: false, error: data.error };
    }
    return { ok: true, message_id: data.response };
  } catch (err) {
    console.error('[notify] send failed', err.message);
    return { ok: false, error: err.message };
  }
}

// Send a message to the shop owner (NOTIFY_VK_ID).
export async function sendOwnerMessage(message) {
  const ownerId = process.env.NOTIFY_VK_ID;
  if (!ownerId) return { ok: false, skipped: true };
  return sendUserMessage(ownerId, message);
}
