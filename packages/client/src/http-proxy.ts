import http from "http";
import type { HttpRequestMessage, HttpResponseMessage } from "@pgate/shared";

export function forwardRequest(
  msg: HttpRequestMessage,
  localPort: number,
): Promise<HttpResponseMessage> {
  return new Promise((resolve) => {
    const { requestId, method, path, headers, body } = msg.payload;
    const bodyBuffer = Buffer.from(body, "base64");

    // Remove hop-by-hop headers and adjust host
    const forwardHeaders: Record<string, string> = { ...headers };
    forwardHeaders["host"] = `localhost:${localPort}`;
    delete forwardHeaders["connection"];
    delete forwardHeaders["upgrade"];

    const req = http.request(
      {
        hostname: "localhost",
        port: localPort,
        path,
        method,
        headers: forwardHeaders,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const responseBody = Buffer.concat(chunks);
          const responseHeaders: Record<string, string> = {};
          for (const [key, value] of Object.entries(res.headers)) {
            if (typeof value === "string") {
              responseHeaders[key] = value;
            } else if (Array.isArray(value)) {
              responseHeaders[key] = value.join(", ");
            }
          }

          resolve({
            type: "http:response",
            payload: {
              requestId,
              statusCode: res.statusCode || 500,
              headers: responseHeaders,
              body: responseBody.toString("base64"),
            },
          });
        });
      },
    );

    req.on("error", () => {
      resolve({
        type: "http:response",
        payload: {
          requestId,
          statusCode: 502,
          headers: { "content-type": "text/plain" },
          body: Buffer.from(`Could not connect to localhost:${localPort}`).toString("base64"),
        },
      });
    });

    if (bodyBuffer.length > 0) {
      req.write(bodyBuffer);
    }
    req.end();
  });
}
