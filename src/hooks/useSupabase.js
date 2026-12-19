import { useState, useEffect, useCallback, useRef } from 'react';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../constants/config'; 
import { createClient } from '@supabase/supabase-js';

/* 分页大小：默认只拉最近这些，点「加载更多」再翻页 */
const JOURNAL_PAGE = 30;
const LOGS_PAGE = 80;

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

  // 1. 初始化 Supabase 实例
  useEffect(() => {
    if (SUPABASE_URL !== 'YOUR_SUPABASE_PROJECT_URL') {
      const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      setSupabase(client);
    }
  }, []);

  // 监听官方 Auth 状态流
  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) {
            setRoomKey(session.user.id);
            setAccountName(session.user.email.split('@')[0]);
            localStorage.setItem('perler-room-key', session.user.id);
        }
    });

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

  // 2. 分页拉取：默认只拿最近 N 条，点“加载更多”再翻
  const journalLimitRef = useRef(JOURNAL_PAGE);
  const logLimitRef = useRef(LOGS_PAGE);
  const [journalHasMore, setJournalHasMore] = useState(false);
  const [logsHasMore, setLogsHasMore] = useState(false);

  const fetchJournals = useCallback(async () => {
    if (!supabase || !roomKey) return;
    const limit = journalLimitRef.current;
    const { data, error } = await supabase
      .from('perler_journals').select('*').eq('room_key', roomKey)
      .order('created_at', { ascending: false }).limit(limit);
    if (!error && data) {
      setJournalEntries(data.map(d => ({
        id: d.id, roomKey: d.room_key, patternImage: d.pattern_image,
        finishedImage: d.finished_image, date: d.date, notes: d.notes,
        tags: d.tags || [], createdAt: d.created_at
      })));
      setJournalHasMore(data.length >= limit);
    }
  }, [supabase, roomKey]);

  const fetchLogs = useCallback(async () => {
    if (!supabase || !roomKey) return;
    const limit = logLimitRef.current;
    const { data, error } = await supabase
      .from('perler_inventory_logs').select('*').eq('room_key', roomKey)
      .order('created_at', { ascending: false }).limit(limit);
    if (!error && data) {
      setInventoryLogs(data);
      setLogsHasMore(data.length >= limit);
    }
  }, [supabase, roomKey]);

  const loadMoreJournals = useCallback(() => {
    journalLimitRef.current += JOURNAL_PAGE;
    return fetchJournals();
  }, [fetchJournals]);

  const loadMoreLogs = useCallback(() => {
    logLimitRef.current += LOGS_PAGE;
    return fetchLogs();
  }, [fetchLogs]);

  // 3. 核心数据拉取与实时订阅
  useEffect(() => {
    if (!supabase || !roomKey) return;

    const fetchInventory = async () => { 
      const { data, error } = await supabase.from('perler_inventory').select('stock').eq('room_key', roomKey).single(); 
      if (!error && data && data.stock) setInventory(data.stock); 
    };

    fetchJournals(); 
    fetchInventory(); 
    fetchLogs();

    const journalSub = supabase.channel('custom-journal-channel').on('postgres_changes', { event: '*', schema: 'public', table: 'perler_journals', filter: `room_key=eq.${roomKey}` }, () => fetchJournals()).subscribe();
    const inventorySub = supabase.channel('custom-inventory-channel').on('postgres_changes', { event: '*', schema: 'public', table: 'perler_inventory', filter: `room_key=eq.${roomKey}` }, (payload) => { if (payload.new && payload.new.stock) setInventory(payload.new.stock); }).subscribe();

    const logsSub = supabase.channel('custom-logs-channel').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'perler_inventory_logs', filter: `room_key=eq.${roomKey}` }, (payload) => { setInventoryLogs(prev => [payload.new, ...prev]); }).subscribe();

    return () => { 
      supabase.removeChannel(journalSub); 
      supabase.removeChannel(inventorySub); 
      supabase.removeChannel(logsSub); 
    };
  }, [supabase, roomKey, fetchJournals, fetchLogs]);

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
    
    try {
      const shortName = em.split('@')[0];
      localStorage.setItem('perler-room-key', 'local-offline-mode');
      localStorage.setItem('perler-account-name', shortName);
      setRoomKey('local-offline-mode'); 
      setAccountName(shortName); 
      showToast("⚠️ 未配置云端，进入单机模式。");
    } catch(err) {}
  };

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
        // 🚀 3. 移除了本地单机模式写入日志时的 .slice(0, 50) 截断限制
        setInventoryLogs(prev => [{ id: Date.now().toString(), ...newLog }, ...prev]);
    }
  };

  return {
    supabase, roomKey, accountName,
    journalEntries, setJournalEntries, inventory, inventoryLogs,
    journalHasMore, loadMoreJournals, logsHasMore, loadMoreLogs,
    login, logout, syncInventoryData, logInventoryAction
  };
};