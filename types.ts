
export interface SpectacleData {
  video_title: string;
  
  // Dimension 1: Resource Input (A)
  s1_1_money_raw: number; // Raw USD
  s1_1_score: number;     // 1-5
  s1_2_participants_raw: number;
  s1_2_score: number;     // 1-5
  s1_3_machinery_score: number; // 1-5 (New: Machinery)

  // Dimension 2: Physical & Tech (B)
  s2_1_venue_score: number; // 1-5
  s2_2_set_score: number;   // 1-5
  s2_3_object_scale_score: number; // 1-5 (New: Object Scale)

  // Dimension 3: Risk & Rarity (C)
  s3_1_danger_score: number; // 1-5
  s3_2_duration_raw_str: string; // Keep string for flexible raw extraction (e.g., "7 days")
  s3_2_score: number;      // 1-5
  s3_3_rarity_score: number; // 1-5

  // Dimension 4: Narrative & Impact (D)
  s4_1_gamification_score: number; // 1-5 (New: Gamification)
  s4_2_drama_score: number;        // 1-5
  s4_3_impact_score: number;       // 1-5 (New: Impact)

  // Final Index
  total_ssi: number; // Sum of all 12 scores (Max 60)
  
  // Metrics
  spectacle_level?: 'Basic' | 'Standard' | 'Blockbuster' | 'Epic';
  high_score_count?: number;

  // Metadata
  metadata?: {
    video_length_raw?: string;
    video_length_minutes?: number;
    date_posted_iso?: string;
    date_posted_formatted?: string;
    likes?: number;
    views?: number;
    comments?: number;
    transcript?: string;
    preview_image?: string;
    video_description?: string;
    original_id?: string;
  };
}

export interface HistoryItem {
  id: string;
  timestamp: number;
  inputText: string;
  data: SpectacleData;
}

export interface BulkAnalysisItem {
  id: string; 
  csvId?: string;
  title: string;
  status: 'PENDING' | 'ANALYZING' | 'COMPLETE' | 'ERROR';
  data?: SpectacleData;
  error?: string;
  originalCsvData: Record<string, string>;
}

export interface BatchTask {
  id: string;
  name: string;
  createdAt: number;
  items: BulkAnalysisItem[];
  status: 'PENDING' | 'PROCESSING' | 'COMPLETE' | 'PAUSED';
  progress: { current: number; total: number };
}

export enum AnalysisState {
  IDLE = 'IDLE',
  ANALYZING = 'ANALYZING',
  COMPLETE = 'COMPLETE',
  ERROR = 'ERROR',
  BULK_VIEW = 'BULK_VIEW', 
  HISTORY_VIEW = 'HISTORY_VIEW',
}
