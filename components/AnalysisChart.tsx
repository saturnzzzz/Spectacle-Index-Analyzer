
import React from 'react';
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip
} from 'recharts';
import { SpectacleData } from '../types';

interface AnalysisChartProps {
  data: SpectacleData;
}

export const AnalysisChart: React.FC<AnalysisChartProps> = ({ data }) => {
  // Calculate Average Score per Dimension (1-5 scale)
  
  // Dim 1: Resource (A)
  const dim1_score = (data.s1_1_score + data.s1_2_score + data.s1_3_machinery_score) / 3;
  
  // Dim 2: Physical (B)
  const dim2_score = (data.s2_1_venue_score + data.s2_2_set_score + data.s2_3_object_scale_score) / 3;

  // Dim 3: Risk (C)
  const dim3_score = (data.s3_1_danger_score + data.s3_2_score + data.s3_3_rarity_score) / 3;

  // Dim 4: Narrative (D)
  const dim4_score = (data.s4_1_gamification_score + data.s4_2_drama_score + data.s4_3_impact_score) / 3; 

  const chartData = [
    { subject: 'Resource (A)', A: dim1_score, fullMark: 5 },
    { subject: 'Physical (B)', A: dim2_score, fullMark: 5 },
    { subject: 'Risk (C)', A: dim3_score, fullMark: 5 },
    { subject: 'Narrative (D)', A: dim4_score, fullMark: 5 },
  ];

  return (
    <div className="w-full h-[300px] md:h-[400px]">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius="80%" data={chartData}>
          <PolarGrid stroke="#e2e8f0" />
          <PolarAngleAxis 
            dataKey="subject" 
            tick={{ fill: '#64748b', fontSize: 12, fontWeight: 600 }} 
          />
          <PolarRadiusAxis 
            angle={30} 
            domain={[0, 5]} 
            tick={false} 
            axisLine={false}
          />
          <Radar
            name="Dimension Intensity (Avg)"
            dataKey="A"
            stroke="#E54A42"
            strokeWidth={3}
            fill="#E54A42"
            fillOpacity={0.2}
          />
          <Tooltip 
            contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#1e293b', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
            itemStyle={{ color: '#E54A42' }}
            formatter={(value: number) => value.toFixed(2)}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
};
