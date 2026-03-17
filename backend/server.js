import express from "express";
import cors from "cors";
import axios from "axios";
import dotenv from "dotenv";
import fileUpload from "express-fileupload";
import { getSubtitles } from 'youtube-caption-extractor';
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(fileUpload({
    limits: { fileSize: 10 * 1024 * 1024 },
    useTempFiles: false, 
}));

// --- 1. RESUME PDF UPLOAD (STABLE PDFJS VERSION) ---
app.post("/upload-resume", async (req, res) => {
  try {
    if (!req.files || !req.files.resume) {
      return res.status(400).json({ message: "No file was uploaded." });
    }

    const resumeFile = req.files.resume;
    console.log(`[Backend] Processing PDF: ${resumeFile.name}`);

    // Load the PDF data
    const data = new Uint8Array(resumeFile.data);
    const loadingTask = pdfjs.getDocument({ data });
    const pdf = await loadingTask.promise;
    
    let fullText = "";
    
    // Loop through each page to extract text
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map(item => item.str).join(" ");
      fullText += pageText + "\n";
    }

    if (fullText.trim().length < 5) {
      return res.status(422).json({ message: "PDF is empty or appears to be a scanned image." });
    }

    console.log(`[Backend] Success! Extracted ${fullText.length} characters.`);
    res.json({ 
      message: "Resume Loaded Successfully", 
      transcript: fullText 
    });

  } catch (error) {
    console.error("--- PDF PARSING ERROR ---");
    console.error(error.message); 
    res.status(500).json({ message: "Parsing failed: " + error.message });
  }
});

// --- 2. YOUTUBE TRANSCRIPT LOAD ---
app.post("/load-video", async (req, res) => {
  try {
    const { url } = req.body;
    const videoId = url.includes("v=") ? url.split("v=")[1].split("&")[0] : url.split("/").pop();
    const subtitles = await getSubtitles({ videoID: videoId, lang: 'en' });
    const fullText = subtitles.map(item => item.text).join(" ");
    res.json({ message: "Loaded", transcript: fullText });
  } catch (error) {
    res.status(500).json({ message: "YouTube block or no captions found." });
  }
});

// --- 3. CONTEXTUAL AI ANALYSIS ---
// --- 3. CONTEXTUAL AI ANALYSIS (FIXED URL) ---
// --- 3. CONTEXTUAL AI ANALYSIS (STABLE v1 VERSION) ---
app.post("/ask-video", async (req, res) => {
  try {
    const { question, transcript } = req.body;
    
    // 1. Validation
    if (!transcript) {
      return res.status(400).json({ 
        answer: "I don't have any context yet. Please upload a resume or link a video first!" 
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ 
        answer: "Backend Error: GEMINI_API_KEY is not defined in the .env file." 
      });
    }

    // 2. Prepare the Prompt
    // We limit the transcript to 15,000 characters to stay within free-tier token limits
    const prompt = `
      You are an expert Career Coach and Technical Recruiter.
      Use the provided document context below to answer the user's question.
      If the answer isn't in the context, use your general career expertise to help.

      CONTEXT FROM DOCUMENT:
      ${transcript.substring(0, 15000)}

      USER QUESTION:
      ${question}
    `;

    // 3. API Call to Gemini v1 (Stable)
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=AIzaSyCt-Vv_iG3ObCqmh5V1DwpIYjMmdBoP7bk`;

    console.log(`[AI] Analyzing question: "${question.substring(0, 50)}..."`);

    const response = await axios.post(
      geminiUrl,
      {
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ]
      },
      {
        headers: { "Content-Type": "application/json" }
      }
    );

    // 4. Safe Data Extraction
    const aiAnswer = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!aiAnswer) {
      throw new Error("Gemini API returned an empty response.");
    }

    res.json({ answer: aiAnswer });

  } catch (error) {
    console.error("--- AI ROUTE ERROR ---");
    
    // Log the specific error from Google if available
    if (error.response) {
      console.error("Status:", error.response.status);
      console.error("Error Detail:", JSON.stringify(error.response.data));
    } else {
      console.error("Message:", error.message);
    }

    res.status(500).json({ 
      answer: "AI Error: " + (error.response?.data?.error?.message || "Failed to connect to Gemini API") 
    });
  }
});

app.listen(5000, () => console.log("🚀 Career AI Server running on Port 5000"));