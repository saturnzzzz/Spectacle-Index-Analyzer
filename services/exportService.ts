
import { SpectacleData, HistoryItem } from "../types";

const CSV_HEADERS = [
  "Date Posted", "Video Title", "Total SSI", "Spectacle Level", "High Score Count",
  // Dim 1: Resource (A)
  "A.1 Money Raw", "A.1 Score",
  "A.2 Participants Raw", "A.2 Score",
  "A.3 Machinery Score",
  // Dim 2: Physical (B)
  "B.1 Venue Score",
  "B.2 Set Score",
  "B.3 Object Scale Score",
  // Dim 3: Risk (C)
  "C.1 Danger Score",
  "C.2 Duration Raw", "C.2 Score",
  "C.3 Rarity Score",
  // Dim 4: Narrative (D)
  "D.1 Gamification Score",
  "D.2 Drama Score",
  "D.3 Impact Score",
  // Meta
  "Views", "Likes", "Description"
];

// Helper to check if a dimension meets High Spectacle criteria
const isDimensionHigh = (scores: number[]): boolean => {
  const total = scores.reduce((a, b) => a + b, 0);
  const countHigh = scores.filter(s => s >= 4).length;
  return total >= 11 || countHigh >= 2;
};

// Helper to calculate logic if missing
const calculateLevel = (data: SpectacleData) => {
    if (data.spectacle_level) return { level: data.spectacle_level, count: data.high_score_count };
    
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

    let level = 'Basic';
    if (hits === 0) level = 'Basic';
    else if (hits === 1) level = 'Standard';
    else if (hits <= 3) level = 'Blockbuster';
    else level = 'Epic';
    return { level, count: hits };
};

const formatCSVRow = (date: string, data: SpectacleData) => {
  const meta = data.metadata || {};
  const { level, count } = calculateLevel(data);
  return [
    `"${date}"`,
    `"${data.video_title.replace(/"/g, '""')}"`,
    data.total_ssi,
    level,
    count,
    data.s1_1_money_raw, data.s1_1_score,
    data.s1_2_participants_raw, data.s1_2_score,
    data.s1_3_machinery_score,
    data.s2_1_venue_score,
    data.s2_2_set_score,
    data.s2_3_object_scale_score,
    data.s3_1_danger_score,
    `"${data.s3_2_duration_raw_str || ''}"`, data.s3_2_score,
    data.s3_3_rarity_score,
    data.s4_1_gamification_score,
    data.s4_2_drama_score,
    data.s4_3_impact_score,
    meta.views || 0,
    meta.likes || 0,
    `"${(meta.video_description || '').replace(/"/g, '""').replace(/\n/g, ' ')}"`
  ].join(',');
};

export const exportToCSV = (data: SpectacleData) => {
  const singleHeaders = CSV_HEADERS.slice(1);
  const row = formatCSVRow("", data).split(',').slice(1).join(','); 
  const csvContent = `data:text/csv;charset=utf-8,${singleHeaders.join(',')}\n${row}`;
  triggerDownload(csvContent, `ssi_v5_analysis_${Date.now()}.csv`);
};

export const exportHistoryToCSV = (history: HistoryItem[], filename?: string) => {
  const rows = history.map(item => {
    // Prioritize metadata date, fallback to analysis date
    const date = item.data.metadata?.date_posted_formatted 
        ? item.data.metadata.date_posted_formatted 
        : new Date(item.timestamp).toLocaleString();
    return formatCSVRow(date, item.data);
  });
  const csvContent = `data:text/csv;charset=utf-8,${CSV_HEADERS.join(',')}\n${rows.join('\n')}`;
  triggerDownload(csvContent, filename ? `${filename}.csv` : `ssi_v5_history_${Date.now()}.csv`);
};

export const exportToHTML = (data: SpectacleData) => {
    const item: HistoryItem = { id: '1', timestamp: Date.now(), inputText: '', data };
    exportHistoryToHTML([item], `ssi_v5_report_${Date.now()}`);
};

