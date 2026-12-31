require("dotenv").config();

const http = require("http");
const fs = require("fs");
const path = require("path");
const { GoogleGenAI } = require("@google/genai");

const PORT = 3000;
const MODEL = "gemini-3.6-flash";

// ======================================================
// CHECK API KEY
// ======================================================

if (!process.env.GEMINI_API_KEY) {
    console.error("");
    console.error("❌ GEMINI_API_KEY is missing!");
    console.error("Please check your .env file.");
    console.error("");
    process.exit(1);
}

// ======================================================
// GEMINI
// ======================================================

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

// ======================================================
// GEMINI HELPER
// ======================================================

async function askGemini(prompt) {

    try {

        console.log("🤖 Sending request to Gemini...");

        const response = await ai.models.generateContent({
            model: MODEL,
            contents: prompt
        });

        const text = response.text;

        if (!text) {
            throw new Error("Gemini returned an empty response.");
        }

        console.log("✅ Gemini response received.");

        return text;

    } catch (error) {

        console.error("");
        console.error("❌ GEMINI ERROR");
        console.error(error);
        console.error("");

        throw new Error(
            error.message || "Gemini API request failed."
        );
    }
}

// ======================================================
// READ REQUEST BODY
// ======================================================

function readBody(req) {

    return new Promise((resolve, reject) => {

        let body = "";

        req.on("data", chunk => {

            body += chunk.toString();

            if (body.length > 20 * 1024 * 1024) {

                reject(
                    new Error("Request is too large.")
                );

                req.destroy();
            }
        });

        req.on("end", () => {

            try {

                if (!body) {
                    resolve({});
                    return;
                }

                resolve(JSON.parse(body));

            } catch (error) {

                reject(
                    new Error("Invalid JSON request.")
                );
            }
        });

        req.on("error", error => {
            reject(error);
        });
    });
}

// ======================================================
// SEND JSON
// ======================================================

function sendJSON(res, status, data) {

    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
    });

    res.end(JSON.stringify(data));
}

// ======================================================
// CLEAN GEMINI JSON
// ======================================================

function cleanJSON(text) {

    return text
        .replace(/```json/gi, "")
        .replace(/```/g, "")
        .trim();
}

// ======================================================
// SERVER
// ======================================================

