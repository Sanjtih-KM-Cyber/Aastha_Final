import axios from 'axios';
import FormData from 'form-data';
import { sarvamEnabled, sarvamSpeak } from './sarvamTts';

// The URL of your deployed Hugging Face Space
const BRAIN_URL = process.env.BRAIN_SERVER_URL || 'https://sking0123-aastha-voice.hf.space';

// Shared secret checked by brain_server (must match BRAIN_SHARED_SECRET on the HF Space)
const brainAuthHeaders = (): Record<string, string> =>
    process.env.BRAIN_SHARED_SECRET ? { 'x-brain-secret': process.env.BRAIN_SHARED_SECRET } : {};

export const brainService = {
    /**
     * Generate Speech (TTS)
     * @param text The text to speak
     * @param voiceBuffer Optional: A buffer of a voice sample for Cloning (F5-TTS)
     * @param persona Optional: 'aastha' (Female) or 'aastik' (Male) - Defaults to 'aastha'
     * @param description Optional: Style/Emotion tag content (e.g. "Whispering, high pitch")
     * @returns Buffer of the generated audio (WAV)
     */
    generateSpeech: async (text: string, voiceBuffer?: Buffer, persona: string = 'aastha', description?: string, preferredLanguage?: string, opts: { indian?: boolean } = {}): Promise<Buffer | null> => {
        // Sarvam Bulbul first (Indian, human-sounding) when SARVAM_API_KEY is set and the plan includes it
        // (utils/plans.ts voiceFor); cloned voices stay on the Space (F5)
        if (!voiceBuffer && sarvamEnabled() && opts.indian !== false) {
            const audio = await sarvamSpeak(text, persona, { description, preferredLanguage });
            if (audio) return audio;
        }
        try {
            const form = new FormData();
            form.append('text', text);
            form.append('voice_preset', persona);

            if (description) {
                form.append('description', description);
            }

            if (voiceBuffer) {
                form.append('voice_sample', voiceBuffer, { filename: 'sample.wav' });
            }

            const response = await axios.post(`${BRAIN_URL}/speak`, form, {
                headers: { ...form.getHeaders(), ...brainAuthHeaders() },
                responseType: 'arraybuffer',
                validateStatus: (status) => status < 500,
                timeout: 120000 // Increased timeout for Parler (slower) to 2 mins
            });

            // 1. Check Content-Type
            const contentType = response.headers['content-type'];
            if (contentType && (contentType.includes('application/json') || contentType.includes('text/plain'))) {
                const errorText = Buffer.from(response.data).toString('utf-8');
                console.error("Brain TTS Server Error (Not Audio):", errorText);
                return null;
            }

            // 2. Check Buffer Size
            const audioBuffer = Buffer.from(response.data);
            if (audioBuffer.length < 100) {
                console.error("Brain TTS Error: Received audio buffer too small.");
                return null;
            }

            return audioBuffer;
        } catch (error) {
            console.error("Brain TTS Error:", error);
            return null;
        }
    },

    /**
     * Describe Image (Vision)
     */
    describeImage: async (imageBuffer: Buffer): Promise<string> => {
        try {
            const form = new FormData();
            form.append('image', imageBuffer, { filename: 'image.jpg' });

            const response = await axios.post(`${BRAIN_URL}/see`, form, {
                headers: { ...form.getHeaders(), ...brainAuthHeaders() },
                timeout: 15000
            });

            return response.data.caption || "I see something, but I'm not sure what.";
        } catch (error) {
            console.error("Brain Vision Error:", error);
            return "I couldn't analyze that image.";
        }
    }
};
