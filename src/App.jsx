import React, { useState, useEffect, useRef } from 'react';
import { Upload, Download, Settings, Image as ImageIcon, Grid3X3, Palette, Wand2, Heart, BookHeart, Camera, Calendar, Trash2, Crop, Eraser, Undo, MousePointer2, Maximize, Minimize, ZoomIn, ZoomOut, AlertCircle, LogOut, KeyRound } from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, addDoc, onSnapshot, deleteDoc, doc } from 'firebase/firestore';

// --- 你专属的 Firebase 真实配置 ---
const firebaseConfig = {
  apiKey: "AIzaSyAlV3mEsqGsaDVHShRlrIx3U2UWNYJr6gI",
  authDomain: "perler-app.firebaseapp.com",
  projectId: "perler-app",
  storageBucket: "perler-app.firebasestorage.app",
  messagingSenderId: "489573026548",
  appId: "1:489573026548:web:47d810980bc7f9d9c82ca1"
};

let app, auth, db;
try {
  // 正确且唯一的初始化方式
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch (e) {
  console.warn('Firebase 初始化失败，请检查网络或配置', e);
}

// 项目固定ID
const appId = 'perler-couples-app';

// 完整的 Mard 拼豆色卡 (情侣专属色卡库)
const MARD_PALETTE = [
  { id: 'A1', name: 'A1', rgb: [250, 245, 205] },
  { id: 'A2', name: 'A2', rgb: [252, 254, 214] },
  { id: 'A3', name: 'A3', rgb: [252, 255, 146] },
  { id: 'A4', name: 'A4', rgb: [247, 236, 92] },
  { id: 'A5', name: 'A5', rgb: [240, 216, 58] },
  { id: 'A6', name: 'A6', rgb: [253, 169, 81] },
  { id: 'A7', name: 'A7', rgb: [250, 140, 79] },
  { id: 'A8', name: 'A8', rgb: [251, 218, 77] },
  { id: 'A9', name: 'A9', rgb: [247, 157, 95] },
  { id: 'A10', name: 'A10', rgb: [244, 126, 56] },
  { id: 'A11', name: 'A11', rgb: [254, 219, 153] },
  { id: 'A12', name: 'A12', rgb: [253, 162, 118] },
  { id: 'A13', name: 'A13', rgb: [254, 198, 103] },
  { id: 'A14', name: 'A14', rgb: [247, 88, 66] },
  { id: 'A15', name: 'A15', rgb: [251, 246, 94] },
  { id: 'A16', name: 'A16', rgb: [254, 255, 151] },
  { id: 'A17', name: 'A17', rgb: [253, 225, 115] },
  { id: 'A18', name: 'A18', rgb: [252, 191, 128] },
  { id: 'A19', name: 'A19', rgb: [253, 126, 119] },
  { id: 'A20', name: 'A20', rgb: [249, 214, 102] },
  { id: 'A21', name: 'A21', rgb: [250, 227, 147] },
  { id: 'A22', name: 'A22', rgb: [237, 248, 120] },
  { id: 'A23', name: 'A23', rgb: [228, 200, 186] },
  { id: 'A24', name: 'A24', rgb: [243, 246, 169] },
  { id: 'A25', name: 'A25', rgb: [253, 247, 133] },
  { id: 'A26', name: 'A26', rgb: [255, 199, 52] },
  { id: 'B1', name: 'B1', rgb: [223, 241, 59] },
  { id: 'B2', name: 'B2', rgb: [100, 243, 67] },
  { id: 'B3', name: 'B3', rgb: [161, 245, 134] },
  { id: 'B4', name: 'B4', rgb: [95, 223, 52] },
  { id: 'B5', name: 'B5', rgb: [57, 225, 88] },
  { id: 'B6', name: 'B6', rgb: [100, 224, 164] },
  { id: 'B7', name: 'B7', rgb: [62, 174, 124] },
  { id: 'B8', name: 'B8', rgb: [29, 155, 84] },
  { id: 'B9', name: 'B9', rgb: [42, 80, 55] },
  { id: 'B10', name: 'B10', rgb: [154, 209, 186] },
  { id: 'B11', name: 'B11', rgb: [98, 112, 50] },
  { id: 'B12', name: 'B12', rgb: [26, 110, 61] },
  { id: 'B13', name: 'B13', rgb: [200, 232, 125] },
  { id: 'B14', name: 'B14', rgb: [171, 232, 79] },
  { id: 'B15', name: 'B15', rgb: [48, 83, 53] },
  { id: 'B16', name: 'B16', rgb: [192, 237, 156] },
  { id: 'B17', name: 'B17', rgb: [158, 179, 62] },
  { id: 'B18', name: 'B18', rgb: [230, 237, 79] },
  { id: 'B19', name: 'B19', rgb: [38, 183, 142] },
  { id: 'B20', name: 'B20', rgb: [203, 236, 207] },
  { id: 'B21', name: 'B21', rgb: [24, 97, 106] },
  { id: 'B22', name: 'B22', rgb: [10, 66, 65] },
  { id: 'B23', name: 'B23', rgb: [52, 59, 26] },
  { id: 'B24', name: 'B24', rgb: [232, 250, 166] },
  { id: 'B25', name: 'B25', rgb: [78, 132, 109] },
  { id: 'B26', name: 'B26', rgb: [144, 124, 53] },
  { id: 'B27', name: 'B27', rgb: [208, 224, 175] },
  { id: 'B28', name: 'B28', rgb: [158, 229, 187] },
  { id: 'B29', name: 'B29', rgb: [198, 223, 95] },
  { id: 'B30', name: 'B30', rgb: [227, 251, 177] },
  { id: 'B31', name: 'B31', rgb: [180, 230, 145] },
  { id: 'B32', name: 'B32', rgb: [146, 173, 96] },
  { id: 'C1', name: 'C1', rgb: [240, 254, 228] },
  { id: 'C2', name: 'C2', rgb: [171, 248, 254] },
  { id: 'C3', name: 'C3', rgb: [162, 224, 247] },
  { id: 'C4', name: 'C4', rgb: [68, 205, 251] },
  { id: 'C5', name: 'C5', rgb: [6, 170, 223] },
  { id: 'C6', name: 'C6', rgb: [84, 167, 233] },
  { id: 'C7', name: 'C7', rgb: [57, 119, 202] },
  { id: 'C8', name: 'C8', rgb: [15, 82, 189] },
  { id: 'C9', name: 'C9', rgb: [51, 73, 195] },
  { id: 'C10', name: 'C10', rgb: [60, 188, 227] },
  { id: 'C11', name: 'C11', rgb: [42, 222, 211] },
  { id: 'C12', name: 'C12', rgb: [30, 51, 78] },
  { id: 'C13', name: 'C13', rgb: [205, 231, 254] },
  { id: 'C14', name: 'C14', rgb: [213, 252, 247] },
  { id: 'C15', name: 'C15', rgb: [33, 197, 196] },
  { id: 'C16', name: 'C16', rgb: [24, 88, 162] },
  { id: 'C17', name: 'C17', rgb: [2, 209, 243] },
  { id: 'C18', name: 'C18', rgb: [33, 50, 68] },
  { id: 'C19', name: 'C19', rgb: [24, 134, 157] },
  { id: 'C20', name: 'C20', rgb: [26, 112, 169] },
  { id: 'C21', name: 'C21', rgb: [188, 221, 252] },
  { id: 'C22', name: 'C22', rgb: [107, 177, 187] },
  { id: 'C23', name: 'C23', rgb: [200, 226, 253] },
  { id: 'C24', name: 'C24', rgb: [126, 197, 249] },
  { id: 'C25', name: 'C25', rgb: [169, 232, 224] },
  { id: 'C26', name: 'C26', rgb: [66, 173, 207] },
  { id: 'C27', name: 'C27', rgb: [208, 222, 249] },
  { id: 'C28', name: 'C28', rgb: [189, 206, 232] },
  { id: 'C29', name: 'C29', rgb: [54, 74, 137] },
  { id: 'D1', name: 'D1', rgb: [172, 183, 239] },
  { id: 'D2', name: 'D2', rgb: [134, 141, 211] },
  { id: 'D3', name: 'D3', rgb: [53, 84, 175] },
  { id: 'D4', name: 'D4', rgb: [22, 45, 123] },
  { id: 'D5', name: 'D5', rgb: [179, 78, 198] },
  { id: 'D6', name: 'D6', rgb: [179, 123, 220] },
  { id: 'D7', name: 'D7', rgb: [135, 88, 169] },
  { id: 'D8', name: 'D8', rgb: [227, 210, 254] },
  { id: 'D9', name: 'D9', rgb: [213, 185, 244] },
  { id: 'D10', name: 'D10', rgb: [48, 26, 73] },
  { id: 'D11', name: 'D11', rgb: [190, 185, 226] },
  { id: 'D12', name: 'D12', rgb: [220, 153, 206] },
  { id: 'D13', name: 'D13', rgb: [181, 3, 141] },
  { id: 'D14', name: 'D14', rgb: [134, 41, 147] },
  { id: 'D15', name: 'D15', rgb: [47, 31, 140] },
  { id: 'D16', name: 'D16', rgb: [226, 228, 240] },
  { id: 'D17', name: 'D17', rgb: [199, 211, 249] },
  { id: 'D18', name: 'D18', rgb: [154, 100, 184] },
  { id: 'D19', name: 'D19', rgb: [216, 194, 217] },
  { id: 'D20', name: 'D20', rgb: [154, 53, 173] },
  { id: 'D21', name: 'D21', rgb: [148, 5, 149] },
  { id: 'D22', name: 'D22', rgb: [56, 56, 154] },
  { id: 'D23', name: 'D23', rgb: [234, 219, 248] },
  { id: 'D24', name: 'D24', rgb: [118, 138, 225] },
  { id: 'D25', name: 'D25', rgb: [73, 80, 194] },
  { id: 'D26', name: 'D26', rgb: [214, 198, 235] },
  { id: 'E1', name: 'E1', rgb: [246, 212, 203] },
  { id: 'E2', name: 'E2', rgb: [252, 193, 221] },
  { id: 'E3', name: 'E3', rgb: [246, 189, 232] },
  { id: 'E4', name: 'E4', rgb: [232, 100, 158] },
  { id: 'E5', name: 'E5', rgb: [240, 86, 159] },
  { id: 'E6', name: 'E6', rgb: [235, 65, 114] },
  { id: 'E7', name: 'E7', rgb: [197, 54, 116] },
  { id: 'E8', name: 'E8', rgb: [253, 219, 233] },
  { id: 'E9', name: 'E9', rgb: [227, 118, 199] },
  { id: 'E10', name: 'E10', rgb: [209, 59, 149] },
  { id: 'E11', name: 'E11', rgb: [247, 218, 212] },
  { id: 'E12', name: 'E12', rgb: [246, 147, 191] },
  { id: 'E13', name: 'E13', rgb: [181, 2, 106] },
  { id: 'E14', name: 'E14', rgb: [250, 212, 191] },
  { id: 'E15', name: 'E15', rgb: [245, 201, 202] },
  { id: 'E16', name: 'E16', rgb: [251, 244, 236] },
  { id: 'E17', name: 'E17', rgb: [247, 227, 236] },
  { id: 'E18', name: 'E18', rgb: [249, 200, 219] },
  { id: 'E19', name: 'E19', rgb: [246, 187, 209] },
  { id: 'E20', name: 'E20', rgb: [215, 198, 206] },
  { id: 'E21', name: 'E21', rgb: [192, 157, 164] },
  { id: 'E22', name: 'E22', rgb: [179, 140, 159] },
  { id: 'E23', name: 'E23', rgb: [147, 125, 138] },
  { id: 'E24', name: 'E24', rgb: [222, 190, 229] },
  { id: 'F1', name: 'F1', rgb: [254, 147, 129] },
  { id: 'F2', name: 'F2', rgb: [246, 61, 75] },
  { id: 'F3', name: 'F3', rgb: [238, 78, 62] },
  { id: 'F4', name: 'F4', rgb: [251, 42, 64] },
  { id: 'F5', name: 'F5', rgb: [225, 3, 40] },
  { id: 'F6', name: 'F6', rgb: [145, 54, 53] },
  { id: 'F7', name: 'F7', rgb: [145, 25, 50] },
  { id: 'F8', name: 'F8', rgb: [187, 1, 38] },
  { id: 'F9', name: 'F9', rgb: [224, 103, 122] },
  { id: 'F10', name: 'F10', rgb: [135, 70, 40] },
  { id: 'F11', name: 'F11', rgb: [89, 35, 35] },
  { id: 'F12', name: 'F12', rgb: [243, 83, 107] },
  { id: 'F13', name: 'F13', rgb: [244, 92, 69] },
  { id: 'F14', name: 'F14', rgb: [252, 173, 178] },
  { id: 'F15', name: 'F15', rgb: [213, 5, 39] },
  { id: 'F16', name: 'F16', rgb: [248, 192, 169] },
  { id: 'F17', name: 'F17', rgb: [232, 155, 125] },
  { id: 'F18', name: 'F18', rgb: [208, 127, 74] },
  { id: 'F19', name: 'F19', rgb: [190, 69, 74] },
  { id: 'F20', name: 'F20', rgb: [198, 148, 149] },
  { id: 'F21', name: 'F21', rgb: [242, 184, 198] },
  { id: 'F22', name: 'F22', rgb: [247, 195, 208] },
  { id: 'F23', name: 'F23', rgb: [237, 128, 108] },
  { id: 'F24', name: 'F24', rgb: [224, 157, 175] },
  { id: 'F25', name: 'F25', rgb: [232, 72, 84] },
  { id: 'G1', name: 'G1', rgb: [255, 228, 211] },
  { id: 'G2', name: 'G2', rgb: [252, 198, 172] },
  { id: 'G3', name: 'G3', rgb: [241, 196, 165] },
  { id: 'G4', name: 'G4', rgb: [220, 179, 135] },
  { id: 'G5', name: 'G5', rgb: [231, 179, 78] },
  { id: 'G6', name: 'G6', rgb: [227, 160, 20] },
  { id: 'G7', name: 'G7', rgb: [152, 92, 58] },
  { id: 'G8', name: 'G8', rgb: [113, 61, 47] },
  { id: 'G9', name: 'G9', rgb: [228, 182, 133] },
  { id: 'G10', name: 'G10', rgb: [218, 140, 66] },
  { id: 'G11', name: 'G11', rgb: [218, 200, 152] },
  { id: 'G12', name: 'G12', rgb: [254, 201, 147] },
  { id: 'G13', name: 'G13', rgb: [178, 113, 75] },
  { id: 'G14', name: 'G14', rgb: [139, 104, 76] },
  { id: 'G15', name: 'G15', rgb: [246, 248, 227] },
  { id: 'G16', name: 'G16', rgb: [242, 216, 193] },
  { id: 'G17', name: 'G17', rgb: [119, 84, 78] },
  { id: 'G18', name: 'G18', rgb: [255, 227, 213] },
  { id: 'G19', name: 'G19', rgb: [221, 125, 65] },
  { id: 'G20', name: 'G20', rgb: [165, 69, 47] },
  { id: 'G21', name: 'G21', rgb: [179, 133, 97] },
  { id: 'H1', name: 'H1', rgb: [255, 255, 255] },
  { id: 'H2', name: 'H2', rgb: [251, 251, 251] },
  { id: 'H3', name: 'H3', rgb: [180, 180, 180] },
  { id: 'H4', name: 'H4', rgb: [135, 135, 135] },
  { id: 'H5', name: 'H5', rgb: [70, 70, 72] },
  { id: 'H6', name: 'H6', rgb: [44, 44, 44] },
  { id: 'H7', name: 'H7', rgb: [1, 1, 1] },
  { id: 'H8', name: 'H8', rgb: [231, 214, 220] },
  { id: 'H9', name: 'H9', rgb: [239, 237, 238] },
  { id: 'H10', name: 'H10', rgb: [235, 235, 235] },
  { id: 'H11', name: 'H11', rgb: [205, 205, 205] },
  { id: 'H12', name: 'H12', rgb: [253, 246, 238] },
  { id: 'H13', name: 'H13', rgb: [244, 237, 241] },
  { id: 'H14', name: 'H14', rgb: [206, 215, 212] },
  { id: 'H15', name: 'H15', rgb: [154, 166, 166] },
  { id: 'H16', name: 'H16', rgb: [27, 18, 19] },
  { id: 'H17', name: 'H17', rgb: [240, 238, 239] },
  { id: 'H18', name: 'H18', rgb: [252, 255, 246] },
  { id: 'H19', name: 'H19', rgb: [242, 238, 229] },
  { id: 'H20', name: 'H20', rgb: [150, 160, 159] },
  { id: 'H21', name: 'H21', rgb: [248, 251, 230] },
  { id: 'H22', name: 'H22', rgb: [202, 202, 210] },
  { id: 'H23', name: 'H23', rgb: [155, 156, 148] },
  { id: 'M1', name: 'M1', rgb: [187, 198, 182] },
  { id: 'M2', name: 'M2', rgb: [144, 153, 148] },
  { id: 'M3', name: 'M3', rgb: [105, 126, 129] },
  { id: 'M4', name: 'M4', rgb: [224, 212, 188] },
  { id: 'M5', name: 'M5', rgb: [209, 204, 175] },
  { id: 'M6', name: 'M6', rgb: [176, 170, 134] },
  { id: 'M7', name: 'M7', rgb: [176, 167, 150] },
  { id: 'M8', name: 'M8', rgb: [174, 128, 130] },
  { id: 'M9', name: 'M9', rgb: [166, 136, 98] },
  { id: 'M10', name: 'M10', rgb: [196, 179, 187] },
  { id: 'M11', name: 'M11', rgb: [157, 118, 147] },
  { id: 'M12', name: 'M12', rgb: [100, 75, 81] },
  { id: 'M13', name: 'M13', rgb: [199, 146, 102] },
  { id: 'M14', name: 'M14', rgb: [194, 117, 99] },
  { id: 'M15', name: 'M15', rgb: [116, 125, 122] }
];

// 内置轻量级主题色提取算法
const getDominantColors = (img, maxColors) => {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const maxDim = 100; 
  const ratio = Math.min(maxDim / img.width, maxDim / img.height);
  const w = Math.round(img.width * ratio) || 1;
  const h = Math.round(img.height * ratio) || 1;
  
  canvas.width = w;
  canvas.height = h;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const colorMap = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    
    if (a < 50) continue; 

    const binR = Math.floor(r / 16) * 16;
    const binG = Math.floor(g / 16) * 16;
    const binB = Math.floor(b / 16) * 16;
    const key = `${binR},${binG},${binB}`;
    
    if (!colorMap.has(key)) {
      colorMap.set(key, { r, g, b, count: 1 });
    } else {
      const val = colorMap.get(key);
      val.r += r;
      val.g += g;
      val.b += b;
      val.count++;
    }
  }

  return Array.from(colorMap.values())
    .sort((a, b) => b.count - a.count)
    .map(val => [
      Math.round(val.r / val.count),
      Math.round(val.g / val.count),
      Math.round(val.b / val.count)
    ])
    .slice(0, maxColors);
};

