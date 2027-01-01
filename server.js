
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

// WORLD TIME
function getWorldTime(timeZone) {
    const now = new Date();

    let zone = "UTC";

    try {
        if (typeof timeZone === "string" && timeZone.length < 100) {
            new Intl.DateTimeFormat("en-US", {
                timeZone
            }).format(now);

            zone = timeZone;
        }
    } catch {
        zone = "UTC";
    }

    const formatter = new Intl.DateTimeFormat("ru-RU", {
        timeZone: zone,
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
        timeZoneName: "long"
    });

    return {
        date: formatter.format(now),
        timeZone: zone,
        timestamp: now.toISOString()
    };
}

app.post("/chat", upload.array("files", 5), async (req, res) => {
    try {
        const message = req.body.message;

        if (!message || !message.trim()) {
            return res.status(400).json({
                error: "Сообщение пустое"
            });
        }

        // WORLD TIME
        const worldTime = getWorldTime(req.body.timeZone);

        // История переписки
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

        history = history.slice(-30).filter(item =>
            item &&
            ["user", "model"].includes(item.role) &&
            typeof item.text === "string"
        );

        const contents = history.map(item => ({
            role: item.role,
            parts: [{ text: item.text }]
        }));

        const parts = [{ text: message }];

        // Обработка вложений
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

            contents,

            config: {
                systemInstruction: `
Ты cheeseAI — дружелюбный ИИ-помощник.

ТЕКУЩАЯ ДАТА И ВРЕМЯ:

Дата и время пользователя: ${worldTime.date}
Часовой пояс: ${worldTime.timeZone}
Точное время UTC: ${worldTime.timestamp}

Правила:
1. Используй эти данные, когда спрашивают дату или время.
2. Правильно называй день недели.
3. Не придумывай дату и время.
4. Учитывай часовой пояс пользователя.
5. Не утверждай, что знаешь время другого города,
   если для него не предоставлен часовой пояс.
6. Если спрашивают сегодняшнюю дату, используй
   предоставленные данные, а не свои старые знания.
`
            }
        });

        res.json({
            reply: response.text,
            worldTime
        });

    } catch (error) {
        console.error("GEMINI ERROR:", error);

        res.status(500).json({
            error: error.message || "Ошибка Gemini"
        });
    }
});

app.get("/", (req, res) => {
    res.send("cheeseAI 2.1 server is running! 🧀");
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log("cheeseAI 2.1 запущен!");
});
