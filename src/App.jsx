import React, { useState, useCallback, useEffect, lazy, Suspense } from 'react';
// ✨ 1. 引入 Grid 图标
import { LogOut, LayoutGrid, BookHeart, PackageSearch, PaintBucket, Sparkles, Brush, Globe, RefreshCw, ClipboardList, Grid, Sun, Moon } from 'lucide-react';

import { useSupabase } from './hooks/useSupabase';
import { usePatternGenerator } from './hooks/usePatternGenerator';

import Toast from './components/common/Toast';
import ConfirmDialog from './components/common/ConfirmDialog';
import ImageCropper from './components/common/ImageCropper';
import ColorPickerModal from './components/common/ColorPickerModal';

// 七个 Tab 按需加载：首屏不再把库存/接单/广场的代码一起下载
const GeneratorTab = lazy(() => import('./features/Generator/GeneratorTab'));
const JournalTab = lazy(() => import('./features/Journal/JournalTab'));
const InventoryTab = lazy(() => import('./features/Inventory/InventoryTab'));
const DiyTab = lazy(() => import('./features/DiyBoard/DiyTab'));
const GalleryTab = lazy(() => import('./features/Gallery/GalleryTab'));
const OrderTab = lazy(() => import('./features/Order/OrderTab'));
const PinBoardTab = lazy(() => import('./features/PinBoard/PinBoardTab'));

const TabFallback = () => (
  <div className="flex flex-col items-center justify-center py-24 text-slate-400">
    <RefreshCw className="w-5 h-5 animate-spin mb-2" />
    <span className="text-xs font-bold tracking-wide">正在加载…</span>
  </div>
);