// 内置的图片可视化裁剪组件
const ImageCropper = ({ src, onCrop, onCancel }) => {
  const [crop, setCrop] = useState({ x: 0, y: 0, width: 100, height: 100 });
  const containerRef = useRef(null);
  const imgRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPt, setStartPt] = useState({ x: 0, y: 0 });

  const getPointerPos = (e) => {
    const rect = containerRef.current.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100
    };
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    try { e.target.setPointerCapture(e.pointerId); } catch(err){}
    const pos = getPointerPos(e);
    setStartPt(pos);
    setCrop({ x: pos.x, y: pos.y, width: 0, height: 0 });
    setIsDrawing(true);
  };

  const handlePointerMove = (e) => {
    if (!isDrawing) return;
    e.preventDefault();
    const pos = getPointerPos(e);
    const x = Math.min(startPt.x, pos.x);
    const y = Math.min(startPt.y, pos.y);
    const width = Math.abs(pos.x - startPt.x);
    const height = Math.abs(pos.y - startPt.y);

    setCrop({
      x: Math.max(0, Math.min(x, 100)),
      y: Math.max(0, Math.min(y, 100)),
      width: Math.min(width, 100 - x),
      height: Math.min(height, 100 - y)
    });
  };

  const handlePointerUp = (e) => {
    if (!isDrawing) return;
    try { e.target.releasePointerCapture(e.pointerId); } catch(err){}
    setIsDrawing(false);
    if (crop.width < 2 || crop.height < 2) {
      setCrop({ x: 0, y: 0, width: 100, height: 100 });
    }
  };

  const handleConfirm = () => {
    const img = imgRef.current;
    if (!img) return;

    let finalCrop = { ...crop };
    if (finalCrop.width < 1 || finalCrop.height < 1) {
      finalCrop = { x: 0, y: 0, width: 100, height: 100 };
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    const sx = (finalCrop.x / 100) * img.naturalWidth;
    const sy = (finalCrop.y / 100) * img.naturalHeight;
    const sWidth = (finalCrop.width / 100) * img.naturalWidth;
    const sHeight = (finalCrop.height / 100) * img.naturalHeight;

    if (sWidth <= 0 || sHeight <= 0) return;

    canvas.width = sWidth;
    canvas.height = sHeight;
    ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, sWidth, sHeight);

    onCrop(canvas.toDataURL('image/png'));
  };

  return (
    <div className="fixed inset-0 z-[200] bg-black/90 flex flex-col items-center justify-center p-4 backdrop-blur-sm">
      <div className="text-white mb-6 text-center">
        <h3 className="text-2xl font-bold mb-2 flex items-center justify-center"><Crop className="w-6 h-6 mr-2"/> 裁剪不需要的边缘</h3>
        <p className="text-sm text-gray-300">请在下方图片上直接<span className="text-rose-400 font-bold">按住并拖拽</span>出一个想要保留的框。<br/>（如不需要裁剪，直接点击确认即可）</p>
      </div>

      <div
        ref={containerRef}
        className="relative inline-block touch-none select-none max-w-[90vw] max-h-[60vh] shadow-2xl cursor-crosshair rounded-lg overflow-hidden"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <img ref={imgRef} src={src} className="block w-auto h-auto max-w-[90vw] max-h-[60vh] opacity-30 pointer-events-none" draggable={false} />
        <img src={src} className="absolute inset-0 block w-auto h-auto max-w-[90vw] max-h-[60vh] pointer-events-none" draggable={false}
             style={{ clipPath: `polygon(${crop.x}% ${crop.y}%, ${crop.x + crop.width}% ${crop.y}%, ${crop.x + crop.width}% ${crop.y + crop.height}%, ${crop.x}% ${crop.y + crop.height}%)` }} />
        
        <div className="absolute border-[3px] border-white pointer-events-none shadow-[0_0_0_1px_rgba(244,63,94,0.5)] flex items-center justify-center"
             style={{ left: `${crop.x}%`, top: `${crop.y}%`, width: `${crop.width}%`, height: `${crop.height}%` }}>
           <div className="absolute top-0 left-0 w-3 h-3 bg-rose-500 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white" />
           <div className="absolute top-0 right-0 w-3 h-3 bg-rose-500 translate-x-1/2 -translate-y-1/2 rounded-full border border-white" />
           <div className="absolute bottom-0 left-0 w-3 h-3 bg-rose-500 -translate-x-1/2 translate-y-1/2 rounded-full border border-white" />
           <div className="absolute bottom-0 right-0 w-3 h-3 bg-rose-500 translate-x-1/2 translate-y-1/2 rounded-full border border-white" />
           {crop.width > 10 && crop.height > 10 && (
               <Grid3X3 className="text-white/40 w-full h-full p-2 pointer-events-none" />
           )}
        </div>
      </div>

      <div className="mt-8 flex gap-4">
        <button onClick={onCancel} className="px-6 py-2.5 rounded-xl bg-gray-800 text-gray-300 hover:bg-gray-700 font-medium transition-colors">取消</button>
        <button onClick={handleConfirm} className="px-8 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 text-white hover:from-rose-600 hover:to-pink-600 font-bold shadow-lg shadow-rose-500/30 transition-all">确认使用</button>
      </div>
    </div>
  );
};

