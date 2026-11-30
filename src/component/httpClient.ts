export const LLM_URL = "https://api.gmi-serving.com/v1";
export const QUEUE_URL =
  "https://console.gmicloud.ai/api/v1/ie/requestqueue/apikey/requests";
export class GmiHttpError extends Error {
  constructor(public status: number) {
    super(`GMI Cloud HTTP ${status}`);
  }
}
export async function request(
  url: string,
  apiKey: string,
  body?: unknown,
): Promise<any> {
  try {
    const response = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new GmiHttpError(response.status);
    return await response.json();
  } catch (error) {
    if (error instanceof GmiHttpError) throw error;
    throw new Error("GMI Cloud request failed");
  }
}
