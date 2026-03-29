import { useState, useEffect, useCallback } from 'react';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../constants/config'; 
import { createClient } from '@supabase/supabase-js';

export const useSupabase = (showToast) => {
  const [supabase, setSupabase] = useState(null);
  const [roomKey, setRoomKey] = useState(() => localStorage.getItem('perler-room-key'));
  const [accountName, setAccountName] = useState(() => localStorage.getItem('perler-account-name'));
  
  const [journalEntries, setJournalEntries] = useState(() => { 
    try { const saved = localStorage.getItem('perler-couples-journal'); return saved ? JSON.parse(saved) : []; } 
    catch (e) { return []; } 
  });
  
  const [inventory, setInventory] = useState(() => { 
    try { const saved = localStorage.getItem('perler-inventory'); return saved ? JSON.parse(saved) : {}; } 
    catch(e) { return {}; } 
  });
  
  const [inventoryLogs, setInventoryLogs] = useState(() => { 
    try { const saved = localStorage.getItem('perler-inventory-logs'); return saved ? JSON.parse(saved) : []; } 
    catch(e) { return []; } 
  });

  const [apiKeys, setApiKeys] = useState({ removebg: '', zhipu: '', qwen: '' });

  // 1. 初始化 Supabase 实例
  useEffect(() => {
    if (SUPABASE_URL !== 'YOUR_SUPABASE_PROJECT_URL') {
      const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      setSupabase(client);
    }
  }, []);

  // === 🚀 核心改造 A：监听官方 Auth 状态流 ===
  useEffect(() => {
    if (!supabase) return;

    // 获取当前可用会话
    supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) {
            setRoomKey(session.user.id);
            setAccountName(session.user.email.split('@')[0]);
            localStorage.setItem('perler-room-key', session.user.id);
        }
    });

    // 实时监听登入/登出事件
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        if (session) {
            setRoomKey(session.user.id);
            setAccountName(session.user.email.split('@')[0]);
            localStorage.setItem('perler-room-key', session.user.id);
        } else {
            setRoomKey(null);
            setAccountName(null);
            localStorage.removeItem('perler-room-key');
        }
    });

    return () => subscription.unsubscribe();
  }, [supabase]);

  // 2. 核心数据拉取与实时订阅
  useEffect(() => {
    if (!supabase || !roomKey) return;

    const fetchJournals = async () => {
      const { data, error } = await supabase.from('perler_journals').select('*').eq('room_key', roomKey).order('created_at', { ascending: false });
      if (!error && data) {
        setJournalEntries(data.map(d => ({ 
          id: d.id, roomKey: d.room_key, patternImage: d.pattern_image, 
          finishedImage: d.finished_image, date: d.date, notes: d.notes, 
          tags: d.tags || [], createdAt: d.created_at 
        })));
      }
    };

    const fetchInventory = async () => { 
      const { data, error } = await supabase.from('perler_inventory').select('stock').eq('room_key', roomKey).single(); 
      if (!error && data && data.stock) setInventory(data.stock); 
    };

    const fetchApiConfigs = async () => {
      const { data, error } = await supabase.from('perler_api_configs').select('*').eq('room_key', roomKey);
      if (!error && data) { 
        const fetchedKeys = { removebg: '', zhipu: '', qwen: '' }; 
        data.forEach(item => { if (item.provider_name) fetchedKeys[item.provider_name] = item.api_key || ''; }); 
        setApiKeys(prev => ({ ...prev, ...fetchedKeys })); 
      }
    };

    const fetchLogs = async () => { 
      const { data, error } = await supabase.from('perler_inventory_logs').select('*').eq('room_key', roomKey).order('created_at', { ascending: false }).limit(50);
      if (!error && data) setInventoryLogs(data); 
    };
    
    fetchJournals(); 
    fetchInventory(); 
    fetchApiConfigs(); 
    fetchLogs();

    // 实时订阅通道
    const journalSub = supabase.channel('custom-journal-channel').on('postgres_changes', { event: '*', schema: 'public', table: 'perler_journals', filter: `room_key=eq.${roomKey}` }, () => fetchJournals()).subscribe();
    const inventorySub = supabase.channel('custom-inventory-channel').on('postgres_changes', { event: '*', schema: 'public', table: 'perler_inventory', filter: `room_key=eq.${roomKey}` }, (payload) => { if (payload.new && payload.new.stock) setInventory(payload.new.stock); }).subscribe();
    const logsSub = supabase.channel('custom-logs-channel').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'perler_inventory_logs', filter: `room_key=eq.${roomKey}` }, (payload) => { setInventoryLogs(prev => [payload.new, ...prev].slice(0, 50)); }).subscribe();
    const configSub = supabase.channel('custom-config-channel').on('postgres_changes', { event: '*', schema: 'public', table: 'perler_api_configs', filter: `room_key=eq.${roomKey}` }, (payload) => { 
        const newConfig = payload.new; 
        if (newConfig && newConfig.provider_name) { setApiKeys(prev => ({...prev, [newConfig.provider_name]: newConfig.api_key})); } 
    }).subscribe();

    return () => { 
      supabase.removeChannel(journalSub); 
      supabase.removeChannel(inventorySub); 
      supabase.removeChannel(logsSub); 
      supabase.removeChannel(configSub); 
    };
  }, [supabase, roomKey]);

  // 3. 离线/本地存储后备方案
  useEffect(() => {
    if (!supabase) {
      try {
        localStorage.setItem('perler-couples-journal', JSON.stringify(journalEntries));
        localStorage.setItem('perler-inventory', JSON.stringify(inventory));
        localStorage.setItem('perler-inventory-logs', JSON.stringify(inventoryLogs));
      } catch (e) { console.error("Storage Error:", e); }
    }
  }, [journalEntries, inventory, inventoryLogs, supabase]);

  // ================= 核心操作方法 =================

  // === 🚀 核心改造 B：全面接管官方 Auth 登录 API ===
  const login = async (email, password) => {
    const em = email.toLowerCase().trim(); 
    if(!em || !password) return;

    if (supabase) {
        const { error } = await supabase.auth.signInWithPassword({
            email: em,
            password: password,
        });

        if (error) {
            let errorMsg = "登录失败，请检查账号密码";
            if (error.message.includes('Invalid login credentials')) errorMsg = "账号或密码错误！";
            if (error.message.includes('Email not confirmed')) errorMsg = "您的邮箱尚未验证！";
            return showToast(`⚠️ ${errorMsg}`);
        }
        
        showToast("✨ 欢迎回到拼豆工作台！");
        return;
    }
    
    // 无后端的纯本地降级模式
    try {
      const shortName = em.split('@')[0];
      localStorage.setItem('perler-room-key', 'local-offline-mode');
      localStorage.setItem('perler-account-name', shortName);
      setRoomKey('local-offline-mode'); 
      setAccountName(shortName); 
      showToast("⚠️ 未配置云端，进入单机模式。");
    } catch(err) {}
  };

  // === 🚀 核心改造 C：安全退出 ===
  const logout = useCallback(async () => {
    if (supabase) {
        await supabase.auth.signOut();
    } else {
        localStorage.removeItem('perler-room-key'); 
        localStorage.removeItem('perler-account-name');
        setRoomKey(null); 
        setAccountName(null); 
    }
    setJournalEntries([]); 
    setInventory({}); 
    setInventoryLogs([]);
    showToast("已安全退出工作台");
  }, [supabase, showToast]);

  // 同步库存数据
  const syncInventoryData = async (newStock) => {
    setInventory(newStock);
    if (supabase && roomKey) {
        try { 
          const { error } = await supabase.from('perler_inventory').upsert({ room_key: roomKey, stock: newStock }, { onConflict: 'room_key' });
          if (error) throw error; 
        } 
        catch (err) { 
          console.error("Inventory sync failed", err);
          showToast("⚠️ 库存同步云端失败"); 
        }
    } else { 
        localStorage.setItem('perler-inventory', JSON.stringify(newStock)); 
    }
  };

  // 写入库存日志
  const logInventoryAction = async (actionType, message, changes = null) => {
    const newLog = { 
        room_key: roomKey, 
        action_type: actionType, 
        message: message, 
        color_changes: changes || {}, 
        created_at: new Date().toISOString() 
    };
    if (supabase) { 
        try { await supabase.from('perler_inventory_logs').insert([newLog]); } 
        catch (e) { console.error("Log write failed", e); } 
    } else { 
        setInventoryLogs(prev => [{ id: Date.now().toString(), ...newLog }, ...prev].slice(0, 50));
    }
  };

  // 保存 API Config
  const saveApiConfigToDb = async (provider, key, extra = {}) => { 
      if (supabase && roomKey) { 
          try { 
              await supabase.from('perler_api_configs').upsert(
                  { room_key: roomKey, provider_name: provider, api_key: key, extra_config: extra, updated_at: new Date().toISOString() }, 
                  { onConflict: 'room_key, provider_name' }
              );
          } catch (e) { console.error("API config save failed", e); } 
      } 
  };

  return {
    supabase, roomKey, accountName, apiKeys, setApiKeys,
    journalEntries, setJournalEntries, inventory, inventoryLogs,
    login, logout, syncInventoryData, logInventoryAction, saveApiConfigToDb
  };
};