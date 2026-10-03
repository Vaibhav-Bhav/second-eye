import { Request, Response, NextFunction } from 'express';
import { GoogleGenAI } from '@google/genai';
import multer from 'multer';

// 1. In-memory buffer configuration (5MB limit)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

export const uploadMiddleware = upload.single('prescriptionImage');

// 2. Initialize Google GenAI with verified key
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export const extractPrescription = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image or PDF provided.' });
    }

    const prompt = `
      You are an expert optometrist. Extract visual acuity and spectacle prescription data from this document.
      Return ONLY a raw JSON object with no markdown backticks or commentary.

      Rules:
      1. If a value is missing or not prescribed, return null.
      2. If you see "DS", "SPH", or "Sphere", map it to the Spherical key (e.g. -2.50).
      3. Right eye = "od", Left eye = "os".
      4. Provide a confidenceScore integer from 0 to 100 based on handwriting clarity and completeness.

      Keys required:
      {
        "odSph": string | null,
        "odCyl": string | null,
        "odAxis": string | null,
        "odAdd": string | null,
        "osSph": string | null,
        "osCyl": string | null,
        "osAxis": string | null,
        "osAdd": string | null,
        "pd": string | null,
        "confidenceScore": number
      }
    `;

    // 3. Fallback Array to bypass 503 High Demand errors
    const modelsToTry = [
      'gemini-3.8-flash', 
      'gemini-3.7-flash', 
      'gemini-3.6-flash', 
      'gemini-3.5-flash', 
      'gemini-flash-latest', 
      'gemini-3.5-flash-lite'
    ];
    let response;
    let rawText = '';

    for (const modelName of modelsToTry) {
      try {
        response = await ai.models.generateContent({
          model: modelName,
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    data: req.file.buffer.toString('base64'),
                    mimeType: req.file.mimetype // Supports image/jpeg, image/png, and application/pdf
                  }
                }
              ]
            }
          ],
          config: {
            responseMimeType: 'application/json'
          }
        });

        rawText = response.text || '';
        if (rawText) {
          console.log(`Successfully extracted using ${modelName}`);
          break; // Exit the loop on the first successful extraction
        }
      } catch (e: any) {
        console.warn(`Model ${modelName} failed or busy:`, e?.message || e);
        // If the last fallback model fails, throw the error to the frontend
        if (modelName === modelsToTry[modelsToTry.length - 1]) {
          throw new Error('All OCR models are currently overloaded.');
        }
      }
    }

    // 4. Clean and parse the successful response
    rawText = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
    const extractedData = JSON.parse(rawText);

    return res.json({
      success: true,
      data: extractedData
    });
  } catch (error: any) {
    console.error('OCR Extraction Error:', error?.message || error);
    return res.status(500).json({
      success: false,
      message: 'Failed to extract prescription data.',
      fallback: true
    });
  }
};