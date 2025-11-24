
import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { 
  Activity, 
  Users, 
  Clock, 
  DollarSign, 
  Zap, 
  Trophy, 
  Eye, 
  Heart, 
  Terminal,
  History,
  FileText,
  FileCode,
  Trash2,
  Upload,
  AlertCircle,
  CheckCircle,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  MessageSquare,
  Calendar,
  Image as ImageIcon,
  Database,
  Layers,
  ChevronRight,
  Play,
  Pause,
  Award,
  Star,
  Youtube,
  X,
  Split,
  BarChart3,
  Edit2,
  Save,
  Download
} from 'lucide-react';
import { analyzeSpectacle } from './services/geminiService';
import { exportToCSV, exportToHTML, exportHistoryToCSV, exportHistoryToHTML } from './services/exportService';
import { SpectacleData, AnalysisState, HistoryItem, BulkAnalysisItem, BatchTask } from './types';
import { PLACEHOLDER_INPUT } from './constants';
import { ScoreCard } from './components/ScoreCard';
import { AnalysisChart } from './components/AnalysisChart';
import { SpectacleMeter } from './components/SpectacleMeter';

// --- Helper Functions ---

const parseVideoLength = (lengthStr: string): number => {
  if (!lengthStr) return 0;
  const mMatch = lengthStr.match(/(\d+)\s*m/i);
  const sMatch = lengthStr.match(/(\d+)\s*s/i);
  let minutes = mMatch ? parseInt(mMatch[1], 10) : 0;
  const seconds = sMatch ? parseInt(sMatch[1], 10) : 0;
  if (seconds >= 30) minutes += 1;
  else if (minutes === 0 && seconds > 0) minutes = 0;
  return minutes;
};

const formatBeijingDate = (isoDateStr: string): string => {
  if (!isoDateStr) return '';
  try {
    return new Date(isoDateStr).toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).replace(/\//g, '-');
  } catch (e) {
    return isoDateStr;
  }
};

const parseMetric = (val: string | number | undefined): number => {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  return parseInt(val.toString().replace(/,/g, ''), 10) || 0;
};

// Helper: Check if a dimension meets High Spectacle criteria
// Condition A: Total Score >= 11
// Condition B: At least 2 indicators have Score >= 4
const isDimensionHigh = (scores: number[]): boolean => {
  const total = scores.reduce((a, b) => a + b, 0);
  const countHigh = scores.filter(s => s >= 4).length;
  return total >= 11 || countHigh >= 2;
};

// V5.0 Level Calculation
const calculateSpectacleLevel = (data: SpectacleData): SpectacleData => {
  // Define indicator groups
  const scoresA = [data.s1_1_score, data.s1_2_score, data.s1_3_machinery_score];
  const scoresB = [data.s2_1_venue_score, data.s2_2_set_score, data.s2_3_object_scale_score];
  const scoresC = [data.s3_1_danger_score, data.s3_2_score, data.s3_3_rarity_score];
  const scoresD = [data.s4_1_gamification_score, data.s4_2_drama_score, data.s4_3_impact_score];

  const hits = [
    isDimensionHigh(scoresA),
    isDimensionHigh(scoresB),
    isDimensionHigh(scoresC),
    isDimensionHigh(scoresD)
  ].filter(Boolean).length;

  let level: 'Basic' | 'Standard' | 'Blockbuster' | 'Epic' = 'Basic';
  if (hits === 0) level = 'Basic';
  else if (hits === 1) level = 'Standard';
  else if (hits <= 3) level = 'Blockbuster';
  else level = 'Epic';

  return {
    ...data,
    spectacle_level: level,
    high_score_count: hits
  };
};

