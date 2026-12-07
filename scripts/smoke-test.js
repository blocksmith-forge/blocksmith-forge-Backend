require("dotenv/config");

const { Keypair } = require("@stellar/stellar-sdk");

const baseUrl = (process.env.API_BASE_URL ?? "http://127.0.0.1:3000").replace(
  /\/$/,
  "",
);
const mutationKey = process.env.API_MUTATION_KEY;
const poolId = "demo-pool";

if (!mutationKey || mutationKey.length < 32) {
  throw new Error("Set API_MUTATION_KEY to at least 32 characters.");
}

let checks = 0;

async function request(method, path, { body, statuses = [200] } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(method === "POST" ? { authorization: `Bearer ${mutationKey}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let payload;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error(`${method} ${path} returned non-JSON content.`);
    }
  }
  if (!statuses.includes(response.status)) {
    throw new Error(
      `${method} ${path} returned ${response.status}: ${text || "(empty response)"}`,
    );
  }
  checks += 1;
  console.log(`PASS ${method} ${path} (${response.status})`);
  return payload;
}

async function verifyWebSocket() {
  await new Promise((resolve, reject) => {
    const protocol = baseUrl.startsWith("https:") ? "wss:" : "ws:";
    const url = new URL("/ws", baseUrl);
    url.protocol = protocol;
    const socket = new WebSocket(url);
    let settled = false;
    const timeout = setTimeout(
      () => finish(new Error("WebSocket smoke test timed out.")),
      10000,
    );

    function finish(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      socket.close();
      if (error) reject(error);
      else resolve();
    }

    socket.addEventListener("message", (event) => {
      let payload;
      try {
        payload = JSON.parse(event.data);
      } catch {
        finish(new Error("WebSocket returned a non-JSON message."));
        return;
      }
      if (payload.type !== "connected") {
        finish(new Error("WebSocket did not return the connected event."));
        return;
      }
      checks += 1;
      console.log("PASS WS /ws (connected)");
      finish();
    });
    socket.addEventListener("error", () =>
      finish(new Error("WebSocket connection failed.")),
    );
    socket.addEventListener("close", () => {
      if (!settled)
        finish(new Error("WebSocket closed before its welcome event."));
    });
  });
}

async function runSmokeTest() {
  await request("GET", "/health");
  await request("GET", "/ready");
  const specification = await request("GET", "/openapi.json");

  const accountId = Keypair.random().publicKey();
  for (const prefix of ["/api/v1", "/api"]) {
    await request("GET", `${prefix}/pools?limit=10&offset=0`);
    await request("GET", `${prefix}/pools/${poolId}`);
    await request("GET", `${prefix}/pools/${poolId}/reserves`);
    await request("GET", `${prefix}/pools/${poolId}/volume`);
    await request("GET", `${prefix}/volume/24h`);
    await request("GET", `${prefix}/accounts/${accountId}`, {
      statuses: [200, 404],
    });
    await request("POST", `${prefix}/pools/${poolId}/update`, {
      body: {
        reserveA: 120000,
        reserveB: 98000,
        totalLiquidity: 100000,
        lpTokenSupply: 100000,
      },
    });
    await request("POST", `${prefix}/swaps/record`, {
      body: { poolId, amountIn: 50, amountOut: 45 },
    });
  }

  const expectedPaths = [
    "/api/v1/pools",
    "/api/v1/pools/{poolId}",
    "/api/v1/pools/{poolId}/reserves",
    "/api/v1/pools/{poolId}/volume",
    "/api/v1/volume/24h",
    "/api/v1/accounts/{accountId}",
    "/api/v1/pools/{poolId}/update",
    "/api/v1/swaps/record",
    "/api/pools",
    "/api/pools/{poolId}",
    "/api/pools/{poolId}/reserves",
    "/api/pools/{poolId}/volume",
    "/api/volume/24h",
    "/api/accounts/{accountId}",
    "/api/pools/{poolId}/update",
    "/api/swaps/record",
  ];
  for (const path of expectedPaths) {
    if (!specification.paths?.[path]) {
      throw new Error(`OpenAPI document is missing ${path}.`);
    }
  }
  await verifyWebSocket();
  console.log(`Smoke test passed: ${checks} HTTP/WebSocket checks.`);
}

runSmokeTest().catch((error) => {
  console.error(
    `API smoke test failed: ${error instanceof Error ? error.message : "unknown error"}`,
  );
  process.exitCode = 1;
});