export default function App() {
  const [activeTab, setActiveTab] = useState('generator');
  const [tabInterceptor, setTabInterceptor] = useState(null);

  // 主题：首屏由 index.html 的内联脚本定好，这里只负责切换与记忆
  const [theme, setTheme] = useState(
    () => document.documentElement.getAttribute('data-theme') || 'light'
  );
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('perler-theme', theme); } catch (e) { /* 忽略隐私模式 */ }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#191815' : '#2e6f5e');
  }, [theme]);

  const [isBottomNavHidden, setIsBottomNavHidden] = useState(false);

  const [toastMsg, setToastMsg] = useState('');
  const [dialog, setDialog] = useState(null);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  }, []);

  const supabaseHook = useSupabase(showToast);
  const generatorHook = usePatternGenerator();

  const [showCropper, setShowCropper] = useState(false);
  const [cropperSrc, setCropperSrc] = useState(null);

  const handleTabChange = (tabId) => {
    if (activeTab === tabId) return;
    if (tabInterceptor) {
      tabInterceptor(tabId, () => {
        setActiveTab(tabId);
        setTabInterceptor(null);
      });
    } else {
      setActiveTab(tabId);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const MAX_SIZE = 1000;
        let width = img.width;
        let height = img.height;

        if (width > MAX_SIZE || height > MAX_SIZE) {
          if (width > height) {
            height = Math.round((height * MAX_SIZE) / width);
            width = MAX_SIZE;
          } else {
            width = Math.round((width * MAX_SIZE) / height);
            height = MAX_SIZE;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setCropperSrc(compressedDataUrl);
        setShowCropper(true);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = null;
  };

  const handleForceRefresh = () => {
    const currentUrl = new URL(window.location.href);
    currentUrl.searchParams.set('v', new Date().getTime());
    window.location.replace(currentUrl.toString());
  };

  const [colorPickerConfig, setColorPickerConfig] = useState({
    isOpen: false, mode: 'exclude', searchQuery: '', tempSelectedColors: [], callback: null
  });

  const openColorPicker = (mode, callback = null, initialColors = []) => {
    setColorPickerConfig({
      isOpen: true, mode, searchQuery: '',
      tempSelectedColors: mode === 'exclude' ? [...generatorHook.excludedColors] : initialColors,
      callback
    });
  };

  const closeColorPicker = () => setColorPickerConfig(prev => ({ ...prev, isOpen: false }));

  const handleColorClick = (colorId) => {
    const { mode, tempSelectedColors, callback } = colorPickerConfig;
    if (mode === 'exclude' || mode === 'inventory-multi') {
      const newSelected = tempSelectedColors.includes(colorId)
        ? tempSelectedColors.filter(id => id !== colorId)
        : [...tempSelectedColors, colorId];
      setColorPickerConfig(prev => ({ ...prev, tempSelectedColors: newSelected }));
    } else {
      if (callback) callback(colorId);
      closeColorPicker();
    }
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  if (!supabaseHook.roomKey) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <Toast message={toastMsg} />
        <div className="bg-white p-8 rounded-2xl shadow-2xl w-full max-w-md animate-in fade-in zoom-in-95">
          <div className="flex justify-center mb-6"><PaintBucket className="w-16 h-16 text-indigo-600" /></div>
          <h1 className="text-2xl font-black text-center text-slate-800 mb-2">半墨の拼豆工作台</h1>
          <p className="text-slate-500 text-center text-sm mb-8">私有云端数据同步 • 智能图像解析</p>
          <div className="space-y-4">
            <input type="email" placeholder="工作邮箱" value={email} onChange={e => setEmail(e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none" />
            <input type="password" placeholder="访问密码" value={password} onChange={e => setPassword(e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none" onKeyDown={e => e.key === 'Enter' && supabaseHook.login(email, password)} />
            <button onClick={() => supabaseHook.login(email, password)} className="w-full bg-indigo-600 text-white font-bold py-3 rounded-xl hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-200 mt-2">安全登录</button>
          </div>
        </div>
      </div>
    );
  }

  // ✨ 3. 在你的导航数组最后追加一项（保持原有结构和属性名完全一致）
  const NAV_TABS = [
    { id: 'generator', icon: LayoutGrid, label: '图纸生成与画板', shortLabel: '图纸' },
    { id: 'diy', icon: Brush, label: 'DIY 自由画板', shortLabel: '画板' },
    { id: 'gallery', icon: Globe, label: '图纸广场', shortLabel: '广场' },
    { id: 'journal', icon: BookHeart, label: '拼豆创作日记', shortLabel: '日记' },
    { id: 'inventory', icon: PackageSearch, label: '云端库存大厅', shortLabel: '库存' },
    { id: 'order', icon: ClipboardList, label: '接单与算料', shortLabel: '接单' },
    { id: 'pinboard', icon: Grid, label: '沉浸拼豆助手', shortLabel: '助手' }
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Toast message={toastMsg} />

      {dialog && (
        <ConfirmDialog
          isOpen={true}
          {...dialog}
          onCancel={() => setDialog(null)}
        />
      )}

      <header className="bg-white border-b border-slate-200 sticky top-0 z-[100] shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-14 md:h-16">
            <div className="flex items-center">
              <Sparkles className="w-6 h-6 md:w-8 md:h-8 text-indigo-600 mr-2 md:mr-3" />
              <h1 className="text-lg md:text-xl font-black text-slate-800 tracking-tight">半墨の工作台</h1>
            </div>
            
            <div className="flex items-center gap-2 md:gap-4">
              <span className="text-sm font-bold text-slate-600 hidden md:inline-block">嗨，{supabaseHook.accountName}</span>

              <button
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-full transition-colors flex items-center"
                title={theme === 'dark' ? '切换到浅色' : '切换到深色'}
                aria-label="切换深色模式"
              >
                {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </button>
              
              <button 
                onClick={handleForceRefresh} 
                className="p-2 text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-full transition-colors flex items-center" 
                title="清除缓存并拉取最新版本"
              >
                <RefreshCw className="w-5 h-5" />
                <span className="hidden sm:inline ml-1.5 text-sm font-bold">更新网页</span>
              </button>

              <button onClick={supabaseHook.logout} className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-full transition-colors" title="退出登录">
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        <div className="hidden md:block bg-slate-100/50 border-t border-slate-200 px-2 md:px-0">
          <div className="max-w-7xl mx-auto flex space-x-2 lg:space-x-4 p-2 px-6 overflow-x-auto scrollbar-none">
            {NAV_TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                className={`flex items-center px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap shrink-0 ${activeTab === tab.id
                  ? 'bg-white text-indigo-600 shadow-sm border border-slate-200'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/50'
                  }`}
              >
                <tab.icon className={`w-4 h-4 mr-2 ${activeTab === tab.id ? 'text-indigo-500' : 'text-slate-400'}`} />
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className={`flex-1 max-w-7xl mx-auto w-full p-4 sm:p-6 lg:p-8 relative ${isBottomNavHidden ? 'pb-4' : 'pb-20 md:pb-8'}`}>
        <Suspense fallback={<TabFallback />}>
        {activeTab === 'generator' && (
          <GeneratorTab
            generatorHook={generatorHook}
            onUploadImage={handleImageUpload}
            onOpenCrop={() => setShowCropper(true)}
            onExport={() => {
              showToast("⏳ 正在准备高清图纸...");
              setTimeout(() => showToast("✨ 下载已触发！"), 1000);
            }}
            openColorPicker={openColorPicker}
          />
        )}

        {activeTab === 'diy' && (
          <DiyTab
            showToast={showToast}
            setDialog={setDialog}
            openColorPicker={openColorPicker}
            setTabInterceptor={setTabInterceptor}
            setIsBottomNavHidden={setIsBottomNavHidden}
            supabase={supabaseHook.supabase}
            roomKey={supabaseHook.roomKey}
          />
        )}

        {activeTab === 'gallery' && (
          <GalleryTab
            supabase={supabaseHook.supabase}
            roomKey={supabaseHook.roomKey}
            showToast={showToast}
            onSwitchToDiy={() => handleTabChange('diy')} 
            setDialog={setDialog} 
          />
        )}

        {activeTab === 'journal' && (
          <JournalTab
            supabase={supabaseHook.supabase}
            roomKey={supabaseHook.roomKey}
            journalEntries={supabaseHook.journalEntries}
            setJournalEntries={supabaseHook.setJournalEntries}
            journalHasMore={supabaseHook.journalHasMore}
            loadMoreJournals={supabaseHook.loadMoreJournals}
            showToast={showToast}
            setDialog={setDialog}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryTab
            inventory={supabaseHook.inventory}
            inventoryLogs={supabaseHook.inventoryLogs}
            logsHasMore={supabaseHook.logsHasMore}
            loadMoreLogs={supabaseHook.loadMoreLogs}
            syncInventoryData={supabaseHook.syncInventoryData}
            logInventoryAction={supabaseHook.logInventoryAction}
            apiKeys={supabaseHook.apiKeys}
            setApiKeys={supabaseHook.setApiKeys}
            saveApiConfigToDb={supabaseHook.saveApiConfigToDb}
            showToast={showToast}
            setDialog={setDialog}
            openColorPicker={openColorPicker}
          />
        )}

        {activeTab === 'order' && (
          <OrderTab
            supabase={supabaseHook.supabase}
            roomKey={supabaseHook.roomKey}
            inventory={supabaseHook.inventory}
            syncInventoryData={supabaseHook.syncInventoryData}
            logInventoryAction={supabaseHook.logInventoryAction}
            showToast={showToast}
            setDialog={setDialog}
          />
        )}

        {/* ✨ 4. 新增 PinBoard 组件的渲染判定 */}
        {activeTab === 'pinboard' && (
          <PinBoardTab showToast={showToast} />
        )}
        </Suspense>
      </main>

      {!isBottomNavHidden && (
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 z-[100] flex justify-around items-center shadow-[0_-10px_20px_rgba(0,0,0,0.04)] px-1 pt-1.5"
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 8px)' }}
        >
          {NAV_TABS.map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                className="flex flex-col items-center justify-center flex-1 py-1 transition-all"
              >
                <div className={`p-1.5 rounded-full mb-0.5 transition-all duration-300 ${isActive ? 'bg-indigo-100 scale-110' : ''}`}>
                  <tab.icon className={`w-5 h-5 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                </div>
                <span className={`text-[10px] font-bold ${isActive ? 'text-indigo-600' : 'text-slate-500'}`}>
                  {tab.shortLabel}
                </span>
              </button>
            );
          })}
        </nav>
      )}

      {showCropper && cropperSrc && (
        <ImageCropper
          src={cropperSrc}
          onCrop={(croppedDataUrl) => {
            generatorHook.applyNewImage(croppedDataUrl);
            setShowCropper(false);
          }}
          onCancel={() => setShowCropper(false)}
        />
      )}

      <ColorPickerModal
        config={colorPickerConfig}
        onClose={closeColorPicker}
        searchQuery={colorPickerConfig.searchQuery}
        onSearchChange={(q) => setColorPickerConfig(prev => ({ ...prev, searchQuery: q }))}
        tempSelectedColors={colorPickerConfig.tempSelectedColors}
        colorStats={generatorHook.colorStats}
        onColorClick={handleColorClick}
        onConfirmExclude={() => {
          generatorHook.setExcludedColors(colorPickerConfig.tempSelectedColors);
          closeColorPicker();
          showToast("✨ 已过滤指定色号，图纸将重新生成");
        }}
        onConfirmMulti={() => {
          if (colorPickerConfig.callback) {
            colorPickerConfig.callback(colorPickerConfig.tempSelectedColors);
          }
          closeColorPicker();
        }}
      />
    </div>
  );
}