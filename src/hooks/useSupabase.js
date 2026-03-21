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

  // 1. 初始化 Supabase 实例 [cite: 113]
  // 推荐使用 npm 模块的方式引入，这里保留了安全的 client 创建逻辑
  useEffect(() => {
    if (SUPABASE_URL !== 'YOUR_SUPABASE_PROJECT_URL') {
      const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      setSupabase(client);
    }
  }, []);

  // 2. 核心数据拉取与实时订阅 [cite: 114, 119]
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

    // 实时订阅通道 [cite: 119, 120, 121, 122]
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

  // 3. 离线/本地存储后备方案 [cite: 124]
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

  // 登录鉴权逻辑 [cite: 416, 417, 418, 419, 420, 421]
  const login = async (email, password) => {
    const em = email.toLowerCase().trim(); 
    if(!em || !password) return;

    if (supabase) {
      try {
          const { data, error } = await supabase.from('users_whitelist').select('*').eq('email', em).maybeSingle();
          if (error || !data) return showToast("⚠️ 当前工作台为私有专属，您的账号未在邀请名单中。");
          if (!data.password) return showToast("⚠️ 该账号尚未配置专属密码，请管理员在后台进行设置！");
          if (data.password !== password) return showToast("⚠️ 密码错误，请核对您的密码！");
      } catch (err) { 
          return showToast("⚠️ 验证失败，请检查网络连接或数据库结构。"); 
      }
    }
    
    try {
      const msgUint8 = new TextEncoder().encode(em + ':' + password);
      const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
      const hashHex = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
      const shortName = em.split('@')[0];
      
      localStorage.setItem('perler-room-key', hashHex);
      localStorage.setItem('perler-account-name', shortName);
      setRoomKey(hashHex); 
      setAccountName(shortName); 
      showToast(supabase ? "✨ 欢迎来到拼豆工作台！" : "⚠️ 未配置 Supabase，数据将仅保存在本机。");
    } catch(err) { 
      showToast("登录校验发生错误");
    }
  };

  // 退出登录 [cite: 125]
  const logout = useCallback(() => {
    localStorage.removeItem('perler-room-key'); 
    localStorage.removeItem('perler-account-name');
    setRoomKey(null); 
    setAccountName(null); 
    setJournalEntries([]); 
    setInventory({}); 
    setInventoryLogs([]);
    showToast("已安全退出工作台");
  }, [showToast]);

  // 同步库存数据 [cite: 312, 313, 314, 315]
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

  // 写入库存日志 [cite: 126, 127, 128]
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

  // 保存 API Config [cite: 134, 135]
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
    supabase,
    roomKey,
    accountName,
    apiKeys,
    setApiKeys,
    journalEntries,
    setJournalEntries,
    inventory,
    inventoryLogs,
    login,
    logout,
    syncInventoryData,
    logInventoryAction,
    saveApiConfigToDb
  };
};