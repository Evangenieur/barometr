import {
  Activity, Armchair, CloudFog, Cpu, Droplets, Eye, Factory, Fuel, GraduationCap, HandCoins,
  HeartPulse, Landmark, Leaf, LineChart, Percent, Scale, ShieldCheck, ShoppingCart, Smile, Swords,
  ThermometerSun, TrainFront, Users, Vote,
  type LucideIcon,
} from 'lucide-react';
import type { DomainDefinition } from '@/lib/domains/types';

const ICONS: Record<string, LucideIcon> = {
  'climate-risk': ThermometerSun,
  'commodities': Fuel,
  'consumer-confidence': HandCoins,
  'corruption': Eye,
  'cost-of-living': ShoppingCart,
  'demographics': Users,
  'digital': Cpu,
  'ecology': Leaf,
  'economic-sectors': Factory,
  'economic-uncertainty': CloudFog,
  'education': GraduationCap,
  'equality': Scale,
  'fiscal': Landmark,
  'freedom': Vote,
  'geopolitical-risk': Swords,
  'health': HeartPulse,
  'inflation': Percent,
  'infrastructure': TrainFront,
  'pensions': Armchair,
  'pmi': Activity,
  'security': ShieldCheck,
  'water-biodiversity': Droplets,
  'wellbeing': Smile,
};

interface DomainIconProps {
  definition: DomainDefinition;
  size?: number;
  className?: string;
}

/** Line icon of a domain. A domain without one here falls back to the emoji of its definition. */
export function DomainIcon({ definition, size = 16, className }: DomainIconProps) {
  const Icon = definition.group === 'outlook' ? LineChart : ICONS[definition.id];
  if (!Icon) {
    return <span className={className} style={{ fontSize: size, lineHeight: 1 }} aria-hidden="true">{definition.icon}</span>;
  }
  return <Icon size={size} strokeWidth={1.75} className={className} aria-hidden="true" />;
}
