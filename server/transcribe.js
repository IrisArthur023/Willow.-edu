import path from 'path';
import { fileURLToPath } from 'url';
import fs from "fs";
import dotenv from 'dotenv';
import Groq from "groq-sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '.env') });

function getGroqClient() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    console.error("Error: GROQ_API_KEY is missing. Please add your key to server/.env (GROQ_API_KEY=gsk_...)");
    process.exit(1);
  }
  return new Groq({ apiKey });
}

async function main() {
  const groq = getGroqClient();
  const filePath = process.argv[2] || "audio.m4a";
  const resolvedPath = path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath);

  if (!fs.existsSync(resolvedPath)) {
    console.error(`Audio file not found: ${resolvedPath}`);
    console.log("Usage: node transcribe.js [path/to/audio.m4a]");
    return;
  }

  const transcription = await groq.audio.transcriptions.create({
    file: fs.createReadStream(resolvedPath),
    model: "whisper-large-v3-turbo",
    temperature: 0,
    response_format: "verbose_json",
  });
  console.log(transcription.text);
  return transcription;
}

if (process.argv[1] && process.argv[1].endsWith('transcribe.js')) {
  main().catch(console.error);
}

export { main, getGroqClient };
