/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { GameEngine } from './game/gameEngine';
import { GameCanvas } from './components/GameCanvas';
import { HUD } from './components/HUD';
import { PasswordGateModal } from './components/PasswordGateModal';
import { ShopModal } from './components/ShopModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { InventoryModal } from './components/InventoryModal';
import { CraftingModal } from './components/CraftingModal';
import { VictoryModal } from './components/VictoryModal';
import { Minimap } from './components/Minimap';
import { sound } from './utils/audio';

export default function App() {
  // Single game engine instance
  const [engineKey, setEngineKey] = useState(0);
  const engine = useMemo(() => new GameEngine(), [engineKey]);

  // Modals state
  const [showGateModal, setShowGateModal] = useState(false);
  const [showShopModal, setShowShopModal] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [showInventoryModal, setShowInventoryModal] = useState(false);
  const [showCraftingModal, setShowCraftingModal] = useState(false);
  const [showVictoryModal, setShowVictoryModal] = useState(false);
  const [showPanels, setShowPanels] = useState(true);
  const [isMuted, setIsMuted] = useState(sound.getIsMuted());

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'm' || e.key === 'M') {
        setShowPanels(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = sound.toggleMute();
    setIsMuted(nextMuted);
  }, []);

  const handleRestart = useCallback(() => {
    setShowVictoryModal(false);
    setShowGateModal(false);
    setShowShopModal(false);
    setShowLeaderboardModal(false);
    setShowInventoryModal(false);
    setShowCraftingModal(false);
    setEngineKey(prev => prev + 1);
  }, []);

  const handleVictory = useCallback(() => {
    setShowGateModal(false);
    setShowVictoryModal(true);
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950 text-slate-100 font-sans select-none">
      
      {/* 2D Canvas Viewport */}
      <GameCanvas
        engine={engine}
        onOpenGate={() => setShowGateModal(true)}
        onOpenShop={() => setShowShopModal(true)}
        onOpenLeaderboard={() => setShowLeaderboardModal(true)}
        onOpenInventory={() => setShowInventoryModal(true)}
        onOpenCrafting={() => setShowCraftingModal(true)}
      />

      {/* Main Game HUD & Radar Minimap (Toggleable with [M]; Hồn Trảm / Hồn Hồi / Khiên Thần buttons remain visible) */}
      <HUD
        engine={engine}
        onOpenGate={() => setShowGateModal(true)}
        onOpenShop={() => setShowShopModal(true)}
        onOpenLeaderboard={() => setShowLeaderboardModal(true)}
        onOpenInventory={() => setShowInventoryModal(true)}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        isMinimal={!showPanels}
      />

      {showPanels ? (
        <Minimap engine={engine} />
      ) : (
        <button
          onClick={() => setShowPanels(true)}
          className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-lg bg-slate-900/65 hover:bg-slate-800/85 border border-slate-700/50 text-[11px] font-semibold text-slate-300 backdrop-blur-sm transition-all cursor-pointer"
          title="Hiện lại các bảng giao diện [M]"
        >
          👁️ Hiện bảng [M]
        </button>
      )}

      {/* MODALS */}
      {showGateModal && (
        <PasswordGateModal
          engine={engine}
          onClose={() => setShowGateModal(false)}
          onVictory={handleVictory}
        />
      )}

      {showShopModal && (
        <ShopModal
          engine={engine}
          onClose={() => setShowShopModal(false)}
        />
      )}

      {showLeaderboardModal && (
        <LeaderboardModal
          engine={engine}
          onClose={() => setShowLeaderboardModal(false)}
        />
      )}

      {showInventoryModal && (
        <InventoryModal
          engine={engine}
          onClose={() => setShowInventoryModal(false)}
          onOpenGate={() => {
            setShowInventoryModal(false);
            setShowGateModal(true);
          }}
        />
      )}

      {showCraftingModal && (
        <CraftingModal
          engine={engine}
          onClose={() => setShowCraftingModal(false)}
        />
      )}

      {showVictoryModal && (
        <VictoryModal
          engine={engine}
          onRestart={handleRestart}
        />
      )}

    </div>
  );
}

