import { ArmorItem, ArmorType } from '../types/game';

export const ARMOR_CONFIGS: Record<
  ArmorType,
  {
    name: string;
    reductionFactor: number;
    maxDurability: number;
    hasThorns?: boolean;
    color: string;
    icon: string;
  }
> = {
  leather: {
    name: 'Giáp Da',
    reductionFactor: 1.25,
    maxDurability: 50,
    color: '#b45309',
    icon: '🧥',
  },
  chainmail: {
    name: 'Giáp Xích',
    reductionFactor: 1.5,
    maxDurability: 100,
    color: '#94a3b8',
    icon: '⛓️',
  },
  iron: {
    name: 'Giáp Sắt',
    reductionFactor: 2,
    maxDurability: 250,
    color: '#cbd5e1',
    icon: '🛡️',
  },
  diamond: {
    name: 'Giáp Kim Cương',
    reductionFactor: 3,
    maxDurability: 1000,
    color: '#38bdf8',
    icon: '💎',
  },
  gold: {
    name: 'Giáp Vàng',
    reductionFactor: 4,
    maxDurability: 50,
    color: '#fbbf24',
    icon: '👑',
  },
  ancient: {
    name: 'Giáp Cổ Đại',
    reductionFactor: 5,
    maxDurability: 2000,
    hasThorns: true,
    color: '#e879f9',
    icon: '🔱',
  },
};

export function createArmor(type: ArmorType): ArmorItem {
  const cfg = ARMOR_CONFIGS[type];
  return {
    id: `armor_${type}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    name: cfg.name,
    reductionFactor: cfg.reductionFactor,
    durability: cfg.maxDurability,
    maxDurability: cfg.maxDurability,
    hasThorns: cfg.hasThorns,
  };
}
