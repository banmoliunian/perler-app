// src/utils/posterExport.js

export const generatePosterNative = async (data) => {
    const W = 1080; 
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    const drawRoundRect = (c, x, y, w, h, r) => { 
        if (c.roundRect) { 
            c.roundRect(x, y, w, h, r);
        } else { 
            c.moveTo(x+r, y); 
            c.arcTo(x+w, y, x+w, y+h, r); 
            c.arcTo(x+w, y+h, x, y+h, r); 
            c.arcTo(x, y+h, x, y, r);
            c.arcTo(x, y, x+w, y, r); 
        } 
    };
    
    const loadImg = (src) => new Promise((resolve, reject) => { 
        const img = new Image(); 
        img.crossOrigin = "anonymous"; 
        img.onload = () => resolve(img); 
        img.onerror = reject; 
        img.src = src; 
    });
    
    const finishedImg = await loadImg(data.finishedImage); 
    const patternImg = await loadImg(data.patternImage);
    const dCtx = document.createElement('canvas').getContext('2d'); 
    let currentY = 1160;
    let tagsHeight = 0;
    
    if (data.tags && data.tags.length > 0) {
        dCtx.font = 'bold 28px sans-serif';
        let tx = 60; let ty = 0;
        data.tags.forEach(tag => { 
            let w = dCtx.measureText(tag).width + 80; 
            if(tx + w > W - 60) { tx = 60; ty += 70; } 
            tx += w + 20; 
        });
        tagsHeight = ty + 70 + 40;
    }
    currentY += tagsHeight;
    
    dCtx.font = '500 36px sans-serif'; 
    const text = data.notes || '完成了一件很棒的作品~'; 
    let lines = 1; let currentLine = "";
    for(let i=0; i<text.length; i++) {
        if (text[i] === '\n') { lines++; currentLine = ""; continue; }
        currentLine += text[i];
        if (dCtx.measureText(currentLine).width > W - 120) { lines++; currentLine = text[i]; }
    }
    let notesHeight = lines * 54 + 60;
    currentY += notesHeight; currentY += 120;
    
    canvas.width = W; canvas.height = currentY;
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); drawRoundRect(ctx, W/2 - 60, 40, 120, 16, 8); ctx.fill();
    ctx.shadowColor = 'rgba(0,0,0,0.08)'; ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 10; ctx.fillStyle = '#ffffff'; ctx.beginPath(); drawRoundRect(ctx, 40, 100, 1000, 1000, 16); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath(); drawRoundRect(ctx, 60, 120, 960, 960, 8); ctx.fill(); ctx.save(); ctx.clip(); 
    
    const imgRatio = finishedImg.width / finishedImg.height;
    let sw, sh, sx, sy;
    if (imgRatio > 1) { 
        sh = finishedImg.height; sw = finishedImg.height;
        sx = (finishedImg.width - sw) / 2; sy = 0; 
    } else { 
        sw = finishedImg.width; sh = finishedImg.width;
        sx = 0; sy = (finishedImg.height - sh) / 2;
    }
    ctx.drawImage(finishedImg, sx, sy, sw, sh, 60, 120, 960, 960); ctx.restore();
  
    ctx.save(); ctx.translate(920, 1000);
    ctx.rotate(6 * Math.PI / 180);
    ctx.shadowColor = 'rgba(0,0,0,0.15)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 10; ctx.fillStyle = '#ffffff'; ctx.beginPath();
    drawRoundRect(ctx, -160, -160, 320, 320, 12); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.fillStyle = '#eef2ff'; ctx.beginPath(); drawRoundRect(ctx, -140, -140, 280, 280, 8);
    ctx.fill();
    
    ctx.globalCompositeOperation = 'multiply'; 
    const pRatio = patternImg.width / patternImg.height; 
    let pdw, pdh, pdx, pdy;
    if (pRatio > 1) { 
        pdw = 280; pdh = 280 / pRatio; pdx = -140;
        pdy = -140 + (280 - pdh)/2; 
    } else { 
        pdh = 280; pdw = 280 * pRatio;
        pdy = -140; pdx = -140 + (280 - pdw)/2;
    }
    ctx.drawImage(patternImg, 0, 0, patternImg.width, patternImg.height, pdx, pdy, pdw, pdh); ctx.restore();
  
    let drawY = 1160;
    if (data.tags && data.tags.length > 0) {
        let tx = 60;
        let ty = drawY; ctx.textBaseline = 'middle';
        data.tags.forEach(tag => {
            ctx.font = 'bold 28px sans-serif'; let tagW = ctx.measureText(tag).width + 80; if(tx + tagW > W - 60) { tx = 60; ty += 70; }
            ctx.fillStyle = '#eef2ff'; ctx.beginPath(); drawRoundRect(ctx, tx, ty, tagW, 48, 24); ctx.fill(); ctx.strokeStyle = '#e0e7ff'; ctx.lineWidth=2; ctx.stroke();
            ctx.fillStyle = '#6366f1'; ctx.fillText('#', tx + 20, ty + 24); ctx.fillStyle = '#4f46e5'; ctx.fillText(tag, tx + 50, ty + 25); tx += tagW + 20;
        });
        drawY = ty + 70 + 40;
    }
  
    ctx.font = '500 36px sans-serif';
    ctx.fillStyle = '#334155'; ctx.textBaseline = 'top'; 
    let noteLines = 0; let cLine = "";
    for(let i=0; i<text.length; i++) {
        if (text[i] === '\n') { 
            ctx.fillText(cLine, 60, drawY + noteLines*54);
            noteLines++; cLine = ""; continue; 
        }
        cLine += text[i];
        if (ctx.measureText(cLine).width > W - 120) { 
            ctx.fillText(cLine.slice(0,-1), 60, drawY + noteLines*54); 
            noteLines++; cLine = text[i];
        }
    }
    if(cLine) { ctx.fillText(cLine, 60, drawY + noteLines*54); noteLines++; }
    
    drawY += noteLines * 54 + 60; drawY += 20; ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 36px sans-serif'; ctx.textBaseline = 'bottom';
    ctx.fillText('✨ 半墨の工作台', 60, drawY); ctx.font = '24px sans-serif';
    ctx.fillText('PERLER BEADS DIARY', 60, drawY + 36);
    ctx.textAlign = 'right'; ctx.font = 'bold 32px monospace';
    ctx.fillText(data.date.replace(/-/g, '.'), W - 60, drawY + 18);
    
    return canvas.toDataURL('image/jpeg', 0.9);
  };