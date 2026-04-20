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

    const prompt = `你是一个极其精准的图像分析专家与数据结构化助手。用户会上传一张带有“用料清单（图例）”的【拼豆图纸】。

    任务：请精准提取图片中图例部分的【色号】以及对应的【需求数量】。
    
    请严格按以下格式返回合法的 JSON 对象示例：
    {"items": [{"id": "A1", "count": 150}, {"id": "ZG8", "count": 20}]}
    
    严格要求（攸关系统运行，请绝对遵守）：
    1. 只能返回纯 JSON 文本，绝对不能包含任何 markdown 标记 (如 \`\`\`json) 、思考过程或额外解释文字。
    2. 【色号格式规范化】：
       - 色号通常由“一个或多个大写字母 + 数字”组成（例如 A1, B12, H7, ZG8, M15 等）。
       - 去除前导零：如果图片中的色号数字部分带有前导零（如 H07, A04, ZG08），请务必在提取时自动去掉多余的 0，严格输出为标准格式（如 H7, A4, ZG8）。
       - 提取的色号 ID 必须全部转换为大写字母。
    3. 【数量类型】：提取的对应数量 (count) 必须是整数类型 (Integer)，不能是字符串。
    4. 【防呆纠错】：请仔细结合上下文核对，避免将相近字符（如数字 0 与字母 O，数字 1 与字母 l、I）混淆。
    5. 如果图中完全找不到合法的色号清单，请直接返回 {"items": []}。`;
    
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