import React from 'react';
import {
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Navigation,
  RotateCw,
} from 'lucide-react';

export function ManeuverIcon({ maneuverType, modifier, className = 'h-4 w-4' }) {
  if (maneuverType === 'arrive') return <Flag className={className} />;
  if (maneuverType === 'depart') return <Navigation className={className} />;
  if (maneuverType === 'roundabout' || maneuverType === 'rotary') {
    return <RotateCw className={className} />;
  }
  if (modifier && modifier.includes('left')) {
    return <CornerUpLeft className={className} />;
  }
  if (modifier && modifier.includes('right')) {
    return <CornerUpRight className={className} />;
  }
  return <ArrowUp className={className} />;
}
