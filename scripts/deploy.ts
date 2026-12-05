import "dotenv/config";
import { Horizon } from "@stellar/stellar-sdk";

const horizonUrl =
  process.env.HORIZON_URL ?? "https://horizon-testnet.stellar.org";

async function checkTestnet(): Promise<void> {
  const server = new Horizon.Server(horizonUrl);
  const root = await server.root();
  console.log(
    JSON.stringify(
      {
        horizonUrl,
        networkPassphrase: root.network_passphrase,
      },
      null,
      2,
    ),
  );
}

checkTestnet().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
