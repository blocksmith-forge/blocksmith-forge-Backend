import http from "k6/http";
import { check, sleep } from "k6";

const baseUrl = __ENV.BASE_URL || "http://localhost:3000";

export const options = {
  vus: 5,
  duration: "30s",
};

export default function () {
  const health = http.get(`${baseUrl}/health`);
  check(health, {
    "health responds successfully": (response) => response.status === 200,
  });

  const pools = http.get(`${baseUrl}/api/v1/pools?limit=50&offset=0`);
  check(pools, {
    "pool list responds successfully": (response) => response.status === 200,
  });
  sleep(1);
}