export const exportHistoryToHTML = (history: HistoryItem[], filename?: string) => {
  const htmlContent = generateHistoryHTML(history);
  triggerBlobDownload(htmlContent, filename ? `${filename}.html` : `ssi_v5_report_${Date.now()}.html`);
};

const triggerDownload = (content: string, filename: string) => {
  const encodedUri = encodeURI(content);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

const triggerBlobDownload = (content: string, filename: string) => {
  const blob = new Blob([content], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

const generateHistoryHTML = (history: HistoryItem[]) => {
  const enrichedHistory = history.map(h => {
     const { level, count } = calculateLevel(h.data);
     return { ...h, data: { ...h.data, spectacle_level: level, high_score_count: count }};
  });
  
  const serializedData = JSON.stringify(enrichedHistory).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Spectacle Index V5.0 Report</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&family=JetBrains+Mono:wght@400;700&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Inter', sans-serif; background-color: #f8fafc; }
    .font-mono { font-family: 'JetBrains Mono', monospace; }
    .custom-scrollbar::-webkit-scrollbar { width: 6px; }
    .custom-scrollbar::-webkit-scrollbar-track { background: #f1f5f9; }
    .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; }
    .animate-fade-in { animation: fadeIn 0.3s ease-out; }
    @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
    .sort-icon::after { content: '↕'; font-size: 0.8em; margin-left: 5px; opacity: 0.3; }
    .sort-asc::after { content: '↑'; opacity: 1; color: #E54A42; }
    .sort-desc::after { content: '↓'; opacity: 1; color: #E54A42; }
  </style>
</head>
<body class="text-slate-800">
  <div class="max-w-7xl mx-auto p-4 md:p-8">
    <div class="flex items-center justify-between mb-8">
        <div class="flex items-center gap-3">
             <div class="bg-[#E54A42] text-white p-2 rounded-lg">
                <svg class="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path></svg>
             </div>
            <div>
                <h1 class="text-2xl font-black text-slate-900 tracking-tight">SPECTACLE <span class="text-[#E54A42]">V5.0</span></h1>
                <p class="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">Analysis Report</p>
            </div>
        </div>
        <div class="bg-white px-4 py-2 rounded-lg border border-slate-200 shadow-sm text-sm font-bold text-slate-600">
            ${history.length} Records
        </div>
    </div>

    <div class="bg-white shadow-xl rounded-2xl overflow-hidden border border-slate-200">
        <div class="overflow-x-auto">
            <table class="w-full text-left whitespace-nowrap" id="report-table">
                <thead class="bg-slate-50 border-b border-slate-100">
                    <tr>
                        <th class="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Preview</th>
                        <th class="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider cursor-pointer hover:bg-slate-100 sort-icon" onclick="sortTable('date')">Date Posted</th>
                        <th class="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider cursor-pointer hover:bg-slate-100 sort-icon" onclick="sortTable('title')">Video Title</th>
                        <th class="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right cursor-pointer hover:bg-slate-100 sort-icon" onclick="sortTable('ssi')">SSI Score</th>
                        <th class="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right cursor-pointer hover:bg-slate-100 sort-icon" onclick="sortTable('level')">Level</th>
                        <th class="p-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right cursor-pointer hover:bg-slate-100 sort-icon" onclick="sortTable('views')">Views</th>
                        <th class="p-4 w-12"></th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100" id="table-body">
                    <!-- Rows will be populated by JS -->
                </tbody>
            </table>
        </div>
    </div>
  </div>

  <!-- Detail Modal -->
  <div id="modal" class="fixed inset-0 bg-slate-900/60 hidden z-50 flex items-center justify-center p-4 backdrop-blur-sm transition-opacity duration-300">
    <div class="bg-white rounded-2xl w-full max-w-5xl max-h-[95vh] overflow-y-auto relative shadow-2xl animate-fade-in custom-scrollbar">
        <button onclick="closeDetail()" class="absolute top-4 right-4 z-20 bg-white/80 hover:bg-white text-slate-400 hover:text-[#E54A42] w-8 h-8 rounded-full flex items-center justify-center font-bold transition-all shadow-sm">✕</button>
        <div id="detail-content"></div>
    </div>
  </div>

  <script>
    const rawData = ${serializedData};
    let tableData = [...rawData];
    let sortState = { key: 'date', dir: 'desc' };
    let chart = null;

    // --- Table Rendering Logic ---
    function renderTable() {
        const tbody = document.getElementById('table-body');
        tbody.innerHTML = tableData.map((item, index) => {
            let badgeColor = 'bg-slate-100 text-slate-600 border border-slate-200';
            if(item.data.spectacle_level === 'Standard') badgeColor = 'bg-emerald-50 text-emerald-600 border border-emerald-100';
            if(item.data.spectacle_level === 'Blockbuster') badgeColor = 'bg-orange-50 text-orange-600 border border-orange-100';
            if(item.data.spectacle_level === 'Epic') badgeColor = 'bg-red-50 text-red-600 border border-red-100';

            const thumbnail = item.data.metadata?.preview_image 
                ? \`<img src="\${item.data.metadata.preview_image}" class="w-12 h-8 object-cover rounded shadow-sm border border-slate-200" />\`
                : \`<div class="w-12 h-8 bg-slate-100 rounded border border-slate-200 flex items-center justify-center text-slate-300">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                   </div>\`;

            // Display Posted Date if available, else analysis timestamp
            const dateDisplay = item.data.metadata?.date_posted_formatted || new Date(item.timestamp).toLocaleDateString();

            // Use original index from rawData to ensure correct modal opening even after sort
            const originalIndex = rawData.findIndex(r => r.id === item.id);

            return \`
            <tr class="border-b border-slate-100 hover:bg-slate-50 cursor-pointer transition-colors group" onclick="openDetail(\${originalIndex})">
               <td class="p-4 w-16">\${thumbnail}</td>
               <td class="p-4 text-sm text-slate-500 font-mono">\${dateDisplay}</td>
               <td class="p-4 text-sm font-bold text-slate-800 group-hover:text-[#E54A42] transition-colors">\${item.data.video_title.replace(/"/g, '&quot;')}</td>
               <td class="p-4 text-sm font-bold text-[#E54A42] font-mono text-right">\${item.data.total_ssi}</td>
               <td class="p-4 text-sm text-right"><span class="px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider \${badgeColor}">\${item.data.spectacle_level}</span></td>
               <td class="p-4 text-sm font-mono text-slate-500 text-right">\${item.data.metadata?.views ? (item.data.metadata.views/10000).toFixed(1)+'w' : '-'}</td>
               <td class="p-4 text-right text-slate-300 group-hover:text-[#E54A42] transition-colors">
                 <svg class="w-5 h-5 ml-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg>
               </td>
            </tr>
          \`;
        }).join('');
    }

    function sortTable(key) {
        // Toggle direction
        if (sortState.key === key) {
            sortState.dir = sortState.dir === 'asc' ? 'desc' : 'asc';
        } else {
            sortState.key = key;
            sortState.dir = 'desc'; // Default desc for new columns often better for numbers
        }

        // Update Headers UI
        document.querySelectorAll('th.sort-icon').forEach(th => {
            th.classList.remove('sort-asc', 'sort-desc');
            if (th.getAttribute('onclick').includes(key)) {
                th.classList.add(sortState.dir === 'asc' ? 'sort-asc' : 'sort-desc');
            }
        });

        // Sort Data
        tableData.sort((a, b) => {
            let valA, valB;
            if (key === 'date') { 
                // Sort by posted date (ISO string comparison) or fallback to timestamp
                valA = a.data.metadata?.date_posted_iso ? new Date(a.data.metadata.date_posted_iso).getTime() : a.timestamp;
                valB = b.data.metadata?.date_posted_iso ? new Date(b.data.metadata.date_posted_iso).getTime() : b.timestamp;
            }
            if (key === 'title') { valA = a.data.video_title.toLowerCase(); valB = b.data.video_title.toLowerCase(); }
            if (key === 'ssi') { valA = a.data.total_ssi; valB = b.data.total_ssi; }
            if (key === 'views') { valA = a.data.metadata?.views || 0; valB = b.data.metadata?.views || 0; }
            if (key === 'level') { 
                // Rank levels manually for sorting
                const ranks = { 'Basic': 0, 'Standard': 1, 'Blockbuster': 2, 'Epic': 3 };
                valA = ranks[a.data.spectacle_level] || 0;
                valB = ranks[b.data.spectacle_level] || 0;
            }

            if (valA < valB) return sortState.dir === 'asc' ? -1 : 1;
            if (valA > valB) return sortState.dir === 'asc' ? 1 : -1;
            return 0;
        });

        renderTable();
    }
    
    // --- Detail Modal Logic ---
    function getLevelColor(level) {
        if(level === 'Standard') return 'bg-emerald-50 text-emerald-600 border-emerald-200';
        if(level === 'Blockbuster') return 'bg-orange-50 text-orange-600 border-orange-200';
        if(level === 'Epic') return 'bg-red-50 text-red-600 border-red-200';
        return 'bg-slate-100 text-slate-600 border-slate-200';
    }

    // Helper: Check if a dimension meets High Spectacle criteria
    function isDimensionHigh(scores) {
        const total = scores.reduce((a, b) => a + b, 0);
        const countHigh = scores.filter(s => s >= 4).length;
        return total >= 11 || countHigh >= 2;
    }

    function renderScoreBar(label, val, max = 5) {
        const percentage = (val / max) * 100;
        const color = val >= 4 ? 'bg-[#E54A42]' : 'bg-slate-400';
        return \`
           <div class="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
              <span class="text-xs font-semibold text-slate-600">\${label}</span>
              <div class="flex items-center gap-2">
                <div class="h-1.5 w-16 bg-slate-100 rounded-full overflow-hidden">
                   <div class="h-full \${color}" style="width: \${percentage}%"></div>
                </div>
                <span class="text-xs font-mono font-bold text-slate-700 w-4 text-right">\${val}</span>
              </div>
           </div>
        \`;
    }

    function renderSubIndexBadge(label, scores) {
        const isHigh = isDimensionHigh(scores);
        const totalScore = scores.reduce((a, b) => a + b, 0);
        
        const bg = isHigh ? 'bg-[#E54A42]/5 border-[#E54A42]/20' : 'bg-slate-50 border-slate-100';
        const textLabel = isHigh ? 'text-[#E54A42]' : 'text-slate-400';
        const textScore = isHigh ? 'text-[#E54A42]' : 'text-slate-400';
        
        return \`
            <div class="flex items-center justify-between p-3 rounded-lg border \${bg}">
                <div class="flex flex-col">
                    <span class="text-[10px] font-bold uppercase tracking-wider \${textLabel}">\${label}</span>
                    <span class="text-[10px] text-slate-500">\${isHigh ? 'High Intensity' : 'Standard'}</span>
                </div>
                <div class="text-lg font-mono font-bold \${textScore}">
                    \${totalScore}/15
                </div>
            </div>
        \`;
    }
    
    function openDetail(idx) {
        const item = rawData[idx].data;
        const meta = item.metadata || {};
        const levelClass = getLevelColor(item.spectacle_level);
        
        // Sub-index scores arrays
        const scoresA = [item.s1_1_score, item.s1_2_score, item.s1_3_machinery_score];
        const scoresB = [item.s2_1_venue_score, item.s2_2_set_score, item.s2_3_object_scale_score];
        const scoresC = [item.s3_1_danger_score, item.s3_2_score, item.s3_3_rarity_score];
        const scoresD = [item.s4_1_gamification_score, item.s4_2_drama_score, item.s4_3_impact_score];
        
        // Sums for Radar Chart
        const sumA = scoresA.reduce((a,b)=>a+b,0);
        const sumB = scoresB.reduce((a,b)=>a+b,0);
        const sumC = scoresC.reduce((a,b)=>a+b,0);
        const sumD = scoresD.reduce((a,b)=>a+b,0);

        let bannerHtml = '';
        if (meta.preview_image) {
            bannerHtml = \`<div class="h-64 w-full bg-slate-100 relative overflow-hidden">
                <div class="absolute inset-0 bg-gradient-to-t from-white via-white/20 to-transparent z-10"></div>
                <img src="\${meta.preview_image}" class="w-full h-full object-cover" />
            </div>\`;
        } else {
             bannerHtml = \`<div class="h-24 w-full bg-gradient-to-r from-slate-50 to-slate-100 border-b border-slate-200"></div>\`;
        }

        const descriptionHtml = meta.video_description 
            ? \`<div class="bg-slate-50 border border-slate-100 rounded-xl p-6 mt-6">
                 <h3 class="text-xs font-bold uppercase text-slate-500 mb-2 flex items-center gap-2">
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                    Summary / Description
                 </h3>
                 <p class="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap font-medium">\${meta.video_description.substring(0, 800) + (meta.video_description.length > 800 ? '...' : '')}</p>
               </div>\` 
            : '';
            
        let youtubeEmbed = '';
        if (meta.original_id && meta.original_id.length === 11) {
             youtubeEmbed = \`
             <div class="w-full aspect-video bg-black rounded-2xl overflow-hidden shadow-lg mb-6 mt-6">
                <iframe width="100%" height="100%" src="https://www.youtube.com/embed/\${meta.original_id}" title="YT" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen></iframe>
             </div>\`;
        } else if (meta.original_id) {
             youtubeEmbed = \`<a href="https://www.youtube.com/watch?v=\${meta.original_id}" target="_blank" class="inline-flex items-center gap-2 mt-4 px-4 py-2 bg-[#FF0000] text-white text-sm font-bold rounded-lg hover:shadow-lg transition-transform hover:-translate-y-0.5">
                <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z"/></svg>
                Watch on YouTube
               </a>\`;
        }

        const html = \`
           \${bannerHtml}
           <div class="px-8 pb-8 \${meta.preview_image ? '-mt-24' : '-mt-12'} relative z-20">
               <div class="bg-white/80 backdrop-blur-md border border-white/50 p-6 rounded-2xl shadow-xl mb-6">
                   <div class="flex flex-col md:flex-row gap-6 items-start justify-between">
                       <div class="flex-1 w-full">
                           <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-bold uppercase mb-3 shadow-sm bg-white \${levelClass.split(' ')[2]}">
                                <span class="\${levelClass.split(' ')[1]}">●</span> \${item.spectacle_level} Level (\${item.high_score_count}/4)
                           </div>
                           <h1 class="text-2xl md:text-3xl font-extrabold text-slate-900 mb-2 leading-tight">\${item.video_title}</h1>
                           <div class="flex flex-wrap gap-4 text-sm font-bold text-slate-500 mt-2">
                               \${meta.views ? \`<span class="flex items-center gap-1"><svg class="w-4 h-4 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg> \${(meta.views/10000).toFixed(1)}w</span>\` : ''}
                               \${meta.likes ? \`<span class="flex items-center gap-1 text-[#E54A42]"><svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"></path></svg> \${(meta.likes/10000).toFixed(1)}w</span>\` : ''}
                               \${meta.comments ? \`<span class="flex items-center gap-1 text-green-500"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"></path></svg> \${meta.comments.toLocaleString()}</span>\` : ''}
                           </div>
                           \${!meta.original_id || meta.original_id.length !== 11 ? youtubeEmbed : ''}
                       </div>
                       <div class="bg-white p-5 rounded-2xl shadow-inner border border-slate-100 text-center min-w-[140px] flex-shrink-0">
                            <div class="text-5xl font-black text-[#E54A42] font-mono">\${item.total_ssi}</div>
                            <div class="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">/60 SSI Score</div>
                       </div>
                   </div>
               </div>

               \${meta.original_id && meta.original_id.length === 11 ? youtubeEmbed : ''}
               \${descriptionHtml}

               <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
                    \${renderSubIndexBadge("Resource (A)", scoresA)}
                    \${renderSubIndexBadge("Physical (B)", scoresB)}
                    \${renderSubIndexBadge("Risk (C)", scoresC)}
                    \${renderSubIndexBadge("Narrative (D)", scoresD)}
               </div>

               <div class="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
                   <div class="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                        <h4 class="text-xs font-bold uppercase text-slate-400 mb-4 flex items-center gap-2">
                             <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z"></path></svg>
                             Analysis Radar
                        </h4>
                        <div class="h-72"><canvas id="radar"></canvas></div>
                   </div>
                   <div class="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm overflow-y-auto max-h-[380px] custom-scrollbar space-y-6">
                        <div>
                          <h4 class="text-xs font-bold uppercase text-[#E54A42] mb-2">1. Resource Input (A)</h4>
                          \${renderScoreBar("A.1 Money", item.s1_1_score)}
                          \${renderScoreBar("A.2 Personnel", item.s1_2_score)}
                          \${renderScoreBar("A.3 Machinery", item.s1_3_machinery_score)}
                        </div>
                        <div>
                          <h4 class="text-xs font-bold uppercase text-blue-500 mb-2">2. Physical & Tech (B)</h4>
                          \${renderScoreBar("B.1 Venue", item.s2_1_venue_score)}
                          \${renderScoreBar("B.2 Set", item.s2_2_set_score)}
                          \${renderScoreBar("B.3 Scale", item.s2_3_object_scale_score)}
                        </div>
                        <div>
                          <h4 class="text-xs font-bold uppercase text-orange-500 mb-2">3. Risk & Rarity (C)</h4>
                          \${renderScoreBar("C.1 Danger", item.s3_1_danger_score)}
                          \${renderScoreBar("C.2 Endurance", item.s3_2_score)}
                          \${renderScoreBar("C.3 Rarity", item.s3_3_rarity_score)}
                        </div>
                        <div>
                          <h4 class="text-xs font-bold uppercase text-purple-500 mb-2">4. Narrative (D)</h4>
                          \${renderScoreBar("D.1 Gamification", item.s4_1_gamification_score)}
                          \${renderScoreBar("D.2 Drama", item.s4_2_drama_score)}
                          \${renderScoreBar("D.3 Impact", item.s4_3_impact_score)}
                        </div>
                   </div>
               </div>
           </div>
        \`;
        document.getElementById('detail-content').innerHTML = html;
        document.getElementById('modal').classList.remove('hidden');
        document.body.style.overflow = 'hidden';
        
        setTimeout(() => {
            const ctx = document.getElementById('radar');
            if(chart) chart.destroy();
            chart = new Chart(ctx, {
                type: 'radar',
                data: {
                    labels: ['Resource', 'Physical', 'Risk', 'Narrative'],
                    datasets: [{
                        label: 'Intensity',
                        data: [sumA/3, sumB/3, sumC/3, sumD/3],
                        backgroundColor: 'rgba(229, 74, 66, 0.2)',
                        borderColor: '#E54A42',
                        pointBackgroundColor: '#E54A42',
                        pointBorderColor: '#fff',
                        pointHoverBackgroundColor: '#fff',
                        pointHoverBorderColor: '#E54A42',
                        pointRadius: 4
                    }]
                },
                options: { 
                    scales: { r: { min: 0, max: 5, ticks: { display: false, stepSize: 1 }, pointLabels: { font: { size: 12, weight: 'bold' } } } },
                    plugins: { legend: { display: false } },
                    maintainAspectRatio: false
                }
            });
        }, 50);
    }
    function closeDetail() { 
        document.getElementById('modal').classList.add('hidden'); 
        document.body.style.overflow = '';
    }

    // Initial Render
    renderTable();
  </script>
</body>
</html>
  `;
};