function App() {
  // --- State ---
  // Default state is now BULK_VIEW
  const [state, setState] = useState<AnalysisState>(AnalysisState.BULK_VIEW);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>({
    key: 'date', // Default sort by date
    direction: 'desc',
  });

  const [batchTasks, setBatchTasks] = useState<BatchTask[]>([]);
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [selectedBatchItemId, setSelectedBatchItemId] = useState<string | null>(null);
  
  // Task Renaming State
  const [isEditingName, setIsEditingName] = useState(false);
  const [editingName, setEditingName] = useState("");
  
  const analyzingRef = useRef(false);

  // --- Effects ---
  useEffect(() => {
    const savedHistory = localStorage.getItem('spectacle_history');
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (e) { console.error(e); }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('spectacle_history', JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    const savedTasks = localStorage.getItem('spectacle_batch_tasks');
    if (savedTasks) {
      try {
        const parsed = JSON.parse(savedTasks);
        const sanitized = parsed.map((task: BatchTask) => ({
           ...task,
           status: task.status === 'PROCESSING' ? 'PAUSED' : task.status
        }));
        setBatchTasks(sanitized);
      } catch (e) { console.error(e); }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('spectacle_batch_tasks', JSON.stringify(batchTasks));
  }, [batchTasks]);

  // --- Sorting ---
  const getSortedList = <T,>(list: T[], config: { key: string; direction: 'asc' | 'desc' }, accessor: (item: T, key: string) => any) => {
    const sorted = [...list];
    sorted.sort((a, b) => {
      const aValue = accessor(a, config.key);
      const bValue = accessor(b, config.key);
      if (aValue < bValue) return config.direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return config.direction === 'asc' ? 1 : -1;
      return 0;
    });
    return sorted;
  };

  const sortedHistory = useMemo(() => {
    return getSortedList<HistoryItem>(history, sortConfig, (item, key) => {
       if (key === 'date' || key === 'timestamp') {
           // Prioritize Posted Date for sorting, fallback to Analysis Timestamp
           return item.data.metadata?.date_posted_iso ? new Date(item.data.metadata.date_posted_iso).getTime() : item.timestamp;
       }
       if (key === 'title') return item.data.video_title;
       if (key === 'views') return item.data.metadata?.views || 0;
       if (key === 'likes') return item.data.metadata?.likes || 0;
       if (key === 'spectacle_index') return (item.data as any).spectacle_index || (item.data as any).total_ssi || 0;
       if (key === 'level') return (item.data.high_score_count || 0);
       return (item.data as any)[key];
    });
  }, [history, sortConfig]);

  const handleSort = (key: string) => {
    setSortConfig((current) => ({
      key,
      direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  const renderSortIcon = (key: string) => {
    if (sortConfig.key !== key) return <ArrowUpDown className="w-3 h-3 ml-1 text-slate-300 opacity-50 group-hover:opacity-100" />;
    return sortConfig.direction === 'asc' 
      ? <ArrowUp className="w-3 h-3 ml-1 text-[#E54A42]" /> 
      : <ArrowDown className="w-3 h-3 ml-1 text-[#E54A42]" />;
  };

  // --- Handlers ---

  const deleteHistoryItem = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setHistory(prev => prev.filter(item => item.id !== id));
  };

  const clearAllHistory = () => {
    if (window.confirm("Delete All History?")) setHistory([]);
  };

  // --- CSV Parser ---
  const parseCSVLine = (text: string) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '"') inQuotes = !inQuotes;
      else if (char === ',' && !inQuotes) { result.push(current); current = ''; }
      else current += char;
    }
    result.push(current);
    return result.map(val => val.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
  };

  const mapCSVRowToMetadata = (headers: string[], row: string[]) => {
    const metadata: SpectacleData['metadata'] = {};
    let title = '';
    let csvId = '';
    let description = '';
    let transcript = '';
    let videoUrl = '';
    
    headers.forEach((header, index) => {
      const val = row[index] || '';
      const h = header.toLowerCase().trim();
      if (h === 'video title' || h === 'title') title = val;
      else if (h === 'id' || h === 'video id') { csvId = val; metadata.original_id = val; }
      else if (h === 'video length') { metadata.video_length_raw = val; metadata.video_length_minutes = parseVideoLength(val); }
      else if (h === 'date posted' || h === 'date') { metadata.date_posted_iso = val; metadata.date_posted_formatted = formatBeijingDate(val); }
      else if (h === 'number of likes' || h === 'likes') metadata.likes = parseMetric(val);
      else if (h === 'number of views' || h === 'views') metadata.views = parseMetric(val);
      else if (h === 'number of comments' || h === 'comments') metadata.comments = parseMetric(val);
      else if (h === 'transcript') { metadata.transcript = val; transcript = val; }
      else if (h === 'preview image' || h === 'thumbnail') metadata.preview_image = val;
      else if (h === 'video description' || h === 'description') { metadata.video_description = val; description = val; }
      else if (h === 'video url' || h === 'link') { videoUrl = val; }
    });
    return { title, csvId, description, transcript, metadata, videoUrl };
  };

  // --- Batch Handlers ---
  const handleBatchFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
      if (lines.length < 2) return;
      const headers = parseCSVLine(lines[0]);
      const newItems: BulkAnalysisItem[] = [];
      for (let i = 1; i < lines.length; i++) {
        const row = parseCSVLine(lines[i]);
        const rawData: Record<string, string> = {};
        headers.forEach((h, idx) => { rawData[h] = row[idx] || ''; });
        const { title, csvId } = mapCSVRowToMetadata(headers, row);
        newItems.push({
          id: `item-${Date.now()}-${i}`,
          csvId: csvId,
          title: title || rawData[headers[0]] || `Item ${i}`,
          status: 'PENDING',
          originalCsvData: rawData
        });
      }
      const newTask: BatchTask = {
        id: `task-${Date.now()}`,
        name: file.name.replace('.csv', ''),
        createdAt: Date.now(),
        items: newItems,
        status: 'PENDING',
        progress: { current: 0, total: newItems.length }
      };
      setBatchTasks(prev => [newTask, ...prev]);
      setActiveBatchId(newTask.id);
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const processBatchTask = async (taskId: string) => {
    setActiveBatchId(taskId);
    analyzingRef.current = true;
    setBatchTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: 'PROCESSING' } : t));
    const taskIndex = batchTasks.findIndex(t => t.id === taskId);
    if (taskIndex === -1) return;
    const taskItems = batchTasks[taskIndex].items;
    const itemsToProcess = taskItems.filter(i => i.status === 'PENDING' || i.status === 'ERROR');

    for (const item of itemsToProcess) {
      if (!analyzingRef.current) break;
      setBatchTasks(prev => {
        const newTasks = [...prev];
        const tIdx = newTasks.findIndex(t => t.id === taskId);
        if (tIdx !== -1) {
            const items = [...newTasks[tIdx].items];
            const iIdx = items.findIndex(it => it.id === item.id);
            if (iIdx !== -1) items[iIdx] = { ...items[iIdx], status: 'ANALYZING' };
            newTasks[tIdx] = { ...newTasks[tIdx], items };
        }
        return newTasks;
      });
      try {
        const raw = item.originalCsvData;
        const headers = Object.keys(raw);
        const rowValues = Object.values(raw) as string[];
        const { description, transcript, csvId, title, metadata: preMetadata, videoUrl } = mapCSVRowToMetadata(headers, rowValues);
        
        let prompt = `ID: ${csvId || item.id}\nVideo Title: ${title}\nVideo Description: ${description}\nTranscript: ${transcript}`;
        if (videoUrl) prompt += `\nVideo URL: ${videoUrl}`;
        
        // Use Gemini Service Directly
        let result = await analyzeSpectacle(prompt);
        result = calculateSpectacleLevel(result);

        const mergedData: SpectacleData = {
            ...result,
            metadata: { ...result.metadata, ...preMetadata, original_id: csvId }
        };
        setBatchTasks(prev => {
          const newTasks = [...prev];
          const tIdx = newTasks.findIndex(t => t.id === taskId);
          if (tIdx !== -1) {
              const items = [...newTasks[tIdx].items];
              const iIdx = items.findIndex(it => it.id === item.id);
              if (iIdx !== -1) { items[iIdx] = { ...items[iIdx], status: 'COMPLETE', data: mergedData }; }
              const completed = items.filter(i => i.status === 'COMPLETE').length;
              newTasks[tIdx] = { ...newTasks[tIdx], items, progress: { current: completed, total: items.length } };
          }
          return newTasks;
        });
        const histItem: HistoryItem = {
            id: crypto.randomUUID ? crypto.randomUUID() : `batch-${Date.now()}`,
            timestamp: Date.now(),
            inputText: prompt,
            data: mergedData
        };
        setHistory(prev => [histItem, ...prev]);
      } catch (e) {
        setBatchTasks(prev => {
            const newTasks = [...prev];
            const tIdx = newTasks.findIndex(t => t.id === taskId);
            if (tIdx !== -1) {
                const items = [...newTasks[tIdx].items];
                const iIdx = items.findIndex(it => it.id === item.id);
                if (iIdx !== -1) items[iIdx] = { ...items[iIdx], status: 'ERROR', error: 'Analysis Failed' };
                newTasks[tIdx] = { ...newTasks[tIdx], items };
            }
            return newTasks;
        });
      }
      await new Promise(r => setTimeout(r, 1000));
    }
    analyzingRef.current = false;
    setBatchTasks(prev => {
        const newTasks = [...prev];
        const t = newTasks.find(t => t.id === taskId);
        if (t) { t.status = t.items.every(i => i.status === 'COMPLETE') ? 'COMPLETE' : 'PAUSED'; }
        return newTasks;
    });
  };

  const pauseBatchTask = (taskId: string) => {
    analyzingRef.current = false;
    setBatchTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: 'PAUSED' } : t));
  };
  const deleteBatchTask = (taskId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if(confirm("Delete Task?")) {
        setBatchTasks(prev => prev.filter(t => t.id !== taskId));
        if (activeBatchId === taskId) setActiveBatchId(null);
    }
  };
  
  // Save As Handlers
  const handleBatchExportCSVAs = (task: BatchTask) => {
      const filename = prompt("Enter filename for CSV export:", task.name);
      if (filename === null) return; // Cancelled
      
      const completedItems = task.items.filter(i => i.status === 'COMPLETE' && i.data).map(i => ({
          id: i.id, timestamp: task.createdAt, inputText: JSON.stringify(i.originalCsvData), data: i.data!
      } as HistoryItem));
      if (completedItems.length === 0) { alert("No Data"); return; }
      exportHistoryToCSV(completedItems, filename.replace(/[^a-z0-9\s-_]/gi, '_'));
  };
  
  const handleBatchExportHTMLAs = (task: BatchTask) => {
      const filename = prompt("Enter filename for HTML export:", task.name);
      if (filename === null) return; // Cancelled
      
      const completedItems = task.items.filter(i => i.status === 'COMPLETE' && i.data).map(i => ({
          id: i.id, timestamp: task.createdAt, inputText: JSON.stringify(i.originalCsvData), data: i.data!
      } as HistoryItem));
      if (completedItems.length === 0) { alert("No Data"); return; }
      exportHistoryToHTML(completedItems, filename.replace(/[^a-z0-9\s-_]/gi, '_'));
  };

  // Task Name Editing
  const saveTaskName = () => {
      if (activeBatchId && editingName.trim()) {
          setBatchTasks(prev => prev.map(t => t.id === activeBatchId ? { ...t, name: editingName.trim() } : t));
      }
      setIsEditingName(false);
  };

  const handleMergeMetadata = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const metadataMap = new Map<string, SpectacleData['metadata']>();
      let updateCount = 0;
      if (file.name.toLowerCase().endsWith('.json')) {
        try {
          const json = JSON.parse(text);
          const items = Array.isArray(json) ? json : [json];
          items.forEach((item: any) => {
            const title = item["Video Title"] || item["title"];
            if (title) {
               const metadata: SpectacleData['metadata'] = {};
               if(item["Video Length"]) { metadata.video_length_raw = item["Video Length"]; metadata.video_length_minutes = parseVideoLength(item["Video Length"]); }
               if(item["Date Posted"]) { metadata.date_posted_iso = item["Date Posted"]; metadata.date_posted_formatted = formatBeijingDate(item["Date Posted"]); }
               if(item["Number of Likes"]) metadata.likes = parseMetric(item["Number of Likes"]);
               if(item["Number of Views"]) metadata.views = parseMetric(item["Number of Views"]);
               if(item["Number of Comments"]) metadata.comments = parseMetric(item["Number of Comments"]);
               metadataMap.set(title.trim(), metadata);
            }
          });
        } catch (err) { alert("JSON Error"); return; }
      } else {
        const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
        const headers = parseCSVLine(lines[0]);
        for (let i = 1; i < lines.length; i++) {
          const row = parseCSVLine(lines[i]);
          const { title, metadata } = mapCSVRowToMetadata(headers, row);
          if (title) metadataMap.set(title.trim(), metadata);
        }
      }
      const newHistory = history.map(item => {
        const matchMeta = metadataMap.get(item.data.video_title.trim());
        if (matchMeta) {
          updateCount++;
          return { ...item, data: { ...item.data, metadata: { ...item.data.metadata, ...matchMeta } } };
        }
        return item;
      });
      setHistory(newHistory);
      alert(`Updated ${updateCount} records.`);
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const switchTab = (tab: 'batch' | 'history') => {
    if (tab === 'batch') setState(AnalysisState.BULK_VIEW);
    else if (tab === 'history') setState(AnalysisState.HISTORY_VIEW);
  };
  const getActiveTab = () => {
    if (state === AnalysisState.HISTORY_VIEW) return 'history';
    return 'batch';
  };

  // --- Render ---
  const renderYoutubeEmbed = (id: string) => (
    <div className="w-full aspect-video bg-black rounded-2xl overflow-hidden shadow-lg mb-6">
      <iframe width="100%" height="100%" src={`https://www.youtube.com/embed/${id}`} title="YT" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen></iframe>
    </div>
  );

  const getLevelColor = (l: string) => {
        switch(l) {
            case 'Basic': return 'bg-slate-100 text-slate-600 border-slate-200';
            case 'Standard': return 'bg-emerald-50 text-emerald-600 border-emerald-200';
            case 'Blockbuster': return 'bg-orange-50 text-orange-600 border-orange-200';
            case 'Epic': return 'bg-red-50 text-[#E54A42] border-red-200';
            default: return 'bg-slate-100';
        }
    }

  const renderBatchList = () => (
    <div className="animate-fade-in space-y-6">
        <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-slate-900">Batch Tasks</h2>
            <label className="px-4 py-2 bg-[#E54A42] text-white rounded-lg font-bold shadow-lg hover:shadow-red-300 cursor-pointer flex items-center gap-2">
                <Upload className="w-4 h-4" /> New Task (CSV)
                <input type="file" accept=".csv" className="hidden" onChange={handleBatchFileUpload} />
            </label>
        </div>
        {batchTasks.length === 0 ? (
             <div className="text-center py-20 border-2 border-dashed border-slate-200 rounded-2xl">
                 <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                     <Layers className="w-8 h-8" />
                 </div>
                 <h3 className="text-slate-500 font-bold">No Tasks Found</h3>
                 <p className="text-slate-400 text-sm mt-2">Upload a CSV file to start analyzing videos in bulk.</p>
             </div>
        ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {batchTasks.map(task => (
                    <div key={task.id} onClick={() => setActiveBatchId(task.id)} className="bg-white border border-slate-200 rounded-xl p-5 cursor-pointer hover:shadow-md transition-all group relative overflow-hidden">
                        <div className={`absolute left-0 w-1 h-full ${task.status === 'COMPLETE' ? 'bg-green-500' : task.status === 'PROCESSING' ? 'bg-blue-500 animate-pulse' : 'bg-slate-300'}`} />
                        <div className="flex justify-between items-start mb-3">
                            <h3 className="font-bold text-slate-800 truncate max-w-[180px]">{task.name}</h3>
                            <button onClick={(e) => deleteBatchTask(task.id, e)} className="text-slate-300 hover:text-red-500 p-1"><Trash2 className="w-4 h-4" /></button>
                        </div>
                        <div className="space-y-2">
                            <div className="flex justify-between text-xs text-slate-500">
                                <span>{new Date(task.createdAt).toLocaleDateString()}</span>
                                <span className={task.status === 'PROCESSING' ? 'text-blue-500' : task.status === 'COMPLETE' ? 'text-green-600' : ''}>{task.status}</span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-1.5"><div className={`h-1.5 rounded-full transition-all duration-500 ${task.status === 'COMPLETE' ? 'bg-green-500' : 'bg-[#E54A42]'}`} style={{ width: `${(task.progress.current / task.progress.total) * 100}%` }}></div></div>
                        </div>
                    </div>
                ))}
            </div>
        )}
    </div>
  );

  const renderBatchDashboard = () => {
    const task = batchTasks.find(t => t.id === activeBatchId);
    if (!task) return null;
    const completedItems = task.items.filter(i => i.status === 'COMPLETE' && i.data);
    const avgScore = completedItems.length ? (completedItems.reduce((acc, curr) => acc + (curr.data?.total_ssi || 0), 0) / completedItems.length) : 0;
    const maxScoreItem = completedItems.reduce((prev, current) => (prev.data?.total_ssi || 0) > (current.data?.total_ssi || 0) ? prev : current, completedItems[0] || null);
    const totalViews = completedItems.reduce((acc, curr) => acc + (curr.data?.metadata?.views || 0), 0);
    
    // Calculate Level Breakdown
    const levelCounts = {
        Epic: 0,
        Blockbuster: 0,
        Standard: 0,
        Basic: 0
    };
    completedItems.forEach(item => {
        if (item.data?.spectacle_level) {
            levelCounts[item.data.spectacle_level]++;
        }
    });

    const sortedItems = getSortedList<BulkAnalysisItem>(task.items, sortConfig, (item, key) => {
        if (!item.data) return 0;
        if (key === 'date' || key === 'timestamp') return item.data.metadata?.date_posted_iso ? new Date(item.data.metadata.date_posted_iso).getTime() : 0;
        if (key === 'views') return item.data.metadata?.views || 0;
        if (key === 'likes') return item.data.metadata?.likes || 0;
        if (key === 'title') return item.title;
        if (key === 'spectacle_index') return item.data.total_ssi;
        if (key === 'level') return item.data.spectacle_level || ''; 
        return 0;
    });

    return (
        <div className="animate-fade-in space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div className="flex items-center gap-2 text-sm text-slate-500">
                    <span className="cursor-pointer hover:text-[#E54A42]" onClick={() => { setActiveBatchId(null); setIsEditingName(false); }}>Tasks</span>
                    <ChevronRight className="w-4 h-4" />
                    {isEditingName ? (
                        <div className="flex items-center gap-1">
                            <input 
                                value={editingName} 
                                onChange={(e) => setEditingName(e.target.value)} 
                                className="border border-slate-300 rounded px-2 py-0.5 text-sm font-bold text-slate-900 focus:outline-none focus:border-[#E54A42]"
                                autoFocus
                                onKeyDown={(e) => e.key === 'Enter' && saveTaskName()}
                            />
                            <button onClick={saveTaskName} className="p-1 text-green-600 hover:bg-green-50 rounded"><CheckCircle className="w-4 h-4"/></button>
                            <button onClick={() => setIsEditingName(false)} className="p-1 text-red-500 hover:bg-red-50 rounded"><X className="w-4 h-4"/></button>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2 group">
                             <span className="font-bold text-slate-900">{task.name}</span>
                             <button onClick={() => { setIsEditingName(true); setEditingName(task.name); }} className="text-slate-300 hover:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity"><Edit2 className="w-3 h-3" /></button>
                        </div>
                    )}
                </div>
                <div className="flex gap-2">
                    <div className="flex gap-1">
                        <button onClick={() => handleBatchExportCSVAs(task)} className="px-3 py-2 bg-white border border-slate-200 text-xs font-bold rounded-lg hover:text-[#E54A42] flex items-center gap-1" title="Save CSV As...">
                            <Download className="w-3 h-3" /> CSV
                        </button>
                        <button onClick={() => handleBatchExportHTMLAs(task)} className="px-3 py-2 bg-white border border-slate-200 text-xs font-bold rounded-lg hover:text-[#E54A42] flex items-center gap-1" title="Save HTML As...">
                            <Download className="w-3 h-3" /> HTML
                        </button>
                    </div>
                    {task.status !== 'COMPLETE' && (
                        task.status === 'PROCESSING' ? 
                        <button onClick={() => pauseBatchTask(task.id)} className="px-4 py-2 bg-yellow-50 text-yellow-700 border border-yellow-200 rounded-lg text-sm font-bold">Pause</button> : 
                        <button onClick={() => processBatchTask(task.id)} className="px-4 py-2 bg-[#E54A42] text-white rounded-lg text-sm font-bold shadow-lg">Start</button>
                    )}
                </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                 <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-sm">
                    <div className="text-slate-500 text-xs font-bold uppercase mb-2">Avg SSI</div>
                    <div className="text-3xl font-mono font-bold text-slate-800">{avgScore.toFixed(1)}</div>
                 </div>
                 <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-sm">
                    <div className="text-slate-500 text-xs font-bold uppercase mb-2 text-[#E54A42]">Max SSI Video</div>
                    {maxScoreItem ? (<div><div className="text-2xl font-mono font-bold text-[#E54A42]">{maxScoreItem.data?.total_ssi}</div><div className="text-xs text-slate-500 truncate mt-1">{maxScoreItem.title}</div></div>) : <div>-</div>}
                 </div>
                 <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-sm">
                    <div className="text-slate-500 text-xs font-bold uppercase mb-2 text-blue-500">Total Views</div>
                    <div className="text-2xl font-mono font-bold text-blue-600">{(totalViews / 10000).toFixed(1)}w+</div>
                 </div>
                 
                 {/* Enriched: Level Distribution */}
                 <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-sm">
                    <div className="text-slate-500 text-xs font-bold uppercase mb-2">Level Distribution</div>
                    <div className="flex gap-2 mt-1">
                        <div className="flex flex-col items-center"><span className="text-xs font-bold text-[#E54A42]">Epic</span><span className="text-lg font-mono font-bold">{levelCounts.Epic}</span></div>
                        <div className="w-px bg-slate-100 h-8 self-center"></div>
                        <div className="flex flex-col items-center"><span className="text-xs font-bold text-orange-500">Block</span><span className="text-lg font-mono font-bold">{levelCounts.Blockbuster}</span></div>
                        <div className="w-px bg-slate-100 h-8 self-center"></div>
                        <div className="flex flex-col items-center"><span className="text-xs font-bold text-emerald-500">Std</span><span className="text-lg font-mono font-bold">{levelCounts.Standard}</span></div>
                    </div>
                 </div>
            </div>
            
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left whitespace-nowrap">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase">Status</th>
                        <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase cursor-pointer hover:text-slate-800" onClick={() => handleSort('date')}>Date Posted {renderSortIcon('date')}</th>
                        <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase cursor-pointer hover:text-slate-800" onClick={() => handleSort('title')}>Title {renderSortIcon('title')}</th>
                        <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase text-right cursor-pointer hover:text-slate-800" onClick={() => handleSort('spectacle_index')}>SSI {renderSortIcon('spectacle_index')}</th>
                        <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase text-right cursor-pointer hover:text-slate-800" onClick={() => handleSort('level')}>Level {renderSortIcon('level')}</th>
                        <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase text-right cursor-pointer hover:text-slate-800" onClick={() => handleSort('views')}>Views {renderSortIcon('views')}</th>
                        <th className="px-6 py-3 text-xs font-bold text-slate-500 uppercase text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedItems.map(item => (
                        <tr key={item.id} onClick={() => item.status === 'COMPLETE' && setSelectedBatchItemId(item.id)} className={`hover:bg-slate-50 transition-colors ${item.status === 'COMPLETE' ? 'cursor-pointer' : ''}`}>
                            <td className="px-6 py-4">{item.status === 'COMPLETE' ? <CheckCircle className="w-4 h-4 text-green-500" /> : <span className="text-xs">{item.status}</span>}</td>
                            <td className="px-6 py-4 text-sm font-mono text-slate-500">{item.data?.metadata?.date_posted_formatted || '-'}</td>
                            <td className="px-6 py-4 text-sm font-medium text-slate-900 max-w-xs truncate">{item.title}</td>
                            <td className="px-6 py-4 text-sm text-right font-mono font-bold text-[#E54A42]">{item.data ? item.data.total_ssi.toFixed(1) : '-'}</td>
                             <td className="px-6 py-4 text-sm text-right">
                                {item.data ? (
                                    <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase border ${getLevelColor(item.data.spectacle_level || 'Basic')}`}>
                                        {item.data.spectacle_level}
                                    </span>
                                ) : '-'}
                            </td>
                            <td className="px-6 py-4 text-sm text-right font-mono">{item.data?.metadata?.views ? (item.data.metadata.views/10000).toFixed(1)+'w' : '-'}</td>
                            <td className="px-6 py-4 text-right">{item.status === 'COMPLETE' && <ChevronRight className="w-4 h-4 text-slate-300" />}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
            </div>
        </div>
    );
  };

  const renderDetailView = (detailData: SpectacleData) => {
    const levelData = detailData.spectacle_level ? detailData : calculateSpectacleLevel(detailData);
    const { spectacle_level, high_score_count } = levelData;
    const hasYoutubeId = detailData.metadata?.original_id && detailData.metadata.original_id.length === 11;
    
    // Sub-index calculations (Max 15 each)
    const calculateSubIndices = (d: SpectacleData) => ({
      a: [d.s1_1_score, d.s1_2_score, d.s1_3_machinery_score],
      b: [d.s2_1_venue_score, d.s2_2_set_score, d.s2_3_object_scale_score],
      c: [d.s3_1_danger_score, d.s3_2_score, d.s3_3_rarity_score],
      d: [d.s4_1_gamification_score, d.s4_2_drama_score, d.s4_3_impact_score]
    });

    const indices = calculateSubIndices(detailData);

    const renderScoreBar = (label: string, val: number) => (
       <div className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
          <span className="text-xs font-semibold text-slate-600">{label}</span>
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-16 bg-slate-100 rounded-full overflow-hidden">
               <div className={`h-full ${val >= 4 ? 'bg-[#E54A42]' : 'bg-slate-400'}`} style={{width: `${(val/5)*100}%`}} />
            </div>
            <span className="text-xs font-mono font-bold text-slate-700 w-4 text-right">{val.toFixed(1)}</span>
          </div>
       </div>
    );

    const renderSubIndexBadge = (label: string, scores: number[]) => {
        const isHigh = isDimensionHigh(scores);
        const totalScore = scores.reduce((a, b) => a + b, 0);
        
        return (
            <div className={`flex items-center justify-between p-3 rounded-lg border ${isHigh ? 'bg-[#E54A42]/5 border-[#E54A42]/20' : 'bg-slate-50 border-slate-100'}`}>
                <div className="flex flex-col">
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${isHigh ? 'text-[#E54A42]' : 'text-slate-400'}`}>{label}</span>
                    <span className="text-[10px] text-slate-500">{isHigh ? 'High Intensity' : 'Standard'}</span>
                </div>
                <div className={`text-xl font-mono font-bold ${isHigh ? 'text-[#E54A42]' : 'text-slate-400'}`}>
                    {totalScore.toFixed(1)}/15
                </div>
            </div>
        )
    }

    return (
        <div className="animate-fade-in space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xl relative overflow-hidden">
                {!hasYoutubeId && detailData.metadata?.preview_image && (
                    <div className="absolute inset-0 h-48 w-full z-0"><div className="absolute inset-0 bg-gradient-to-b from-transparent to-white z-10"></div><img src={detailData.metadata.preview_image} className="w-full h-full object-cover opacity-30" /></div>
                )}
                <div className="p-8 relative z-10">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-8">
                        <div className="flex-1">
                             <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-bold uppercase mb-3 ${getLevelColor(spectacle_level || 'Basic')}`}>
                                <Award className="w-3 h-3" /> {spectacle_level} Level ({high_score_count}/4)
                             </div>
                            <h2 className="text-2xl md:text-3xl font-extrabold text-slate-900 mb-2">{detailData.video_title}</h2>
                             {detailData.metadata && (
                                <div className="flex flex-wrap gap-4 mt-3 text-sm text-slate-500 font-bold">
                                    {detailData.metadata.views !== undefined && <span className="flex items-center gap-1"><Eye className="w-4 h-4 text-blue-500" /> {(detailData.metadata.views/10000).toFixed(1)}w</span>}
                                    {detailData.metadata.likes !== undefined && <span className="flex items-center gap-1"><Heart className="w-4 h-4 text-[#E54A42]" /> {(detailData.metadata.likes/10000).toFixed(1)}w</span>}
                                    {detailData.metadata.comments !== undefined && <span className="flex items-center gap-1"><MessageSquare className="w-4 h-4 text-green-500" /> {detailData.metadata.comments.toLocaleString()}</span>}
                                </div>
                            )}
                            
                            {!hasYoutubeId && detailData.metadata?.original_id && (
                                <a href={`https://www.youtube.com/watch?v=${detailData.metadata.original_id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 mt-4 px-4 py-2 bg-[#FF0000] text-white text-sm font-bold rounded-lg hover:shadow-lg transition-transform hover:-translate-y-0.5">
                                    <Youtube className="w-4 h-4" /> Watch on YouTube
                                </a>
                            )}
                        </div>
                        <div className="flex-shrink-0 bg-slate-50 rounded-2xl border border-slate-100 shadow-inner p-4 text-center min-w-[120px]">
                            <div className="text-4xl font-black font-mono text-[#E54A42]">{detailData.total_ssi.toFixed(1)}</div>
                            <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mt-1">/60 SSI Score</div>
                        </div>
                    </div>
                </div>
            </div>

            {hasYoutubeId && renderYoutubeEmbed(detailData.metadata!.original_id!)}
            
            {detailData.metadata?.video_description && (
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-6">
                    <h3 className="text-xs font-bold uppercase text-slate-500 mb-2 flex items-center gap-2">
                        <FileText className="w-3 h-3" /> Summary / Description
                    </h3>
                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap font-medium">
                        {detailData.metadata.video_description.length > 500 
                          ? detailData.metadata.video_description.substring(0, 500) + '...' 
                          : detailData.metadata.video_description}
                    </p>
                </div>
            )}
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                 {renderSubIndexBadge("Resource (A)", indices.a)}
                 {renderSubIndexBadge("Physical (B)", indices.b)}
                 {renderSubIndexBadge("Risk (C)", indices.c)}
                 {renderSubIndexBadge("Narrative (D)", indices.d)}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <ScoreCard label="Prize" value={`$${detailData.s1_1_money_raw.toLocaleString()}`} icon={<DollarSign className="w-4 h-4" />} colorClass="text-emerald-500" />
                <ScoreCard label="Participants" value={detailData.s1_2_participants_raw} icon={<Users className="w-4 h-4" />} colorClass="text-blue-500" />
                <ScoreCard label="Duration" value={detailData.s3_2_duration_raw_str || '-'} icon={<Clock className="w-4 h-4" />} colorClass="text-orange-500" />
                <ScoreCard label="Impact" value={detailData.s4_3_impact_score.toFixed(1)} max={5} icon={<Activity className="w-4 h-4" />} colorClass="text-purple-500" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm h-[400px]">
                     <h3 className="text-sm font-bold uppercase text-slate-500 mb-4">SSI Radar (4 Dimensions)</h3>
                     <AnalysisChart data={detailData} />
                </div>
                 <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6 overflow-y-auto max-h-[400px] custom-scrollbar">
                      <div>
                          <h4 className="text-xs font-bold uppercase text-[#E54A42] mb-2">1. Resource Input (A)</h4>
                          {renderScoreBar("A.1 Money Prize", detailData.s1_1_score)}
                          {renderScoreBar("A.2 Personnel Scale", detailData.s1_2_score)}
                          {renderScoreBar("A.3 Machinery", detailData.s1_3_machinery_score)}
                      </div>
                      <div>
                          <h4 className="text-xs font-bold uppercase text-blue-500 mb-2">2. Physical & Tech (B)</h4>
                          {renderScoreBar("B.1 Venue Scale", detailData.s2_1_venue_score)}
                          {renderScoreBar("B.2 Set Complexity", detailData.s2_2_set_score)}
                          {renderScoreBar("B.3 Object Scale", detailData.s2_3_object_scale_score)}
                      </div>
                      <div>
                          <h4 className="text-xs font-bold uppercase text-orange-500 mb-2">3. Risk & Rarity (C)</h4>
                          {renderScoreBar("C.1 Danger Level", detailData.s3_1_danger_score)}
                          {renderScoreBar("C.2 Endurance", detailData.s3_2_score)}
                          {renderScoreBar("C.3 Rarity", detailData.s3_3_rarity_score)}
                      </div>
                       <div>
                          <h4 className="text-xs font-bold uppercase text-purple-500 mb-2">4. Narrative (D)</h4>
                          {renderScoreBar("D.1 Gamification", detailData.s4_1_gamification_score)}
                          {renderScoreBar("D.2 Drama", detailData.s4_2_drama_score)}
                          {renderScoreBar("D.3 Impact", detailData.s4_3_impact_score)}
                      </div>
                </div>
            </div>
        </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-800 font-sans pb-12">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 shadow-sm h-16 flex items-center justify-between px-4 md:px-8">
          <div className="flex items-center gap-2 text-[#E54A42] font-black text-xl cursor-pointer" onClick={() => switchTab('batch')}><Zap className="w-6 h-6" /> SPECTACLE V5.0</div>
          <div className="flex items-center gap-4">
              <div className="flex gap-2 bg-slate-100 p-1 rounded-lg">
                 {['batch', 'history'].map(t => (
                     <button key={t} onClick={() => switchTab(t as any)} className={`px-4 py-1.5 text-xs font-bold rounded-md uppercase ${getActiveTab() === t ? 'bg-white text-[#E54A42] shadow-sm' : 'text-slate-500'}`}>{t}</button>
                 ))}
              </div>
          </div>
      </header>
      
      <main className="max-w-7xl mx-auto px-4 pt-8">
        {state === AnalysisState.HISTORY_VIEW && (
             <div className="space-y-6 animate-fade-in">
                <div className="flex justify-between items-center">
                    <h2 className="text-2xl font-bold">History Archive</h2>
                    <div className="flex gap-2">
                        <label className="px-3 py-2 border rounded bg-white text-xs font-bold cursor-pointer hover:bg-slate-50">
                             Import Metadata
                             <input type="file" accept=".csv,.json" className="hidden" onChange={handleMergeMetadata} />
                        </label>
                        <button onClick={() => exportHistoryToCSV(history)} disabled={!history.length} className="px-3 py-2 border rounded bg-white text-xs font-bold">CSV</button>
                        <button onClick={() => exportHistoryToHTML(history)} disabled={!history.length} className="px-3 py-2 border rounded bg-white text-xs font-bold">HTML</button>
                        <button onClick={clearAllHistory} disabled={!history.length} className="px-3 py-2 border border-red-200 bg-red-50 text-red-600 rounded text-xs font-bold">Clear</button>
                    </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left">
                        <thead className="bg-slate-50">
                            <tr>
                                <th className="p-4 text-xs font-bold text-slate-500 cursor-pointer hover:text-slate-800" onClick={() => handleSort('date')}>Date Posted {renderSortIcon('date')}</th>
                                <th className="p-4 text-xs font-bold text-slate-500 cursor-pointer hover:text-slate-800" onClick={() => handleSort('title')}>Title {renderSortIcon('title')}</th>
                                <th className="p-4 text-xs font-bold text-slate-500 text-right cursor-pointer hover:text-slate-800" onClick={() => handleSort('spectacle_index')}>SSI {renderSortIcon('spectacle_index')}</th>
                                <th className="p-4 text-xs font-bold text-slate-500 text-right cursor-pointer hover:text-slate-800" onClick={() => handleSort('level')}>Level {renderSortIcon('level')}</th>
                                <th className="p-4 text-xs font-bold text-slate-500 text-right cursor-pointer hover:text-slate-800" onClick={() => handleSort('views')}>Views {renderSortIcon('views')}</th>
                                <th className="p-4 text-xs font-bold text-slate-500 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {sortedHistory.map(h => (
                                <tr key={h.id} onClick={() => {
                                    alert("Detail view from history is temporarily unavailable. Use Batch view for details or Export to HTML.");
                                }} className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer">
                                    <td className="p-4 text-sm text-slate-500 font-mono">{h.data.metadata?.date_posted_formatted || new Date(h.timestamp).toLocaleDateString()}</td>
                                    <td className="p-4 text-sm font-bold text-slate-800 max-w-md truncate">{h.data.video_title}</td>
                                    <td className="p-4 text-sm text-right font-mono font-bold text-[#E54A42]">{h.data.total_ssi.toFixed(1)}</td>
                                    <td className="p-4 text-sm text-right text-slate-600">{h.data.spectacle_level || calculateSpectacleLevel(h.data).spectacle_level}</td>
                                    <td className="p-4 text-sm text-right font-mono text-slate-500">{h.data.metadata?.views ? (h.data.metadata.views/10000).toFixed(1)+'w' : '-'}</td>
                                    <td className="p-4 text-right"><button onClick={(e) => deleteHistoryItem(e, h.id)} className="text-slate-300 hover:text-red-500"><Trash2 className="w-4 h-4" /></button></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
             </div>
        )}

        {state === AnalysisState.BULK_VIEW && (
             selectedBatchItemId ? (
                 <div className="animate-fade-in">
                     <div className="flex items-center gap-2 text-sm text-slate-500 mb-4">
                        <span className="cursor-pointer hover:text-[#E54A42]" onClick={() => setSelectedBatchItemId(null)}>&larr; Back to Task</span>
                     </div>
                     {renderDetailView(batchTasks.find(t => t.id === activeBatchId)?.items.find(i => i.id === selectedBatchItemId)?.data!)}
                 </div>
             ) :
             activeBatchId ? renderBatchDashboard() :
             renderBatchList()
        )}
      </main>
    </div>
  );
}

export default App;
