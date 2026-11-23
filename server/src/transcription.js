import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import dotenv from 'dotenv';
import Groq from 'groq-sdk';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

let _groq = null;

export function getGroqClient() {
  if (!_groq) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      throw new Error('GROQ_API_KEY environment variable is missing. Please set it in server/.env');
    }
    _groq = new Groq({ apiKey });
  }
  return _groq;
}

/**
 * Transcribe an audio file using Groq's Whisper Large v3 Turbo model.
 *
 * @param {string | fs.ReadStream} fileInput - Path to audio file or readable stream
 * @param {object} [options={}] - Additional Groq transcription options
 * @returns {Promise<object>} Groq transcription response object
 */
export async function transcribeAudio(fileInput, options = {}) {
  const groq = getGroqClient();
  const fileStream = typeof fileInput === 'string'
    ? fs.createReadStream(fileInput)
    : fileInput;

  return groq.audio.transcriptions.create({
    file: fileStream,
    model: options.model || 'whisper-large-v3-turbo',
    temperature: options.temperature ?? 0,
    response_format: options.response_format || 'verbose_json',
    ...options,
  });
}

export default {
  getGroqClient,
  transcribeAudio,
};
