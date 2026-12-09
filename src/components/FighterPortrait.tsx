import React, { useEffect, useState } from 'react';
import { FighterId, getFighterConfig } from '../game/fighters';
import { getFighterPortraitUrl, subscribeFighterSprites } from '../game/spriteProcessor';

interface FighterPortraitProps {
  fighterId: FighterId;
  className?: string;
  imgClassName?: string;
  flipX?: boolean;
  alt?: string;
}

export const FighterPortrait: React.FC<FighterPortraitProps> = ({
  fighterId,
  className = '',
  imgClassName = '',
  flipX = false,
  alt,
}) => {
  const [, setVersion] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    return subscribeFighterSprites(() => {
      setVersion((v) => v + 1);
    });
  }, [fighterId]);

  const fighter = getFighterConfig(fighterId);
  const url = getFighterPortraitUrl(fighterId);

  if (!url || imgFailed) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg border border-white/10 bg-[#121a2f] font-display text-sm font-black tracking-wider text-[#ffe7a3] ${className}`}
        style={{
          background: `radial-gradient(circle at 50% 35%, ${fighter.accentColor}30, #0d1324 80%)`,
        }}
      >
        {fighter.shortName.slice(0, 3)}
      </div>
    );
  }

  return (
    <div className={`relative flex items-end justify-center overflow-hidden ${className}`}>
      <img
        src={url}
        alt={alt ?? fighter.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`h-full w-full object-contain object-bottom select-none ${
          flipX ? '-scale-x-100' : ''
        } ${imgClassName}`}
        draggable={false}
      />
    </div>
  );
};
