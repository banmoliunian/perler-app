// 文件路径：api/analyze-image.js

export default async function handler(req, res) {
    // 只允许 POST 请求
    if (req.method !== 'POST') {
        return res.status(405).json({ error: '只允许 POST 请求' });
    }

    const { mimeType, base64Raw, aiProvider } = req.body;

    const zhipuKey = process.env.ZHIPU_API_KEY;
    const qwenKey = process.env.QWEN_API_KEY;

    const currentKey = aiProvider === 'zhipu' ? zhipuKey : qwenKey;

    if (!currentKey) {
        return res.status(500).json({ error: `服务器端未配置 ${aiProvider} 的 API Key` });
    }

    const prompt = `你是一个图像分析专家。用户上传了一张带有图例的【拼豆图纸】。请完成以下任务：\n任务：提取图例中的色号与对应的数量\n- 找到图片中用料清单（图例）部分的色号，通常由单个大写字母+数字组成，例如 A1, B12, H7, M15 等。\n- 提取它们对应的需求数量。\n\n请严格按以下格式返回合法的 JSON 对象：\n{"items": [{"id": "A1", "count": 150}, {"id": "H7", "count": 20}]}\n\n严格要求：\n1. 只能返回纯 JSON 文本，绝不能包含任何 markdown 标记 (如 \`\`\`json) 或额外解释。\n2. 色号 ID 必须全部转换为大写。\n3. 如果找不到色号，items 返回 []。`;

    try {
        let url = '';
        let payload = {};

        // 构造大模型请求
        if (aiProvider === 'zhipu') {
            url = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
            payload = {
                model: 'glm-5v-turbo',
                messages: [{ role: 'user', content: [ { type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Raw}` } } ] }]
            };
        } else {
            url = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
            payload = {
                model: 'qwen-vl-max',
                messages: [{ role: 'user', content: [ { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Raw}` } }, { type: 'text', text: prompt } ] }]
            };
        }

        // 后端替前端去请求大模型
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${currentKey}`
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errText = await response.text();
            throw new Error(`大模型服务异常: ${response.status} - ${errText}`);
        }

        const data = await response.json();
        const resultJsonStr = data.choices?.[0]?.message?.content || "[]";

        // 把最纯净的文本结果返回给前端
        return res.status(200).json({ result: resultJsonStr });

    } catch (error) {
        console.error("Vercel Serverless API Error:", error);
        return res.status(500).json({ error: error.message });
    }
}