import React, { useCallback, useEffect, useRef, useState } from 'react';
import DiyPublishModal from './DiyPublishModal';
import { exportDiyPosterNative } from '../../utils/diyExport';
import { MARD_PALETTE } from '../../constants/colors';

/**
 * DIY 自由画板
 *
 * 画板本身是 public/diy/index.html 里的单文件应用（原生 Canvas 实现，
 * 五层合成 + 差分撤销 + 图纸导入导出），这里用 iframe 内嵌，避免把
 * 1800 行绘图逻辑塞进 React 状态里。
 *
 * 父子之间只走 postMessage，共三个消息：
 *   子 → 父  diy:publish       用户点了画板顶栏的「发布」
 *   父 → 子  diy:request-grid  父组件向画板要一份完整网格
 *   子 → 父  diy:grid          { boardSize, grid }（发布时用）
 *
 * ?embed=1 会让画板进入嵌入模式：自动存草稿（切 Tab 卸载 iframe 也不丢），
 * 并在顶栏多挂一个「发布」按钮。
 */
const DIY_SRC = `${import.meta.env.BASE_URL}diy/index.html?embed=1`;

const base64ToBlob = (base64, mime) => {
  const byteString = atob(base64.split(',')[1]);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
  return new Blob([ab], { type: mime });
};

const buildStats = (grid) => {
  const counts = {};
  let total = 0;
  (grid || []).forEach((row) => (row || []).forEach((cell) => {
    if (!cell || !cell.id) return;
    counts[cell.id] = (counts[cell.id] || 0) + 1;
    total++;
  }));
  const colorStats = Object.keys(counts)
    .map((id) => {
      const preset = MARD_PALETTE.find((c) => c.id === id);
      return { id, count: counts[id], rgb: preset ? preset.rgb : [200, 200, 200] };
    })
    .sort((a, b) => b.count - a.count);
  return { total, colorStats };
};

const DiyTab = ({ showToast, setIsBottomNavHidden, supabase, roomKey }) => {
  const frameRef = useRef(null);
  const snapshotRef = useRef(null);

  const [snapshotTotal, setSnapshotTotal] = useState(0);
  const [navHidden, setNavHidden] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishForm, setPublishForm] = useState({ title: '未命名作品', author: '匿名创作者' });

  // 画板进入绘制界面时收起底部导航（和旧版 DIY 的行为一致），回到开屏再放出来，
  // 否则手机上会没有入口切到别的 Tab
  useEffect(() => {
    if (setIsBottomNavHidden) setIsBottomNavHidden(navHidden);
  }, [navHidden, setIsBottomNavHidden]);

  useEffect(() => () => {
    if (setIsBottomNavHidden) setIsBottomNavHidden(false);
  }, [setIsBottomNavHidden]);

  const requestGrid = useCallback(() => {
    const win = frameRef.current && frameRef.current.contentWindow;
    if (win) win.postMessage({ type: 'diy:request-grid' }, '*');
  }, []);

  useEffect(() => {
    const onMessage = (event) => {
      if (!frameRef.current || event.source !== frameRef.current.contentWindow) return;
      const data = event.data || {};

      if (data.type === 'diy:publish') {
        requestGrid();
        return;
      }

      if (data.type === 'diy:step') {
        setNavHidden(data.step === 'drawing');
        return;
      }

      if (data.type === 'diy:grid') {
        const stats = buildStats(data.grid);
        snapshotRef.current = {
          grid: data.grid,
          boardSize: data.boardSize,
          total: stats.total,
          colorStats: stats.colorStats,
        };
        setSnapshotTotal(stats.total);
        if (stats.total === 0) {
          showToast('⚠️ 画板还是空的，先画点什么再发布');
          return;
        }
        setPublishOpen(true);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [requestGrid, showToast]);

  const handlePublish = async () => {
    const snapshot = snapshotRef.current;
    if (!snapshot || snapshot.total === 0) {
      showToast('⚠️ 画板是空的，不能发布空图纸哦！');
      return;
    }
    if (!publishForm.title.trim() || !publishForm.author.trim()) {
      showToast('⚠️ 请填写作品名称和作者！');
      return;
    }
    if (!supabase) {
      showToast('⚠️ 离线模式下无法连接到图纸广场！');
      return;
    }

    setIsPublishing(true);
    try {
      const { pureArtDataUrl } = await exportDiyPosterNative({
        grid: snapshot.grid,
        boardSize: snapshot.boardSize,
        colorStats: snapshot.colorStats,
        totalBeads: snapshot.total,
        title: publishForm.title,
        author: publishForm.author,
        date: new Date().toLocaleDateString(),
      });

      const blob = base64ToBlob(pureArtDataUrl, 'image/png');
      const fileName = `${roomKey}_${Date.now()}.png`;
      const { error: uploadError } = await supabase.storage
        .from('gallery')
        .upload(fileName, blob, { contentType: 'image/png', upsert: false });
      if (uploadError) throw new Error(`图片上传失败 (${uploadError.message})`);

      const { data: urlData } = supabase.storage.from('gallery').getPublicUrl(fileName);
      const { error: insertError } = await supabase.from('perler_gallery').insert([{
        room_key: roomKey,
        title: publishForm.title,
        author: publishForm.author,
        cover_url: urlData.publicUrl,
        grid_data: snapshot.grid,
        board_size: snapshot.boardSize,
      }]);
      if (insertError) throw new Error(`数据写入失败 (${insertError.message})`);

      showToast('🎉 发布成功！快去图纸广场看看你的杰作吧！');
      setPublishOpen(false);
      setPublishForm({ title: '未命名作品', author: '匿名创作者' });
    } catch (error) {
      console.error('DiyTab publish exception:', error);
      showToast(`⚠️ ${error.message || '发布失败，网络连接异常'}`);
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="absolute inset-0 z-20 overflow-hidden bg-slate-100">
      <iframe
        ref={frameRef}
        src={DIY_SRC}
        title="DIY 像素画板"
        className="block w-full h-full border-0"
        allow="clipboard-write; fullscreen"
      />

      <DiyPublishModal
        isOpen={publishOpen}
        onClose={() => { if (!isPublishing) setPublishOpen(false); }}
        publishForm={publishForm}
        setPublishForm={setPublishForm}
        isPublishing={isPublishing}
        handlePublish={handlePublish}
        totalBeads={snapshotTotal}
      />
    </div>
  );
};

export default DiyTab;
