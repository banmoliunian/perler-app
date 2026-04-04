import { pipeline, env } from '@huggingface/transformers';

env.remoteHost = self.location.origin + '/hf-proxy'; 
env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = 'https://fastly.jsdelivr.net/npm/@huggingface/transformers/dist/';

// 🚀 防爆拦截器：一旦拿到非法网页，立刻拦截翻译
const originalFetch = env.fetch;
env.fetch = async (url, options) => {
    const res = await originalFetch(url, options);
    if (!res.ok) throw new Error(`网络拒绝访问 (${res.status}): ${url}`);
    
    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('text/html')) {
        throw new Error(`⚠️ 依然被镜像站拦截了，或者 Vite 没重启！请在终端彻底关闭重开！`);
    }
    return res;
};

let segmenter = null;

self.onmessage = async (e) => {
    const { type, imageBase64 } = e.data;

    if (type === 'init' || type === 'process') {
        if (!segmenter) {
            try {
                // 使用最稳定的 briaai/RMBG-1.4 官方底模
                segmenter = await pipeline('image-segmentation', 'briaai/RMBG-1.4', {
                    progress_callback: (info) => self.postMessage({ status: 'progress', info })
                });
                self.postMessage({ status: 'ready' });
            } catch (error) {
                console.error("AI 初始化错误:", error);
                self.postMessage({ status: 'error', error: error.message });
                return;
            }
        }
    }

    if (type === 'process' && imageBase64) {
        try {
            self.postMessage({ status: 'processing' });
            const result = await segmenter(imageBase64);
            const maskRawImage = Array.isArray(result) ? (result[0].mask || result[0]) : (result.mask || result);
            
            const width = maskRawImage.width;
            const height = maskRawImage.height;
            const data = maskRawImage.data;
            const channels = maskRawImage.channels;
            
            const rgbaData = new Uint8ClampedArray(width * height * 4);
            
            if (channels === 1) { 
                for (let i = 0; i < width * height; i++) {
                    rgbaData[i * 4] = 0;
                    rgbaData[i * 4 + 1] = 0;
                    rgbaData[i * 4 + 2] = 0;
                    rgbaData[i * 4 + 3] = data[i];
                }
            } else {
                for (let i = 0; i < data.length; i++) rgbaData[i] = data[i];
            }
            
            const imageData = new ImageData(rgbaData, width, height);
            const canvas = new OffscreenCanvas(width, height);
            const ctx = canvas.getContext('2d');
            ctx.putImageData(imageData, 0, 0);
            
            const blob = await canvas.convertToBlob({ type: 'image/png' });
            const reader = new FileReader();
            reader.onloadend = () => self.postMessage({ status: 'done', maskBase64: reader.result });
            reader.readAsDataURL(blob);

        } catch (error) {
            self.postMessage({ status: 'error', error: error.message });
        }
    }
};