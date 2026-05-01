export async function handler() {
  return sendJson(200, {
    ok: true,
    timestamp: new Date().toISOString()
  });
}

function sendJson(statusCode, payload) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    },
    body: JSON.stringify(payload)
  };
}
