import { Readable, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  createPiiRedactingTransform,
  createSafeZeroBuffer,
  getUtf8ContentLength,
} from "../core/primitives.js";

function demoBuffers() {
  console.log("\n=== 1. Buffers: UTF-8 Byte Length & Safe Allocation ===");
  const sample = "مرحبا 🚀";
  console.log(`String: "${sample}" | .length = ${sample.length} | UTF-8 bytes = ${getUtf8ContentLength(sample)}`);

  const safeBuf = createSafeZeroBuffer(8);
  console.log("Buffer.alloc(8) (zero-filled):", safeBuf);
}

async function demoTransformPipeline() {
  console.log("\n=== 2. Custom Transform Stream: PII Redaction via pipeline() ===");
  const logLines = [
    '{"user":"alice@taskhub.dev","auth":"Bearer secret_jwt_123","action":"LOGIN"}\n',
    '{"user":"bob@company.org","auth":"Bearer another_token_456","action":"EXPORT"}\n',
  ];

  const output = [];
  const collector = new Writable({
    write(chunk, _enc, cb) {
      output.push(chunk.toString("utf-8"));
      cb();
    },
  });

  await pipeline(Readable.from(logLines), createPiiRedactingTransform(), collector);
  console.log("Redacted stream output:\n" + output.join(""));
}

async function demoBackpressure() {
  console.log("=== 3. Stream Backpressure (highWaterMark & 'drain') ===");
  // Slow consumer with a tiny 16-byte buffer
  const slowWriter = new Writable({
    highWaterMark: 16,
    write(chunk, _enc, cb) {
      setTimeout(() => {
        cb();
      }, 20);
    },
  });

  let drainCount = 0;
  for (let i = 1; i <= 5; i++) {
    const canContinue = slowWriter.write(`chunk-${i}-payload-data\n`);
    console.log(`Write #${i}: canContinue=${canContinue}`);
    if (!canContinue) {
      drainCount++;
      console.log("  -> Backpressure! Pausing producer until 'drain' fires...");
      await new Promise((resolve) => slowWriter.once("drain", resolve));
      console.log("  -> 'drain' fired! Resuming producer.");
    }
  }

  await new Promise((resolve) => slowWriter.end(resolve));
  console.log(`Finished backpressure demo (total drain events: ${drainCount}).\n`);
}

async function main() {
  demoBuffers();
  await demoTransformPipeline();
  await demoBackpressure();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