export default function App() {
  // 全局及鉴权状态
  const [roomKey, setRoomKey] = useState(() => localStorage.getItem('perler-room-key'));
  const [accountName, setAccountName] = useState(() => localStorage.getItem('perler-account-name'));
  const [firebaseUser, setFirebaseUser] = useState(null);
  
  const [activeTab, setActiveTab] = useState('generator');
  const [toastMsg, setToastMsg] = useState(null); 
  
  // 生成器状态
  const [rawImageSrc, setRawImageSrc] = useState(null);
  const [isCropping, setIsCropping] = useState(false);  
  const [imageSrc, setImageSrc] = useState(null);       
  const [beadWidth, setBeadWidth] = useState(40); 
  const [showGrid, setShowGrid] = useState(true);
  const [showBeadId, setShowBeadId] = useState(true);   
  const [useColorThief, setUseColorThief] = useState(true); 
  const [maxColors, setMaxColors] = useState(20); 
  const [autoRemoveBg, setAutoRemoveBg] = useState(true); 
  const [isProcessing, setIsProcessing] = useState(false);
  const [beadStats, setBeadStats] = useState({ width: 0, height: 0, total: 0 });
  const [colorStats, setColorStats] = useState([]); 

  // 画布交互状态
  const [patternGrid, setPatternGrid] = useState(null);
  const [history, setHistory] = useState([]);
  const [editTool, setEditTool] = useState(null); 
  const [magicTarget, setMagicTarget] = useState(null); 
  const [isFullscreen, setIsFullscreen] = useState(false); 
  
  const [zoomValue, setZoomValue] = useState('fit'); 
  const [canvasPhysicalSize, setCanvasPhysicalSize] = useState({ w: 0, h: 0 });

  const isDrawingRef = useRef(false);
  const currentActionGridRef = useRef(null);
  
  const canvasRef = useRef(null);
  const originalImageRef = useRef(null);

  // 日记状态
  const [journalEntries, setJournalEntries] = useState(() => {
    try {
      const saved = localStorage.getItem('perler-couples-journal');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });
  const [draftPattern, setDraftPattern] = useState(null);
  const [formFinishedImg, setFormFinishedImg] = useState(null);
  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [formNotes, setFormNotes] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // --- 初始化 Firebase Auth ---
  useEffect(() => {
    if (!auth) return;
    const initAuth = async () => {
      try {
        // 环境中如果有预配 token 则优先使用
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (e) {
        console.error("Auth init error", e);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setFirebaseUser);
    return () => unsubscribe();
  }, []);

  // --- 实时监听云端数据库同步 ---
  useEffect(() => {
    if (!firebaseUser || !roomKey || !db) return;
    
    const q = collection(db, 'artifacts', appId, 'public', 'data', 'perler_journals');
    const unsubscribe = onSnapshot(q, (snapshot) => {
        const allDocs = snapshot.docs.map(d => ({id: d.id, ...d.data()}));
        // 内存中过滤出当前房间(情侣)的专属记录
        const myDocs = allDocs.filter(d => d.roomKey === roomKey);
        myDocs.sort((a,b) => b.createdAt - a.createdAt);
        setJournalEntries(myDocs);
    }, (error) => {
        console.error("Firestore sync error", error);
        showToast("?? 同步云端数据失败");
    });
    return () => unsubscribe();
  }, [firebaseUser, roomKey]);

  // --- 离线本地降级保存防丢 ---
  useEffect(() => {
    if (!db) {
      try {
        localStorage.setItem('perler-couples-journal', JSON.stringify(journalEntries));
      } catch (e) {
        console.error("Storage Error:", e);
        showToast("?? 本地存储空间已满！请先删除几条旧的日记记录。");
      }
    }
  }, [journalEntries]);

  // 监听 Esc 键退出全屏
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isFullscreen) setIsFullscreen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  // --- 用户认证退出 ---
  const handleLogout = () => {
    localStorage.removeItem('perler-room-key');
    localStorage.removeItem('perler-account-name');
    setRoomKey(null);
    setAccountName(null);
    setJournalEntries([]); // 清空内存数据，防止串号
    showToast("已安全退出你们的专属空间");
  };

  // --- 图纸生成及画布逻辑保持不变 ---
  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setRawImageSrc(event.target.result);
        setIsCropping(true);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCropComplete = (croppedDataUrl) => {
    const img = new Image();
    img.onload = () => {
      originalImageRef.current = img;
      setImageSrc(croppedDataUrl);
      setIsCropping(false);
    };
    img.src = croppedDataUrl;
  };

  const findClosestColor = (r, g, b, currentPalette) => {
    let minDistance = Infinity;
    let closest = currentPalette[0];
    for (let color of currentPalette) {
      const dist = Math.sqrt(Math.pow(r - color.rgb[0], 2) + Math.pow(g - color.rgb[1], 2) + Math.pow(b - color.rgb[2], 2));
      if (dist < minDistance) {
        minDistance = dist;
        closest = color;
      }
    }
    return closest; 
  };

  const generatePattern = () => {
    if (!originalImageRef.current || activeTab !== 'generator') return;
    setIsProcessing(true);
    const img = originalImageRef.current;
    
    const ratio = img.height / img.width;
    const beadHeight = Math.round(beadWidth * ratio);
    
    const offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = beadWidth;
    offscreenCanvas.height = beadHeight;
    const offscreenCtx = offscreenCanvas.getContext('2d');
    
    offscreenCtx.imageSmoothingEnabled = false;
    offscreenCtx.drawImage(img, 0, 0, beadWidth, beadHeight);

    if (autoRemoveBg) {
      const imageDataTemp = offscreenCtx.getImageData(0, 0, beadWidth, beadHeight);
      const dataTemp = imageDataTemp.data;
      const bgR = dataTemp[0], bgG = dataTemp[1], bgB = dataTemp[2], bgA = dataTemp[3];

      if (bgA >= 50) {
        const tolerance = 40; 
        const stack = [0, 0, beadWidth-1, 0, 0, beadHeight-1, beadWidth-1, beadHeight-1];
        while(stack.length > 0) {
            const y = stack.pop();
            const x = stack.pop();
            const i = (y * beadWidth + x) * 4;
            if (dataTemp[i+3] === 0) continue; 
            if (Math.abs(dataTemp[i] - bgR) <= tolerance &&
                Math.abs(dataTemp[i+1] - bgG) <= tolerance &&
                Math.abs(dataTemp[i+2] - bgB) <= tolerance) {
                dataTemp[i+3] = 0; 
                if (x + 1 < beadWidth) stack.push(x + 1, y);
                if (x - 1 >= 0) stack.push(x - 1, y);
                if (y + 1 < beadHeight) stack.push(x, y + 1);
                if (y - 1 >= 0) stack.push(x, y - 1);
            }
        }
        offscreenCtx.putImageData(imageDataTemp, 0, 0);
      }
    }
    
    const imageData = offscreenCtx.getImageData(0, 0, beadWidth, beadHeight);
    const pixels = imageData.data;
    let activePalette = MARD_PALETTE; 

    try {
      if (useColorThief) {
        const dominantColors = getDominantColors(img, maxColors); 
        const mappedBeads = dominantColors.map(color => findClosestColor(color[0], color[1], color[2], activePalette));
        const uniqueMap = new Map();
        mappedBeads.forEach(bead => {
          if (!uniqueMap.has(bead.id)) uniqueMap.set(bead.id, bead);
        });
        if (uniqueMap.size > 0) activePalette = Array.from(uniqueMap.values());
      }
    } catch (e) {
      console.warn("主题色提取失败，回退到全局色卡", e);
    }

    const newGrid = [];
    for (let y = 0; y < beadHeight; y++) {
      const row = [];
      for (let x = 0; x < beadWidth; x++) {
        const i = (y * beadWidth + x) * 4;
        let r = pixels[i]; let g = pixels[i + 1]; let b = pixels[i + 2]; const a = pixels[i + 3];
        if (a < 50) {
          row.push(null);
          continue;
        }
        const closestColor = findClosestColor(r, g, b, activePalette);
        row.push(closestColor);
      }
      newGrid.push(row);
    }

    setPatternGrid(newGrid);
    setHistory([newGrid]);
    setEditTool(null); 
    setZoomValue('fit'); 
    setIsProcessing(false);
  };

  const drawCanvas = () => {
    if (!patternGrid || !canvasRef.current || activeTab !== 'generator') return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    
    const beadHeight = patternGrid.length;
    if(beadHeight === 0) return;
    const beadWidth = patternGrid[0].length;

    const colorUsage = {};
    let totalBeads = 0;
    patternGrid.forEach(row => {
        row.forEach(color => {
            if (color) {
                if (!colorUsage[color.id]) colorUsage[color.id] = { ...color, count: 0 };
                colorUsage[color.id].count += 1;
                totalBeads++;
            }
        });
    });
    const colorStatsArray = Object.values(colorUsage).sort((a, b) => b.count - a.count);
    setColorStats(colorStatsArray);
    setBeadStats({ width: beadWidth, height: beadHeight, total: totalBeads });

    const cellSize = 24; 
    const axisOffset = 30; 
    const gridW = beadWidth * cellSize;
    const gridH = beadHeight * cellSize;

    const legendItemW = 75;
    const legendItemH = 80;
    const legendPaddingTop = 40;
    const legendPaddingBottom = 40;

    const canvasW = Math.max(gridW + axisOffset + 40, 800);
    const legendCols = Math.floor((canvasW - 40) / legendItemW);
    const legendRows = Math.ceil(colorStatsArray.length / legendCols) || 0;
    const canvasH = axisOffset + gridH + legendRows * legendItemH + legendPaddingTop + legendPaddingBottom;

    canvas.width = canvasW;
    canvas.height = canvasH;
    setCanvasPhysicalSize({ w: canvasW, h: canvasH });

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 11px Arial';

    for (let y = 0; y < beadHeight; y++) {
      for (let x = 0; x < beadWidth; x++) {
        const color = patternGrid[y][x];
        if (!color) continue;
        const px = axisOffset + x * cellSize;
        const py = axisOffset + y * cellSize;
        ctx.fillStyle = `rgb(${color.rgb.join(',')})`;
        ctx.fillRect(px, py, cellSize, cellSize);
        
        if (showBeadId) {
          const luma = 0.299 * color.rgb[0] + 0.587 * color.rgb[1] + 0.114 * color.rgb[2];
          ctx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
          ctx.fillText(color.id, px + cellSize / 2, py + cellSize / 2);
        }
      }
    }

    if (showGrid) {
      ctx.font = '10px Arial';
      for (let x = 0; x <= beadWidth; x++) {
        const px = axisOffset + x * cellSize;
        ctx.beginPath();
        ctx.moveTo(px, axisOffset);
        ctx.lineTo(px, axisOffset + gridH);
        
        if (x % 10 === 0) {
            ctx.setLineDash([]);
            ctx.strokeStyle = 'rgba(40, 40, 200, 0.9)'; 
            ctx.lineWidth = 1.5;
        } else if (x % 5 === 0) {
            ctx.setLineDash([4, 4]); 
            ctx.strokeStyle = 'rgba(40, 40, 200, 0.7)'; 
            ctx.lineWidth = 1.2;
        } else {
            ctx.setLineDash([]);
            ctx.strokeStyle = 'rgba(0,0,0,0.1)'; 
            ctx.lineWidth = 0.5;
        }
        
        ctx.stroke();
        ctx.setLineDash([]); 
        
        if (x < beadWidth) {
          ctx.fillStyle = '#666666';
          ctx.fillText(x + 1, px + cellSize / 2, axisOffset - 10);
        }
      }
      
      for (let y = 0; y <= beadHeight; y++) {
        const py = axisOffset + y * cellSize;
        ctx.beginPath();
        ctx.moveTo(axisOffset, py);
        ctx.lineTo(axisOffset + gridW, py);
        
        if (y % 10 === 0) {
            ctx.setLineDash([]);
            ctx.strokeStyle = 'rgba(40, 40, 200, 0.9)'; 
            ctx.lineWidth = 1.5;
        } else if (y % 5 === 0) {
            ctx.setLineDash([4, 4]); 
            ctx.strokeStyle = 'rgba(40, 40, 200, 0.7)'; 
            ctx.lineWidth = 1.2;
        } else {
            ctx.setLineDash([]);
            ctx.strokeStyle = 'rgba(0,0,0,0.1)'; 
            ctx.lineWidth = 0.5;
        }
        
        ctx.stroke();
        ctx.setLineDash([]); 
        
        if (y < beadHeight) {
          ctx.fillStyle = '#666666';
          ctx.fillText(y + 1, axisOffset - 15, py + cellSize / 2);
        }
      }
    }

    const legendStartY = axisOffset + gridH + legendPaddingTop;
    const legendStartX = 20;
    ctx.beginPath();
    ctx.moveTo(20, legendStartY - 20);
    ctx.lineTo(canvasW - 20, legendStartY - 20);
    ctx.strokeStyle = '#eeeeee';
    ctx.lineWidth = 1;
    ctx.stroke();

    colorStatsArray.forEach((color, i) => {
      const col = i % legendCols;
      const row = Math.floor(i / legendCols);
      const px = legendStartX + col * legendItemW;
      const py = legendStartY + row * legendItemH;
      ctx.fillStyle = `rgb(${color.rgb.join(',')})`;
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(px + 10, py, legendItemW - 20, legendItemW - 25, 8);
      } else {
        ctx.rect(px + 10, py, legendItemW - 20, legendItemW - 25); 
      }
      ctx.fill();
      const luma = 0.299 * color.rgb[0] + 0.587 * color.rgb[1] + 0.114 * color.rgb[2];
      ctx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
      ctx.font = 'bold 12px Arial';
      ctx.fillText(color.id, px + legendItemW / 2, py + (legendItemW - 25) / 2);
      ctx.fillStyle = '#333333';
      ctx.font = '13px Arial';
      ctx.fillText(`x${color.count}`, px + legendItemW / 2, py + legendItemW - 5);
    });
  };

  useEffect(() => {
    if (imageSrc && activeTab === 'generator') {
      const timer = setTimeout(() => { generatePattern(); }, 100);
      return () => clearTimeout(timer);
    }
  }, [imageSrc, beadWidth, useColorThief, maxColors, autoRemoveBg, activeTab]);

  useEffect(() => { drawCanvas(); }, [patternGrid, showGrid, showBeadId]);

  const handleZoomIn = () => {
    if (zoomValue === 'fit') {
      if (!canvasRef.current || canvasPhysicalSize.w === 0) return;
      const renderedWidth = canvasRef.current.clientWidth;
      const currentScale = renderedWidth / canvasPhysicalSize.w;
      setZoomValue(currentScale + 0.2);
    } else {
      setZoomValue(prev => Math.min(5, prev + 0.2));
    }
  };

  const handleZoomOut = () => {
    if (zoomValue === 'fit') {
      if (!canvasRef.current || canvasPhysicalSize.w === 0) return;
      const renderedWidth = canvasRef.current.clientWidth;
      const currentScale = renderedWidth / canvasPhysicalSize.w;
      setZoomValue(Math.max(0.1, currentScale - 0.2));
    } else {
      setZoomValue(prev => Math.max(0.1, prev - 0.2));
    }
  };

  const getGridCoordsFromEvent = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const axisOffset = 30;
    const cellSize = 24;
    if (x < axisOffset || y < axisOffset) return null;
    return { gx: Math.floor((x - axisOffset) / cellSize), gy: Math.floor((y - axisOffset) / cellSize) };
  };

  const handlePointerDown = (e) => {
    if (!editTool || !patternGrid) return;
    e.preventDefault();
    try { e.target.setPointerCapture(e.pointerId); } catch(err){}
    const coords = getGridCoordsFromEvent(e);
    if (!coords) return;
    const { gx, gy } = coords;

    if (gy >= 0 && gy < patternGrid.length && gx >= 0 && gx < patternGrid[0].length) {
       if (editTool === 'eraser') {
          isDrawingRef.current = true;
          currentActionGridRef.current = patternGrid.map(row => [...row]); 
          currentActionGridRef.current[gy][gx] = null;
          setPatternGrid([...currentActionGridRef.current]);
       } else if (editTool === 'magic') {
          const clickedColor = patternGrid[gy][gx];
          if (clickedColor) setMagicTarget(clickedColor);
       }
    }
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current || editTool !== 'eraser' || !currentActionGridRef.current) return;
    const coords = getGridCoordsFromEvent(e);
    if (!coords) return;
    const { gx, gy } = coords;
    const grid = currentActionGridRef.current;
    if (gy >= 0 && gy < grid.length && gx >= 0 && gx < grid[0].length) {
       if (grid[gy][gx] !== null) {
          grid[gy][gx] = null;
          setPatternGrid([...grid]); 
       }
    }
  };

  const handlePointerUp = (e) => {
    if (!isDrawingRef.current) return;
    try { e.target.releasePointerCapture(e.pointerId); } catch(err){}
    isDrawingRef.current = false;
    setHistory(prev => [...prev, currentActionGridRef.current].slice(-20)); 
    currentActionGridRef.current = null;
  };

  const handleUndo = () => {
    if (history.length > 1) {
      const newHistory = history.slice(0, -1);
      setHistory(newHistory);
      setPatternGrid(newHistory[newHistory.length - 1]);
    }
  };

  const executeMagicReplace = (newColor) => {
    const newGrid = patternGrid.map(row => [...row]);
    for(let y=0; y<newGrid.length; y++) {
        for(let x=0; x<newGrid[y].length; x++) {
            if (newGrid[y][x] && newGrid[y][x].id === magicTarget.id) {
                newGrid[y][x] = newColor;
            }
        }
    }
    setHistory(prev => [...prev, newGrid].slice(-20));
    setPatternGrid(newGrid);
    setMagicTarget(null);
  };

  const handleExport = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `our-perler-pattern-${beadWidth}x${beadStats.height}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  const handleSaveToJournal = () => {
    if (!canvasRef.current) return;
    const sourceCanvas = canvasRef.current;
    const maxDim = 800; 
    let w = sourceCanvas.width;
    let h = sourceCanvas.height;
    
    if (w > maxDim || h > maxDim) {
       const ratio = Math.min(maxDim / w, maxDim / h);
       w = w * ratio;
       h = h * ratio;
    }
    
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = w;
    tempCanvas.height = h;
    const tCtx = tempCanvas.getContext('2d');
    tCtx.fillStyle = '#ffffff';
    tCtx.fillRect(0, 0, w, h);
    tCtx.drawImage(sourceCanvas, 0, 0, w, h);

    const dataUrl = tempCanvas.toDataURL('image/jpeg', 0.6);
    setDraftPattern(dataUrl);
    setActiveTab('journal');
  };

  const handleFinishedImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_SIZE = 800;
          let width = img.width;
          let height = img.height;
          
          if (width > height && width > MAX_SIZE) {
            height *= MAX_SIZE / width;
            width = MAX_SIZE;
          } else if (height > MAX_SIZE) {
            width *= MAX_SIZE / height;
            height = MAX_SIZE;
          }
          
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          
          setFormFinishedImg(canvas.toDataURL('image/jpeg', 0.6));
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  const submitJournalEntry = async () => {
    if (!draftPattern || !formFinishedImg || !roomKey) return;
    const newEntry = {
      roomKey,
      patternImage: draftPattern,
      finishedImage: formFinishedImg,
      date: formDate,
      notes: formNotes,
      createdAt: Date.now()
    };
    
    if (db) {
       try {
           const collectionRef = collection(db, 'artifacts', appId, 'public', 'data', 'perler_journals');
           await addDoc(collectionRef, newEntry);
           setDraftPattern(null);
           setFormFinishedImg(null);
           setFormNotes('');
           showToast("? 记忆保存成功！(已无缝同步至云端)");
       } catch(e) {
           console.error("Save error:", e);
           showToast("?? 云端保存失败，请检查网络重试");
       }
    } else {
       setJournalEntries([newEntry, ...journalEntries]);
       setDraftPattern(null);
       setFormFinishedImg(null);
       setFormNotes('');
       showToast("? 保存成功！(当前为本地模式)");
    }
  };

  const deleteEntry = async (id) => {
    if (window.confirm('确定要删除这条共同记忆吗？')) {
      if (db) {
         try {
             await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'perler_journals', id));
             showToast("已从云端删除该记录");
         } catch(e) {
             console.error("Delete error", e);
             showToast("?? 删除失败");
         }
      } else {
         setJournalEntries(journalEntries.filter(entry => entry.id !== id));
         showToast("已删除本地记录");
      }
    }
  };

  // --- 专属鉴权登录页渲染 ---
  if (!roomKey) {
    const handleAuthSubmit = async (e) => {
      e.preventDefault();
      const em = e.target.email.value;
      const pw = e.target.password.value;
      if(!em || !pw) return;
      try {
        const msgUint8 = new TextEncoder().encode(em.toLowerCase().trim() + ':' + pw);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        const shortName = em.split('@')[0];
        
        localStorage.setItem('perler-room-key', hashHex);
        localStorage.setItem('perler-account-name', shortName);
        setRoomKey(hashHex);
        setAccountName(shortName);
        
        if (!db) {
            showToast("?? 当前未配置云数据库，日记将仅保存在本机。");
        } else {
            showToast("? 欢迎来到你们的拼豆空间！");
        }
      } catch(err) {
        showToast("登录校验发生错误");
      }
    };

    return (
      <div className="min-h-screen bg-rose-50 flex items-center justify-center p-4 font-sans relative">
         {toastMsg && (
            <div className="fixed top-6 left-1/2 transform -translate-x-1/2 z-[999] bg-rose-500 text-white px-6 py-3 rounded-full shadow-xl font-medium animate-in slide-in-from-top-10 fade-in duration-300 flex items-center">
              <AlertCircle className="w-5 h-5 mr-2" /><span>{toastMsg}</span>
            </div>
         )}
         <form onSubmit={handleAuthSubmit} className="bg-white p-8 md:p-10 rounded-[2rem] shadow-xl border border-rose-100 max-w-md w-full space-y-8 animate-in zoom-in-95 duration-500">
            <div className="text-center space-y-3">
                <div className="bg-gradient-to-br from-rose-400 to-pink-500 w-20 h-20 rounded-3xl mx-auto flex items-center justify-center shadow-lg shadow-rose-200 transform rotate-3">
                    <Heart className="text-white w-10 h-10 fill-current -rotate-3" />
                </div>
                <h1 className="text-2xl md:text-3xl font-extrabold text-rose-950 tracking-tight mt-4">拼豆记忆图册</h1>
                <p className="text-sm text-rose-500/80 font-medium">云端永久保存你们的每一次心血</p>
            </div>
            
            <div className="bg-rose-50/50 p-4 rounded-2xl text-xs md:text-sm text-rose-800/80 leading-relaxed border border-rose-100">
                <span className="font-bold text-rose-500">? 懒人指南：</span>无需繁琐注册。第一次使用直接填入想要绑定的邮箱和密码即可创建房间。之后在任意手机、平板输入同样的账号密码，日记数据就会<span className="font-bold text-rose-600">奇迹般地同步过来！</span>
            </div>

            <div className="space-y-5">
                <div>
                   <label className="text-sm font-bold text-rose-900 block mb-2 ml-1">情侣识别邮箱</label>
                   <input name="email" type="email" required placeholder="love@example.com" className="w-full px-5 py-3.5 rounded-2xl border border-rose-100 bg-gray-50/50 focus:bg-white focus:ring-2 focus:ring-rose-400 focus:border-rose-400 focus:outline-none transition-all placeholder:text-gray-300 text-gray-700" />
                </div>
                <div>
                   <label className="text-sm font-bold text-rose-900 block mb-2 ml-1">你们的暗号 (密码)</label>
                   <input name="password" type="password" required placeholder="建议输入你们知道的纪念日等" className="w-full px-5 py-3.5 rounded-2xl border border-rose-100 bg-gray-50/50 focus:bg-white focus:ring-2 focus:ring-rose-400 focus:border-rose-400 focus:outline-none transition-all placeholder:text-gray-300 text-gray-700" />
                </div>
            </div>

            <button type="submit" className="w-full py-4 bg-gradient-to-r from-rose-500 to-pink-500 text-white rounded-2xl font-bold shadow-lg shadow-rose-500/30 hover:shadow-rose-500/50 hover:-translate-y-0.5 active:translate-y-0 transition-all text-lg">
                打开我们的日记本
            </button>
         </form>
      </div>
    );
  }


  // --- 主界面渲染 ---
  return (
    <div className="min-h-screen bg-rose-50 p-4 md:p-6 font-sans text-gray-800 relative">
      
      {/* 全局消息提示框 (Toast) */}
      {toastMsg && (
        <div className="fixed top-6 left-1/2 transform -translate-x-1/2 z-[999] bg-rose-500 text-white px-6 py-3 rounded-full shadow-2xl font-medium animate-in slide-in-from-top-10 fade-in duration-300 flex items-center">
          <AlertCircle className="w-5 h-5 mr-2" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="max-w-6xl mx-auto space-y-6">
        
        {/* Header & 导航 */}
        <header className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-rose-200 gap-4">
          <div className="flex items-center justify-between w-full md:w-auto">
              <div className="flex items-center space-x-3">
                <div className="bg-rose-500 p-2 rounded-xl shadow-sm">
                  <Heart className="text-white w-6 h-6 fill-current" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-rose-900">拼豆记忆图册</h1>
                  <p className="text-sm text-rose-600/80">属于我们的浪漫拼豆时光</p>
                </div>
              </div>
              
              {/* 移动端显示的极简用户信息 */}
              <div className="md:hidden flex items-center gap-2">
                 <button onClick={handleLogout} className="p-2 text-rose-400 hover:text-rose-600 hover:bg-rose-100 rounded-lg transition-colors">
                     <LogOut className="w-5 h-5" />
                 </button>
              </div>
          </div>
          
          <div className="flex flex-col md:flex-row items-center gap-4">
              <div className="flex bg-white rounded-lg p-1.5 shadow-sm border border-rose-100 w-full md:w-auto">
                <button
                  onClick={() => setActiveTab('generator')}
                  className={`flex-1 md:flex-none flex justify-center items-center px-4 py-2 rounded-md text-sm font-medium transition-all ${
                    activeTab === 'generator' ? 'bg-rose-100 text-rose-700 shadow-sm' : 'text-gray-500 hover:text-rose-600'
                  }`}
                >
                  <Wand2 className="w-4 h-4 mr-2" />
                  制作图纸
                </button>
                <button
                  onClick={() => setActiveTab('journal')}
                  className={`flex-1 md:flex-none flex justify-center items-center px-4 py-2 rounded-md text-sm font-medium transition-all ${
                    activeTab === 'journal' ? 'bg-rose-100 text-rose-700 shadow-sm' : 'text-gray-500 hover:text-rose-600'
                  }`}
                >
                  <BookHeart className="w-4 h-4 mr-2" />
                  日记大厅
                  {journalEntries.length > 0 && (
                    <span className="ml-2 bg-rose-500 text-white text-[10px] px-1.5 py-0.5 rounded-full">{journalEntries.length}</span>
                  )}
                </button>
              </div>

              {/* PC端显示的账号信息 */}
              <div className="hidden md:flex items-center gap-3 pl-2 border-l border-rose-200">
                <div className="text-xs text-rose-700 font-medium bg-rose-100 px-3 py-1.5 rounded-full flex items-center shadow-inner border border-rose-200/50">
                   <KeyRound className="w-3.5 h-3.5 mr-1.5 opacity-70" />
                   ID: {accountName}
                </div>
                <button onClick={handleLogout} className="text-gray-400 hover:text-rose-500 transition-colors p-1" title="退出空间">
                   <LogOut className="w-4 h-4" />
                </button>
              </div>
          </div>
        </header>

        {/* ================= 模块一：图纸生成器 ================= */}
        {activeTab === 'generator' && (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 animate-in fade-in duration-300">
            
            {/* 左侧控制面板 */}
            <div className="lg:col-span-1 space-y-6 bg-white p-6 rounded-2xl shadow-sm border border-rose-100 h-fit relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-rose-300 to-pink-400"></div>
              
              {/* 上传区 */}
              <div>
                <label className="block text-sm font-semibold text-rose-900 mb-2">1. 选一张我们的照片</label>
                <div className="flex gap-3">
                  <label className="flex-1 flex flex-col items-center justify-center h-28 border-2 border-dashed border-rose-200 bg-rose-50/50 rounded-xl cursor-pointer hover:bg-rose-100/50 transition-colors">
                    <Upload className="w-6 h-6 text-rose-400 mb-2" />
                    <p className="text-xs text-rose-600/70 font-medium">点击上传</p>
                    <input type="file" className="hidden" accept="image/*" onChange={handleImageUpload} />
                  </label>
                  {rawImageSrc && (
                    <button
                      onClick={() => setIsCropping(true)}
                      className="flex-1 flex flex-col items-center justify-center h-28 border border-rose-200 bg-white rounded-xl shadow-sm hover:bg-rose-50 transition-colors"
                    >
                      <Crop className="w-6 h-6 text-rose-500 mb-2" />
                      <p className="text-xs text-rose-600/70 font-medium">重新裁剪边缘</p>
                    </button>
                  )}
                </div>
              </div>

              {/* 设置区 */}
              <div className="space-y-5">
                <h3 className="text-sm font-semibold text-rose-900 flex items-center">
                  <Settings className="w-4 h-4 mr-2 text-rose-500" />
                  2. 调整图纸细节
                </h3>
                
                {/* 拼豆数量滑块 */}
                <div>
                  <label className="flex justify-between text-sm text-rose-800 mb-1">
                    <span>横向拼豆数量:</span>
                    <span className="font-bold text-rose-600">{beadWidth} 颗</span>
                  </label>
                  <input 
                    type="range" min="10" max="150" step="1" 
                    value={beadWidth} onChange={(e) => setBeadWidth(parseInt(e.target.value))}
                    className="w-full h-2 bg-rose-100 rounded-lg appearance-none cursor-pointer accent-rose-500"
                  />
                  <p className="text-xs text-rose-400 mt-1">数值越大细节越好，但也需要更多耐心哦</p>
                </div>

                {/* Color Thief 智能降噪面板 */}
                <div className="bg-rose-50 p-3 rounded-xl border border-rose-100 space-y-3">
                  
                  {/* 自动去背开关 UI */}
                  <div className="flex items-center justify-between border-b border-rose-100/60 pb-3">
                    <label className="text-sm font-medium text-rose-800 flex items-center">
                      <Eraser className="w-4 h-4 mr-1.5 text-rose-500" /> 自动去除纯色背景
                    </label>
                    <button 
                      onClick={() => setAutoRemoveBg(!autoRemoveBg)}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${autoRemoveBg ? 'bg-rose-500' : 'bg-gray-300'}`}
                    >
                      <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${autoRemoveBg ? 'translate-x-5' : 'translate-x-1'}`} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium text-rose-800 flex items-center">
                      <Wand2 className="w-4 h-4 mr-1.5 text-rose-500" /> 智能色彩净化
                    </label>
                    <button 
                      onClick={() => setUseColorThief(!useColorThief)}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${useColorThief ? 'bg-rose-500' : 'bg-gray-300'}`}
                    >
                      <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${useColorThief ? 'translate-x-5' : 'translate-x-1'}`} />
                    </button>
                  </div>
                  {useColorThief && (
                    <div>
                      <label className="flex justify-between text-xs text-rose-700 mb-1">
                        <span>提取主色数量:</span>
                        <span className="font-semibold">{maxColors} 色</span>
                      </label>
                      <input 
                        type="range" min="5" max="50" step="1" 
                        value={maxColors} onChange={(e) => setMaxColors(parseInt(e.target.value))}
                        className="w-full h-1.5 bg-rose-200 rounded-lg appearance-none cursor-pointer accent-rose-500"
                      />
                    </div>
                  )}
                </div>

                {/* 网格与色号显示开关 */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <label className="text-sm text-rose-800">显示辅助网格:</label>
                    <button 
                      onClick={() => setShowGrid(!showGrid)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${showGrid ? 'bg-rose-500' : 'bg-gray-300'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${showGrid ? 'translate-x-6' : 'translate-x-1'}`} />
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="text-sm text-rose-800">显示拼豆色号:</label>
                    <button 
                      onClick={() => setShowBeadId(!showBeadId)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${showBeadId ? 'bg-rose-500' : 'bg-gray-300'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${showBeadId ? 'translate-x-6' : 'translate-x-1'}`} />
                    </button>
                  </div>
                </div>
              </div>

              {/* 动作按钮组 */}
              <div className="pt-4 border-t border-rose-100 space-y-3">
                <button 
                  onClick={handleSaveToJournal}
                  disabled={!imageSrc || isProcessing}
                  className="w-full flex items-center justify-center py-3 px-4 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 text-white font-medium hover:from-rose-600 hover:to-pink-600 shadow-md shadow-rose-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <BookHeart className="w-5 h-5 mr-2" />
                  去写日记 (保存图纸)
                </button>
                <button 
                  onClick={handleExport}
                  disabled={!imageSrc || isProcessing}
                  className="w-full flex items-center justify-center py-2 px-4 rounded-xl bg-rose-50 text-rose-600 font-medium border border-rose-200 hover:bg-rose-100 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4 mr-2" />
                  仅下载图纸
                </button>
              </div>

              {/* 统计信息与颜色清单 */}
              {imageSrc && (
                <div className="bg-rose-50/80 p-4 rounded-xl text-sm border border-rose-100 flex flex-col max-h-[400px]">
                  <div className="pb-3 flex-shrink-0">
                    <strong className="flex items-center text-rose-900 mb-1 text-base">
                      <Grid3X3 className="w-5 h-5 mr-1.5 text-rose-500"/> 预计用豆：{beadStats.total} 颗
                    </strong>
                    <span className="text-rose-600/80 text-xs ml-6">图纸尺寸: 宽 {beadStats.width} × 高 {beadStats.height} 颗</span>
                  </div>
                  
                  {colorStats.length > 0 && (
                    <div className="pt-3 border-t border-rose-200 flex-1 overflow-hidden flex flex-col">
                      <strong className="flex items-center text-rose-900 mb-2 flex-shrink-0">
                        <Palette className="w-4 h-4 mr-1.5 text-rose-500"/> 用料清单 (Mard色号)
                      </strong>
                      <div className="overflow-y-auto space-y-1.5 pr-1" style={{ scrollbarWidth: 'thin' }}>
                        {colorStats.map((color) => (
                          <div key={color.id} className="flex items-center justify-between text-xs bg-white/70 hover:bg-white p-2 rounded-lg transition-colors shadow-sm border border-rose-50">
                            <div className="flex items-center">
                              <span 
                                className="w-5 h-5 rounded-full mr-2.5 shadow-sm border border-gray-200" 
                                style={{ backgroundColor: `rgb(${color.rgb.join(',')})` }}
                              />
                              <span className="text-gray-800 font-medium">#{color.id}</span>
                            </div>
                            <span className="font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">{color.count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 右侧预览面板 */}
            <div className={
              isFullscreen 
                ? "fixed inset-0 z-[100] bg-white p-4 md:p-8 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200" 
                : "lg:col-span-3 bg-white p-6 rounded-2xl shadow-sm border border-rose-100 min-h-[500px] flex flex-col relative overflow-hidden"
            }>
              {!isFullscreen && <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-rose-300 to-pink-400"></div>}
              
              <div className="flex items-center justify-between mb-4 shrink-0">
                <h2 className="text-lg font-semibold text-rose-900 flex items-center">
                  <ImageIcon className="w-5 h-5 mr-2 text-rose-400" />
                  图纸预览与编辑
                </h2>
                
                {/* 画布编辑工具栏 */}
                {patternGrid && (
                  <div className="flex items-center bg-rose-50 rounded-lg p-1 border border-rose-100 shadow-sm">
                    <button
                      onClick={() => setEditTool(null)}
                      className={`p-1.5 rounded-md transition-colors ${!editTool ? 'bg-white text-rose-600 shadow-sm border border-rose-200' : 'text-rose-400 hover:text-rose-600'}`}
                      title="拖拽/预览"
                    ><MousePointer2 className="w-4 h-4" /></button>
                    <div className="w-px h-4 bg-rose-200 mx-1"></div>
                    <button
                      onClick={() => setEditTool('eraser')}
                      className={`p-1.5 rounded-md transition-colors ${editTool === 'eraser' ? 'bg-rose-500 text-white shadow-sm' : 'text-rose-400 hover:text-rose-600'}`}
                      title="擦除笔：按住擦除不要的像素"
                    ><Eraser className="w-4 h-4" /></button>
                    <button
                      onClick={() => setEditTool('magic')}
                      className={`p-1.5 rounded-md transition-colors ${editTool === 'magic' ? 'bg-rose-500 text-white shadow-sm' : 'text-rose-400 hover:text-rose-600'}`}
                      title="魔法笔：点击色块进行整体修改/擦除"
                    ><Wand2 className="w-4 h-4" /></button>
                    <div className="w-px h-4 bg-rose-200 mx-1"></div>
                    <button
                      onClick={handleUndo}
                      disabled={history.length <= 1}
                      className={`p-1.5 rounded-md transition-colors ${history.length > 1 ? 'text-rose-600 hover:bg-rose-100' : 'text-rose-200 cursor-not-allowed'}`}
                      title="撤销上一步"
                    ><Undo className="w-4 h-4" /></button>
                    <div className="w-px h-4 bg-rose-200 mx-1"></div>
                    
                    {/* 放大缩小工具 */}
                    <button
                      onClick={handleZoomOut}
                      className="p-1.5 rounded-md transition-colors text-rose-400 hover:text-rose-600 hover:bg-rose-100"
                      title="缩小图纸"
                    ><ZoomOut className="w-4 h-4" /></button>
                    
                    {/* 点击中间的百分比恢复满屏自适应 */}
                    <button
                      onClick={() => setZoomValue('fit')}
                      className="text-[11px] font-medium text-rose-500 w-10 text-center select-none hover:bg-rose-100 py-1 rounded transition-colors"
                      title="点击恢复自适应排版"
                    >
                      {zoomValue === 'fit' ? '适合' : `${Math.round(zoomValue * 100)}%`}
                    </button>

                    <button
                      onClick={handleZoomIn}
                      className="p-1.5 rounded-md transition-colors text-rose-400 hover:text-rose-600 hover:bg-rose-100"
                      title="放大图纸"
                    ><ZoomIn className="w-4 h-4" /></button>
                    <div className="w-px h-4 bg-rose-200 mx-1"></div>

                    <button
                      onClick={() => setIsFullscreen(!isFullscreen)}
                      className="p-1.5 rounded-md transition-colors text-rose-400 hover:text-rose-600 hover:bg-rose-100"
                      title={isFullscreen ? "退出全屏 (Esc)" : "全屏编辑"}
                    >
                      {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                    </button>
                  </div>
                )}
              </div>
              
              {/* 全新重构的智能缩放容器：根据 'fit' 和放大比例智能切换布局方案以保证填满不越界 */}
              <div className={`flex-1 relative min-h-0 bg-rose-50/30 border-2 border-dashed border-rose-100 rounded-xl ${zoomValue === 'fit' ? 'overflow-hidden flex items-center justify-center p-4' : 'overflow-auto'}`}>
                {!imageSrc ? (
                  <div className="text-center text-rose-300 w-full flex flex-col items-center justify-center h-full">
                    <Heart className="w-16 h-16 mb-3 opacity-50" />
                    <p>上传照片，生成属于你们的专属图纸</p>
                  </div>
                ) : (
                  <div className={zoomValue === 'fit' ? 'flex items-center justify-center max-w-full max-h-full' : 'min-w-max min-h-full flex items-center justify-center p-4'}>
                    <div 
                      className={`relative shadow-md bg-white rounded-lg p-2 flex-shrink-0 transition-all duration-200 ease-out ${zoomValue === 'fit' ? 'inline-flex max-w-full max-h-full' : ''}`}
                      style={zoomValue !== 'fit' ? { width: `${canvasPhysicalSize.w * zoomValue + 16}px`, height: `${canvasPhysicalSize.h * zoomValue + 16}px` } : {}}
                    >
                      {isProcessing && (
                        <div className="absolute inset-0 bg-white/80 backdrop-blur-sm flex items-center justify-center z-10 rounded-lg">
                          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-500"></div>
                        </div>
                      )}
                      {/* Canvas绘制层：不论缩放状态都挂载，防止切换导致图纸丢失 */}
                      <canvas 
                        ref={canvasRef} 
                        className="block rounded select-none touch-none" 
                        style={{ 
                          cursor: editTool === 'eraser' ? 'crosshair' : editTool === 'magic' ? 'alias' : 'default',
                          ...(zoomValue === 'fit' 
                              ? { maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }
                              : { width: '100%', height: '100%' }
                          )
                        }}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 魔法替换模式的浮动弹窗 */}
        {magicTarget && (
          <div className="fixed inset-0 z-[200] bg-black/50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
                <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                   <Wand2 className="w-5 h-5 mr-2 text-rose-500"/>魔法色号管理
                </h3>
                <div className="flex items-center gap-4 mb-6 bg-rose-50 p-3 rounded-lg border border-rose-100">
                   <div className="text-sm text-gray-600 font-medium">你选中的目标颜色:</div>
                   <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded shadow-sm border border-gray-200" style={{backgroundColor: `rgb(${magicTarget.rgb.join(',')})`}}></span>
                      <span className="font-bold text-rose-700">#{magicTarget.id}</span>
                   </div>
                </div>
                
                <div className="mb-4">
                   <button 
                     onClick={() => executeMagicReplace(null)} 
                     className="w-full py-2.5 bg-red-50 text-red-600 rounded-xl border border-red-100 hover:bg-red-100 font-medium flex items-center justify-center transition-colors"
                   >
                       <Eraser className="w-4 h-4 mr-2"/> 一键擦除该颜色的所有像素
                   </button>
                </div>

                <div className="text-sm font-bold text-gray-700 mb-3 pt-4 border-t border-gray-100">或者替换为其他色号：</div>
                <div className="grid grid-cols-6 gap-2 max-h-52 overflow-y-auto p-1 scrollbar-thin scrollbar-thumb-rose-200">
                   {MARD_PALETTE.map(c => (
                       <button
                           key={c.id}
                           onClick={() => executeMagicReplace(c)}
                           className="flex flex-col items-center gap-1 p-1 hover:bg-rose-50 hover:ring-1 ring-rose-300 rounded transition-all"
                           title={c.name}
                       >
                          <span className="w-6 h-6 rounded shadow-sm border border-gray-200" style={{backgroundColor: `rgb(${c.rgb.join(',')})`}}></span>
                          <span className="text-[10px] text-gray-500 font-medium">{c.id}</span>
                       </button>
                   ))}
                </div>
                <button 
                  onClick={() => setMagicTarget(null)} 
                  className="mt-6 w-full py-2.5 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 font-bold transition-colors"
                >
                  取消操作
                </button>
            </div>
          </div>
        )}

        {/* ================= 模块二：我们的日记 ================= */}
        {activeTab === 'journal' && (
          <div className="space-y-8 animate-in fade-in duration-300">
            
            {/* 新增日记草稿区 */}
            {draftPattern && (
              <div className="bg-white p-6 rounded-2xl shadow-md border border-rose-200 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-pink-400 to-rose-500"></div>
                <h2 className="text-xl font-bold text-rose-900 mb-6 flex items-center">
                  <Camera className="w-6 h-6 mr-2 text-rose-500" />
                  记录新完成的拼豆
                </h2>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* 左：图纸对照 */}
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-rose-700">设计图纸</label>
                    <div className="bg-rose-50 p-2 rounded-xl border border-rose-100 flex items-center justify-center h-64 overflow-hidden">
                      <img src={draftPattern} alt="图纸草稿" className="max-h-full object-contain drop-shadow-sm rounded" />
                    </div>
                  </div>

                  {/* 右：上传实物与感受 */}
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm font-medium text-rose-700 flex justify-between">
                        <span>上传实物成品照</span>
                        {formFinishedImg && (
                           <button onClick={() => setFormFinishedImg(null)} className="text-xs text-rose-400 hover:text-rose-600">重新上传</button>
                        )}
                      </label>
                      {!formFinishedImg ? (
                        <label className="mt-2 flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-rose-200 bg-rose-50/50 rounded-xl cursor-pointer hover:bg-rose-100/50 transition-colors">
                          <Camera className="w-8 h-8 text-rose-400 mb-2" />
                          <p className="text-sm text-rose-600/70">点击拍摄或上传成品</p>
                          <input type="file" className="hidden" accept="image/*" onChange={handleFinishedImageUpload} />
                        </label>
                      ) : (
                        <div className="mt-2 h-40 rounded-xl overflow-hidden border border-rose-200 relative group">
                          <img src={formFinishedImg} alt="成品" className="w-full h-full object-cover" />
                        </div>
                      )}
                    </div>

                    <div className="flex gap-4">
                      <div className="flex-1">
                        <label className="text-sm font-medium text-rose-700 mb-1 block">完成日期</label>
                        <input 
                          type="date" 
                          value={formDate}
                          onChange={(e) => setFormDate(e.target.value)}
                          className="w-full border border-rose-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-rose-400 focus:ring-1 focus:ring-rose-400"
                        />
                      </div>
                    </div>
                  </div>
                  
                  {/* 下：感受文本框 */}
                  <div className="md:col-span-2">
                    <label className="text-sm font-medium text-rose-700 mb-1 block">一起拼豆的感受 / 备忘录</label>
                    <textarea 
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                      placeholder="比如：今天用了3个小时，手都酸了，但是成品好可爱！给TA点个赞..."
                      className="w-full border border-rose-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-rose-400 focus:ring-1 focus:ring-rose-400 min-h-[100px] resize-y"
                    />
                  </div>
                </div>

                <div className="mt-6 flex justify-end gap-3">
                  <button 
                    onClick={() => setDraftPattern(null)}
                    className="px-6 py-2.5 rounded-xl border border-rose-200 text-rose-600 font-medium hover:bg-rose-50 transition-colors"
                  >
                    取消
                  </button>
                  <button 
                    onClick={submitJournalEntry}
                    disabled={!formFinishedImg}
                    className="px-8 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 text-white font-medium hover:from-rose-600 hover:to-pink-600 shadow-md shadow-rose-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                  >
                    <Heart className="w-4 h-4 mr-2" />
                    保存共同记忆
                  </button>
                </div>
              </div>
            )}

            {/* 日记列表展示区 */}
            <div className="space-y-6">
              <h3 className="text-xl font-bold text-rose-900 flex items-center">
                <Calendar className="w-6 h-6 mr-2 text-rose-500" />
                记忆长廊
              </h3>
              
              {journalEntries.length === 0 ? (
                <div className="bg-white rounded-2xl p-12 text-center border border-rose-100 shadow-sm">
                  <BookHeart className="w-16 h-16 mx-auto text-rose-200 mb-4" />
                  <p className="text-rose-800 font-medium text-lg">还没有记录过作品哦</p>
                  <p className="text-rose-500 mt-2">快去生成图纸，开始你们的第一个拼豆挑战吧！</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {journalEntries.map((entry) => (
                    <div key={entry.id} className="bg-white rounded-2xl shadow-sm border border-rose-100 overflow-hidden hover:shadow-md transition-shadow relative group">
                      <button 
                        onClick={() => deleteEntry(entry.id)}
                        className="absolute top-3 right-3 bg-white/80 p-1.5 rounded-full text-rose-300 hover:text-red-500 hover:bg-white backdrop-blur-sm transition-all opacity-0 group-hover:opacity-100 z-10"
                        title="删除记录"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      
                      <div className="flex h-48 border-b border-rose-50">
                        {/* 左：图纸 */}
                        <div className="w-1/2 bg-gray-50 flex flex-col items-center justify-center p-2 relative">
                          <span className="absolute top-2 left-2 bg-rose-100/80 text-rose-700 text-[10px] font-bold px-2 py-1 rounded backdrop-blur-sm z-10">设计图</span>
                          <img src={entry.patternImage} alt="图纸" className="max-w-full max-h-full object-contain mix-blend-multiply" />
                        </div>
                        {/* 右：实物 */}
                        <div className="w-1/2 bg-rose-50 relative">
                          <span className="absolute top-2 left-2 bg-pink-500/80 text-white text-[10px] font-bold px-2 py-1 rounded backdrop-blur-sm z-10">成品照</span>
                          <img src={entry.finishedImage} alt="成品" className="w-full h-full object-cover" />
                        </div>
                      </div>
                      
                      <div className="p-5">
                        <div className="flex items-center text-xs text-rose-400 mb-2 font-medium">
                          <Calendar className="w-3.5 h-3.5 mr-1" />
                          {entry.date}
                        </div>
                        <p className="text-gray-700 text-sm whitespace-pre-wrap leading-relaxed">
                          {entry.notes || <span className="text-gray-400 italic">没有留下文字描述~</span>}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        )}

        {/* 裁剪弹窗 */}
        {isCropping && rawImageSrc && (
          <ImageCropper
            src={rawImageSrc}
            onCrop={handleCropComplete}
            onCancel={() => setIsCropping(false)}
          />
        )}
      </div>
    </div>
  );
}