const server = http.createServer(async (req, res) => {

    // --------------------------------------------------
    // CORS
    // --------------------------------------------------

    if (req.method === "OPTIONS") {

        res.writeHead(204, {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type"
        });

        res.end();

        return;
    }

    // --------------------------------------------------
    // HOME PAGE
    // --------------------------------------------------

    if (req.method === "GET" && req.url === "/") {

        const filePath =
            path.join(__dirname, "index.html");

        fs.readFile(filePath, "utf8", (error, data) => {

            if (error) {

                console.error(error);

                res.writeHead(500, {
                    "Content-Type": "text/plain"
                });

                res.end(
                    "Could not find index.html"
                );

                return;
            }

            res.writeHead(200, {
                "Content-Type": "text/html; charset=utf-8"
            });

            res.end(data);
        });

        return;
    }

    // --------------------------------------------------
    // HEALTH CHECK
    // --------------------------------------------------

    if (
        req.method === "GET" &&
        req.url === "/api/health"
    ) {

        return sendJSON(res, 200, {
            success: true,
            message: "Study AI server is running",
            model: MODEL
        });
    }

    // --------------------------------------------------
    // ONLY POST API REQUESTS BELOW
    // --------------------------------------------------

    if (req.method !== "POST") {

        res.writeHead(404);
        res.end("Not found");

        return;
    }

    try {

        const data = await readBody(req);

        // ==================================================
        // CHAT
        // ==================================================

        if (req.url === "/api/chat") {

            if (!data.question || !data.question.trim()) {

                return sendJSON(res, 400, {
                    success: false,
                    error: "Question is required."
                });
            }

            const prompt = `
You are Study AI, a helpful educational assistant.

Answer the student's question clearly and accurately.

Use:
- Simple explanations
- Examples when useful
- Step-by-step explanations for technical questions
- Exam-friendly points when appropriate

Student question:

${data.question}
`;

            const answer = await askGemini(prompt);

            return sendJSON(res, 200, {
                success: true,
                answer: answer
            });
        }

        // ==================================================
        // ANALYZE MATERIAL
        // ==================================================

        if (req.url === "/api/analyze") {

            if (!data.text) {

                return sendJSON(res, 400, {
                    success: false,
                    error: "Study material is empty."
                });
            }

            const prompt = `
Analyze the following college study material.

Return ONLY valid JSON.

Use exactly this structure:

{
  "understand": "Simple explanation of the topic",
  "important": "Most important concepts",
  "why": "Why students should study this topic",
  "purpose": "Purpose and practical use",
  "keypoints": "Important exam and revision points"
}

Do not use markdown code fences.

STUDY MATERIAL:

${data.text}
`;

            const response = await askGemini(prompt);

            let result;

            try {

                result =
                    JSON.parse(
                        cleanJSON(response)
                    );

            } catch (error) {

                result = {
                    understand: response,
                    important:
                        "Review the major concepts in the material.",
                    why:
                        "This topic is important for understanding the subject.",
                    purpose:
                        "This topic helps build knowledge and practical understanding.",
                    keypoints:
                        "Review definitions, concepts, examples and applications."
                };
            }

            return sendJSON(res, 200, {
                success: true,
                understand: result.understand || "",
                important: result.important || "",
                why: result.why || "",
                purpose: result.purpose || "",
                keypoints: result.keypoints || ""
            });
        }

        // ==================================================
        // NOTES
        // ==================================================

        if (req.url === "/api/notes") {

            if (!data.text) {

                return sendJSON(res, 400, {
                    success: false,
                    error: "Study material is empty."
                });
            }

            const prompt = `
You are Study AI.

Create detailed but easy-to-understand college study notes.

Use these headings:

1. Topic
2. Overview
3. Important Concepts
4. Definitions
5. Detailed Explanation
6. Examples
7. Applications
8. Key Points
9. Exam Points
10. Quick Revision

Use clear headings and bullet points.

STUDY MATERIAL:

${data.text}
`;

            const notes = await askGemini(prompt);

            return sendJSON(res, 200, {
                success: true,
                notes: notes
            });
        }

        // ==================================================
        // TRANSLATE
        // ==================================================

        if (req.url === "/api/translate") {

            if (!data.text) {

                return sendJSON(res, 400, {
                    success: false,
                    error: "Text is empty."
                });
            }

            const language =
                data.language || "English";

            const prompt = `
Translate the following educational content into ${language}.

Rules:
- Preserve the meaning.
- Preserve headings.
- Preserve important technical terms.
- Do not summarize.
- Do not add unrelated information.
- Return only the translated content.

CONTENT:

${data.text}
`;

            const translation =
                await askGemini(prompt);

            return sendJSON(res, 200, {
                success: true,
                translation: translation
            });
        }

        // ==================================================
        // DIAGRAM
        // ==================================================

        if (req.url === "/api/diagram") {

            if (!data.text) {

                return sendJSON(res, 400, {
                    success: false,
                    error: "Content is empty."
                });
            }

            const prompt = `
Create a simple educational flowchart from this study material.

Return ONLY Mermaid code.

Start with:

graph TD

Rules:
- Create 6 to 12 nodes.
- Use short node labels.
- Connect concepts logically.
- Do not use markdown fences.
- Do not explain anything.
- Avoid special characters that can break Mermaid.

STUDY CONTENT:

${data.text}
`;

            let diagram =
                await askGemini(prompt);

            diagram =
                cleanJSON(diagram);

            if (
                !diagram.startsWith("graph") &&
                !diagram.startsWith("flowchart")
            ) {

                diagram =
`graph TD
A[Main Topic] --> B[Important Concepts]
B --> C[Definitions]
B --> D[Examples]
B --> E[Applications]
E --> F[Conclusion]`;
            }

            return sendJSON(res, 200, {
                success: true,
                diagram: diagram
            });
        }

        // ==================================================
        // QUIZ
        // ==================================================

        if (req.url === "/api/quiz") {

            if (!data.text) {

                return sendJSON(res, 400, {
                    success: false,
                    error: "Study material is empty."
                });
            }

            const prompt = `
Create exactly 10 multiple-choice questions from this college study material.

Return ONLY valid JSON.

Format:

[
  {
    "question": "Question",
    "options": [
      "Option A",
      "Option B",
      "Option C",
      "Option D"
    ],
    "answer": 0
  }
]

Rules:

answer 0 = A
answer 1 = B
answer 2 = C
answer 3 = D

Questions must test understanding.

Do not use markdown.

STUDY MATERIAL:

${data.text}
`;

            const response =
                await askGemini(prompt);

            let quiz;

            try {

                quiz =
                    JSON.parse(
                        cleanJSON(response)
                    );

            } catch (error) {

                console.error(
                    "Quiz JSON error:",
                    response
                );

                return sendJSON(res, 500, {
                    success: false,
                    error:
                        "Gemini returned invalid quiz data. Please try again."
                });
            }

            if (
                !Array.isArray(quiz) ||
                quiz.length === 0
            ) {

                return sendJSON(res, 500, {
                    success: false,
                    error:
                        "No quiz questions were generated."
                });
            }

            return sendJSON(res, 200, {
                success: true,
                quiz: quiz
            });
        }

        // ==================================================
        // UNKNOWN API
        // ==================================================

        return sendJSON(res, 404, {
            success: false,
            error: "API endpoint not found."
        });

    } catch (error) {

        console.error("");
        console.error("=================================");
        console.error("❌ API ERROR");
        console.error(error);
        console.error("=================================");
        console.error("");

        return sendJSON(res, 500, {
            success: false,
            error:
                error.message ||
                "AI request failed."
        });
    }
});

// ======================================================
// START SERVER
// ======================================================

server.listen(PORT, () => {

    console.log("");
    console.log("==========================================");
    console.log("          🧠 STUDY AI");
    console.log("==========================================");
    console.log("");
    console.log("✅ Server running:");
    console.log("   http://localhost:" + PORT);
    console.log("");
    console.log("🤖 Gemini model:");
    console.log("   " + MODEL);
    console.log("");
    console.log("✅ Dashboard");
    console.log("✅ Study Material");
    console.log("✅ PDF Text Extraction");
    console.log("✅ AI Analysis");
    console.log("✅ AI Notes");
    console.log("✅ Quiz");
    console.log("✅ Translator");
    console.log("✅ Diagram");
    console.log("✅ AI Assistant");
    console.log("");
    console.log("==========================================");
    console.log("");
});