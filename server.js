
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { GoogleGenAI } = require("@google/genai");

const app = express();

app.use(cors());
app.use(express.json({ limit: "25mb" }));

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 20 * 1024 * 1024,
        files: 5
    }
});

app.post("/chat", upload.array("files", 5), async (req, res) => {
    try {
        const message = req.body.message;

        if (!message || !message.trim()) {
            return res.status(400).json({
                error: "Сообщение пустое"
            });
        }

        // Получаем историю переписки
        let history = [];

        if (req.body.history) {
            try {
                history = JSON.parse(req.body.history);
            } catch {
                return res.status(400).json({
                    error: "Ошибка истории переписки"
                });
            }
        }

        if (!Array.isArray(history)) {
            history = [];
        }

        // Оставляем только последние 30 сообщений
        history = history.slice(-30).filter(item =>
            item &&
            ["user", "model"].includes(item.role) &&
            typeof item.text === "string"
        );

        const contents = history.map(item => ({
            role: item.role,
            parts: [{ text: item.text }]
        }));

        // Текущее сообщение
        const parts = [{ text: message }];

        // Обрабатываем вложения
        for (const file of req.files || []) {
            const mime = file.mimetype || "";

            if (mime.startsWith("image/")) {
                parts.push({
                    inlineData: {
                        mimeType: mime,
                        data: file.buffer.toString("base64")
                    }
                });
            } else if (
                mime.startsWith("text/") ||
                /\.(txt|md|csv|json)$/i.test(file.originalname)
            ) {
                parts.push({
                    text:
                        "\nСодержимое файла " +
                        file.originalname +
                        ":\n" +
                        file.buffer.toString("utf8").slice(0, 50000)
                });
            } else {
                parts.push({
                    text:
                        "\nПользователь прикрепил файл: " +
                        file.originalname +
                        ". Тип: " + mime +
                        ". Этот формат пока не обработан."
                });
            }
        }

        contents.push({
            role: "user",
            parts
        });

        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents
        });

        res.json({
            reply: response.text
        });

    } catch (error) {
        console.error("GEMINI ERROR:", error);

        res.status(500).json({
            error: error.message || "Ошибка Gemini"
        });
    }
});

app.get("/", (req, res) => {
    res.send("cheeseAI 2.0 server is running!");
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log("cheeseAI 2.0 запущен!");
});
