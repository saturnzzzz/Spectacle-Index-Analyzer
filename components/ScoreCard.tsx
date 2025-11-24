import React from 'react';

interface ScoreCardProps {
  label: string;
  value: number | string;
  max?: number;
  colorClass?: string;
  icon?: React.ReactNode;
  subtext?: string;
}

export const ScoreCard: React.FC<ScoreCardProps> = ({ 
  label, 
  value, 
  max, 
  colorClass = "text-[#E54A42]",
  icon,
  subtext
}) => {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between hover:shadow-md transition-shadow duration-300">
      <div className="flex justify-between items-start mb-2">
        <span className="text-slate-500 text-xs font-semibold uppercase tracking-wider">{label}</span>
        {icon && <div className="text-slate-400">{icon}</div>}
      </div>
      
      <div className="flex items-baseline gap-1">
        <span className={`text-2xl font-bold font-mono ${colorClass}`}>
          {typeof value === 'number' ? value.toLocaleString() : value}
        </span>
        {max && <span className="text-slate-400 text-sm">/{max}</span>}
      </div>
      {subtext && <div className="text-xs text-slate-400 mt-1">{subtext}</div>}
    </div>
  );
};