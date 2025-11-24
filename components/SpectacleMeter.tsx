import React from 'react';

interface SpectacleMeterProps {
  score: number;
}

export const SpectacleMeter: React.FC<SpectacleMeterProps> = ({ score }) => {
  // Calculate rotation for a semi-circle gauge (-90deg to 90deg)
  const maxScore = 50;
  const percentage = Math.min(Math.max(score / maxScore, 0), 1);
  const rotation = -90 + (percentage * 180);
  
  const getColor = (s: number) => {
    if (s < 15) return 'border-t-slate-400';
    if (s < 30) return 'border-t-orange-400';
    return 'border-t-[#E54A42]'; // Brand Red
  };
  
  const getTextColor = (s: number) => {
    if (s < 15) return 'text-slate-500';
    if (s < 30) return 'text-orange-500';
    return 'text-[#E54A42]'; 
  };

  const colorClass = getTextColor(score);
  const borderClass = getColor(score);

  return (
    <div className="relative flex flex-col items-center justify-center p-6">
      {/* Gauge Background */}
      <div className="w-48 h-24 overflow-hidden relative">
        <div className="w-48 h-48 rounded-full border-[12px] border-slate-100 absolute top-0 left-0"></div>
        <div 
          className={`w-48 h-48 rounded-full border-[12px] absolute top-0 left-0 border-l-transparent border-b-transparent border-r-transparent ${borderClass}`}
          style={{ 
            transform: `rotate(${rotation}deg)`, 
            transformOrigin: '50% 50%',
            transition: 'transform 1s ease-out' 
          }}
        ></div>
      </div>
      
      {/* Score Value */}
      <div className="text-center -mt-10 z-10">
        <div className={`text-5xl font-black tracking-tighter font-mono ${colorClass}`}>
          {score.toFixed(1)}
        </div>
        <div className="text-slate-400 text-xs uppercase tracking-[0.2em] mt-2 font-bold">
          奇观指数
        </div>
      </div>
    </div>
  );
};