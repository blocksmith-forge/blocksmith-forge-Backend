import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { format } from "prettier";
import { buildServer } from "../src/index";

async function generate(): Promise<void> {
  const app = await buildServer();
  const outputPath = resolve("openapi/openapi.json");
  try {
    await app.ready();
    await mkdir(dirname(outputPath), { recursive: true });
    const specification = await format(JSON.stringify(app.swagger()), {
      parser: "json",
    });
    await writeFile(outputPath, specification);
  } finally {
    await app.close();
  }
}

generate().catch((error: unknown) => {
  process.stderr.write(
    `OpenAPI generation failed (${error instanceof Error ? error.name : "UnknownError"}).\n`,
  );
  process.exitCode = 1;
});
