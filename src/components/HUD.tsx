import React, { useState, useEffect, useRef } from 'react';
import { GameEngine } from '../game/gameEngine';
import { ARMOR_CONFIGS } from '../game/armors';
import { exportGameToZip, importGameFromZip } from '../utils/saveLoad';
import {
  Trophy,
  ShoppingBag,
  KeyRound,
  Volume2,
  VolumeX,
  Scroll,
  Crosshair,
  ShieldAlert,
  Heart,
  Zap,
  PlusCircle,
  Sparkles,
  MapPin,
  Skull,
  Download,
  Upload,
  Shield,
  AlertTriangle,
  Lock,
} from 'lucide-react';

interface HUDProps {
  engine: GameEngine;
  onOpenGate: () => void;
  onOpenShop: () => void;
  onOpenLeaderboard: () => void;
  onOpenInventory: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  isMinimal?: boolean;
}

export const HUD: React.FC<HUDProps> = ({
  engine,
  onOpenGate,
  onOpenShop,
  onOpenLeaderboard,
  onOpenInventory,
  isMuted,
  onToggleMute,
  isMinimal = false,
}) => {
  const [, setTick] = useState(0);
  const [showHardcoreConfirm, setShowHardcoreConfirm] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let animId: number;
    const loop = () => {
      setTick(t => (t + 1) % 1000000);
      animId = requestAnimationFrame(loop);
    };
    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, []);

  const user = engine.getUserPlayer();
  const hpPct = Math.max(0, Math.min(100, (user.hp / user.maxHp) * 100));
  const satPct = Math.max(0, Math.min(100, (user.saturation / user.maxSaturation) * 100));
  const regenSec = hpPct > 50 ? 15 : hpPct > 25 ? 10 : 5;
  const mountedHorse = engine.getMountedHorse(user);

  const hasPlayerWith20k = engine.players.some(p => p.magicBalls >= 20000);
  const userRank = engine.getUserRank();

  const canAffordSoulSlash = user.magicBalls >= 500 && !user.isDead && !user.isPermanentlyDead;
  const canUseSoulHeal =
    !user.isDead &&
    !user.isPermanentlyDead &&
    (user.antiRegenDebuff
      ? Boolean(user.hasSoulHeal) || user.magicBalls >= 650
      : !user.hasSoulHeal && user.magicBalls >= 650);
  const canAffordShield = user.magicBalls >= 650 && !user.isDead && !user.isPermanentlyDead;
  const canAffordCraftLever = user.magicBalls >= 2500 && !user.isDead && !user.isPermanentlyDead;

  const handleOpenHardcoreConfirm = () => {
    if (engine.isHardcoreMode) return; // Once enabled, cannot be turned off
    setShowHardcoreConfirm(true);
  };

  const handleConfirmHardcore = () => {
    engine.enableHardcoreMode();
    setShowHardcoreConfirm(false);
  };

  const handleSaveZip = async () => {
    try {
      await exportGameToZip(engine);
      engine.addFloatingText(user.x, user.y, '💾 Đã lưu file .zip!', '#38bdf8');
    } catch {
      engine.addEventLog('❌ Lỗi khi xuất file lưu .zip!', 'system');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await importGameFromZip(file, engine);
      const u = engine.getUserPlayer();
      engine.addFloatingText(u.x, u.y, '📂 Tải màn chơi thành công!', '#22c55e');
    } catch (err) {
      engine.addEventLog(
        `❌ Không thể đọc file lưu: ${err instanceof Error ? err.message : 'File lỗi'}`,
        'system'
      );
    }
  };

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-10 flex flex-col p-4 overflow-hidden select-none ${
        isMinimal ? 'justify-end' : 'justify-between'
      }`}
    >
      {/* TOP BAR */}
      {!isMinimal && (
        <div className="flex items-start justify-between gap-4">
          {/* User Stats Card */}
        <div className="pointer-events-auto flex flex-col gap-2 rounded-2xl bg-slate-900/85 p-3.5 backdrop-blur-md border border-slate-700/60 shadow-2xl min-w-[295px] max-w-[330px]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-3 w-3 rounded-full bg-cyan-400 animate-ping" />
              <span className="font-black text-sm tracking-wide text-slate-100">{user.name}</span>
            </div>

            <div className="flex items-center gap-1 rounded-full bg-purple-950/80 px-2.5 py-0.5 border border-purple-500/40 text-[11px] font-bold text-purple-300">
              <Trophy className="h-3 w-3 text-amber-400" />
              <span>Hạng #{userRank}</span>
            </div>
          </div>

          {/* Magic Balls Display */}
          <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-amber-500/15 to-yellow-500/5 px-3 py-1.5 border border-amber-500/30">
            <div className="flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
                🔮
              </div>
              <span className="text-xs font-semibold text-amber-200/90">Magic Balls</span>
            </div>
            <span className="font-mono text-lg font-black text-amber-400 tracking-tight">
              {user.magicBalls.toLocaleString()}
            </span>
          </div>

          {/* Health Bar */}
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[11px] font-semibold text-slate-300">
              <span className="flex items-center gap-1 text-rose-400">
                <Heart className="h-3 w-3 fill-rose-500 text-rose-500" /> Sinh lực
                {user.antiRegenDebuff ? (
                  <span className="text-[10px] text-rose-400 font-bold font-mono animate-pulse">
                    (🚫 Cấm hồi phục!)
                  </span>
                ) : (
                  <span
                    className={`text-[10px] font-normal font-mono ${
                      hpPct > 50 ? 'text-emerald-400' : hpPct > 25 ? 'text-amber-400' : 'text-rose-400'
                    }`}
                  >
                    (+1 HP/{regenSec}s)
                  </span>
                )}
              </span>
              <span className="font-mono text-slate-200">
                {Math.round(user.hp)} / {user.maxHp}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-950/80 p-0.5 border border-slate-700/50">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  hpPct > 50
                    ? 'bg-gradient-to-r from-emerald-500 to-green-400'
                    : hpPct > 25
                    ? 'bg-gradient-to-r from-amber-500 to-yellow-400'
                    : 'bg-gradient-to-r from-rose-600 to-red-500 animate-pulse'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          {/* Saturation Bar & Quick Food Buttons */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span className="font-semibold text-amber-300">🍖 Độ bão hòa</span>
              <span className="font-mono text-[11px] text-amber-200">
                {Math.round(user.saturation)} / {user.maxSaturation}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-950/80 border border-slate-700/50 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-200"
                style={{ width: `${satPct}%` }}
              />
            </div>
            <div className="flex items-center gap-1.5 pt-0.5 text-[10px]">
              <button
                onClick={() => engine.eatApple(user)}
                disabled={user.inventory.apples <= 0}
                className="flex-1 py-1 px-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900/80 border border-rose-500/40 disabled:opacity-40 text-rose-200 font-bold cursor-pointer"
                title="Ăn Táo (+15 Độ bão hòa) [Phím 1]"
              >
                🍎 Táo ({user.inventory.apples}) [1]
              </button>
              <button
                onClick={() => engine.eatGoldenApple(user)}
                disabled={user.inventory.goldenApples <= 0}
                className="flex-1 py-1 px-1.5 rounded-lg bg-amber-950/70 hover:bg-amber-900/80 border border-amber-500/40 disabled:opacity-40 text-amber-200 font-bold cursor-pointer"
                title="Ăn Táo Vàng (+30 Độ bão hòa) [Phím 2]"
              >
                🍏 Vàng ({user.inventory.goldenApples}) [2]
              </button>
            </div>
          </div>

          {/* Equipped Armor & Durability */}
          {user.equippedArmor && (
            <div className="flex items-center justify-between text-[11px] bg-slate-950/70 px-2.5 py-1 rounded-lg border border-cyan-500/30">
              <span className="flex items-center gap-1 font-bold text-cyan-200">
                <span>{ARMOR_CONFIGS[user.equippedArmor.type].icon}</span>
                <span>{user.equippedArmor.name}</span>
                <span className="text-[10px] text-cyan-400 font-mono">(-{user.equippedArmor.reductionFactor}x)</span>
              </span>
              <span className="font-mono text-[10px] text-slate-300">
                Bền: {user.equippedArmor.durability}/{user.equippedArmor.maxDurability}
              </span>
            </div>
          )}

          {/* Mounted Horse HP */}
          {mountedHorse && (
            <div className="flex items-center justify-between text-[11px] bg-amber-950/60 px-2.5 py-1 rounded-lg border border-amber-500/40">
              <span className="font-bold text-amber-300">🐎 Đang cưỡi Ngựa (Chịu đòn thay)</span>
              <span className="font-mono text-amber-200 font-bold">
                {Math.round(mountedHorse.hp)}/{mountedHorse.maxHp} HP
              </span>
            </div>
          )}

          {/* Weapon / Shield / Coords */}
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
            {user.shieldTimeRemaining > 0 ? (
              <span className="flex items-center gap-1 text-cyan-400 font-semibold animate-pulse">
                <ShieldAlert className="h-3.5 w-3.5" /> Khiên: {user.shieldTimeRemaining.toFixed(1)}s
              </span>
            ) : (
              <span className="text-slate-400 flex items-center gap-1 truncate">
                <Crosshair className="h-3 w-3 shrink-0" /> {user.equippedWeapon.name} ({user.equippedWeapon.damage} ST)
              </span>
            )}
            <span className="flex items-center gap-0.5 text-slate-400 shrink-0">
              <MapPin className="h-3 w-3 text-cyan-500" />
              {Math.round(user.x)}, {Math.round(user.y)}
            </span>
          </div>

          {/* Active Sprint Indicator */}
          {user.isSprinting && (
            <div className="flex items-center justify-between text-[11px] font-mono text-amber-300 bg-amber-950/60 px-2 py-0.5 rounded-lg border border-amber-500/40 animate-pulse">
              <span>⚡ Đang bứt tốc (Shift)</span>
              <span>{user.saturation >= 1 ? '-1 Bão hòa / 5s' : '-5 MB / 5s'}</span>
            </div>
          )}

          {/* Hồn Hồi & Anti-Regen Badges */}
          {user.hasSoulHeal && (
            <div className="flex items-center justify-between text-[11px] font-mono text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-500/40">
              <span className="font-bold">✨ Hồn Hồi Bảo Hộ</span>
              <span className="text-[10px] text-emerald-400">Chống chết Hồn Trảm</span>
            </div>
          )}

          {user.antiRegenDebuff && (
            <div className="flex items-center justify-between text-[11px] font-mono text-rose-200 bg-rose-950/80 px-2 py-1 rounded-lg border border-rose-500 animate-pulse">
              <span>🚫 Dính Hồn Trảm: Tắt hồi phục</span>
              <button
                onClick={() => engine.castSoulHeal(user)}
                className="underline font-bold text-emerald-300 cursor-pointer"
              >
                Hóa giải
              </button>
            </div>
          )}

          {/* Inactivity Warning */}
          {user.timeSinceScoreChange && user.timeSinceScoreChange > 40 && !user.isPermanentlyDead && (
            <div
              className={`flex items-center justify-between text-[11px] font-mono px-2 py-0.5 rounded-lg border animate-pulse ${
                user.timeSinceScoreChange > 90
                  ? 'bg-rose-950/80 border-rose-500 text-rose-300 font-bold'
                  : 'bg-amber-950/70 border-amber-500/50 text-amber-300'
              }`}
            >
              <span>⏳ Bất động: {Math.floor(user.timeSinceScoreChange)}s/120s</span>
              <span>(2p = Loại hẳn)</span>
            </div>
          )}

          {/* Shadowing Mode Alert */}
          {user.isPermanentlyDead && (
            <div className="flex items-center justify-between text-[11px] font-mono text-purple-300 bg-purple-950/80 px-2 py-1 rounded-lg border border-purple-500 font-bold animate-pulse">
              <span>👁️ SHADOWING MODE</span>
              <span>{engine.isHardcoreMode ? 'Siêu Khó (1 mạng)' : 'Bị loại vĩnh viễn'}</span>
            </div>
          )}
        </div>

        {/* TOP RIGHT: Navigation, Save/Load, Hardcore & Victory Tracker */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex flex-wrap justify-end items-center gap-1.5 rounded-2xl bg-slate-900/85 p-2 backdrop-blur-md border border-slate-700/60 shadow-xl">
            <button
              onClick={onOpenShop}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition-all cursor-pointer"
              title="Mở Cửa Hàng Vũ Khí (B)"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Shop [B]</span>
            </button>

            <button
              onClick={onOpenLeaderboard}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-300 text-xs font-bold transition-all cursor-pointer"
              title="Bảng Xếp Hạng Top 100 (L / Tab)"
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>BXH [L]</span>
            </button>

            <button
              onClick={onOpenInventory}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-bold transition-all cursor-pointer"
              title="Túi Đồ, Giáp & Giấy Mật Khẩu [I]"
            >
              <Scroll className="h-3.5 w-3.5" />
              <span>Túi [I]</span>
            </button>

            <button
              onClick={onOpenGate}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold transition-all shadow-md cursor-pointer"
              title="Cổng Mật Khẩu (P)"
            >
              <KeyRound className="h-3.5 w-3.5 text-amber-300" />
              <span>Cổng [P]</span>
            </button>

            <button
              onClick={handleOpenHardcoreConfirm}
              disabled={engine.isHardcoreMode}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                engine.isHardcoreMode
                  ? 'bg-rose-600/85 border-rose-400 text-white shadow-md shadow-rose-900/40 cursor-not-allowed'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700 cursor-pointer'
              }`}
              title={
                engine.isHardcoreMode
                  ? 'Chế độ Siêu Khó đã bật và bị khóa vĩnh viễn cho màn chơi này'
                  : 'Bật Chế độ Siêu Khó: Chết 1 phát vào Shadowing Mode (Không thể tắt)'
              }
            >
              {engine.isHardcoreMode ? <Skull className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
              <span>{engine.isHardcoreMode ? 'Siêu Khó: BẬT' : 'Siêu Khó: TẮT'}</span>
              {engine.isHardcoreMode && <Lock className="h-3 w-3 text-rose-200" />}
            </button>

            <button
              onClick={handleSaveZip}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition-all cursor-pointer"
              title="Lưu màn chơi thành file .zip"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Lưu .zip</span>
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs font-bold transition-all cursor-pointer"
              title="Tải file .zip để chơi tiếp"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Tải .zip</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              onClick={onToggleMute}
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all cursor-pointer"
              title={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            >
              {isMuted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
            </button>
          </div>

          {/* Victory Goals Tracker Widget */}
          <div className="pointer-events-auto flex flex-col gap-1.5 rounded-2xl bg-slate-900/85 p-3 backdrop-blur-md border border-slate-700/60 shadow-xl min-w-[260px] text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
              <span className="font-bold text-amber-400 flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" /> Điều Kiện Thắng Game
              </span>
              <span className="text-[10px] text-slate-400">Map 2500x2500</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300">⚔️ Người chơi bị diệt:</span>
              <span className={`font-mono font-bold ${engine.totalPlayersKilled >= 500 ? 'text-emerald-400' : 'text-slate-300'}`}>
                {engine.totalPlayersKilled} / 500 {engine.totalPlayersKilled >= 500 && '✓'}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300">💰 Ai đó có ≥20.000 MB:</span>
              <span className={`font-mono font-bold ${hasPlayerWith20k ? 'text-emerald-400' : 'text-amber-400'}`}>
                {hasPlayerWith20k ? 'Đạt chuẩn ✓' : 'Chưa có'}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300">👑 Tiêu diệt BOSS:</span>
              <span className={`font-mono font-bold ${engine.totalBossesKilled >= 1 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {engine.totalBossesKilled} / 1 {engine.totalBossesKilled >= 1 && '✓'}
              </span>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-slate-800">
              <span className="text-slate-300">📜 Giấy mật khẩu:</span>
              <span className={`font-mono font-bold ${engine.collectedPapers.size === 5 ? 'text-emerald-400' : 'text-cyan-400'}`}>
                {engine.collectedPapers.size} / 5
              </span>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* MIDDLE LEFT: Event / Battle Log */}
      {!isMinimal && (
        <div className="flex flex-col gap-1 max-w-sm pointer-events-none mt-2">
          {engine.eventLog.slice(0, 5).map((log, index) => (
            <div
              key={index}
              className={`text-xs px-2.5 py-1 rounded-lg backdrop-blur-md shadow-md border ${
                log.type === 'kill'
                  ? 'bg-rose-950/70 border-rose-800/50 text-rose-200'
                  : log.type === 'boss'
                  ? 'bg-purple-950/80 border-purple-700/60 text-amber-300 font-bold animate-pulse'
                  : log.type === 'paper'
                  ? 'bg-amber-950/70 border-amber-600/50 text-yellow-300 font-semibold'
                  : log.type === 'lever'
                  ? 'bg-slate-900/70 border-slate-700/50 text-slate-300'
                  : 'bg-slate-900/60 border-slate-800/40 text-slate-400'
              }`}
            >
              {log.text}
            </div>
          ))}
        </div>
      )}

      {/* BOTTOM CENTER: Action Spells Hotbar */}
      <div className="flex flex-col items-center gap-2">
        {!isMinimal && (
          <div className="rounded-full bg-slate-900/80 px-4 py-1 backdrop-blur-md border border-slate-700/50 text-[11px] text-slate-300 flex items-center gap-3">
            <span>🎮 <strong className="text-slate-100">WASD</strong> Di chuyển</span>
            <span>•</span>
            <span className={user.isSprinting ? 'text-amber-400 font-bold animate-pulse' : ''}>
              ⚡ <strong className="text-amber-300">Shift</strong> Bứt tốc ({user.saturation >= 1 ? '-1 Bão hòa/5s' : '-5 MB/5s'})
            </span>
            <span>•</span>
            <span>🖱️ <strong className="text-slate-100">Chuột Trái</strong> Tấn công</span>
            <span>•</span>
            <span>🕹️ <strong className="text-amber-300">Chuột Phải / F</strong> Gạt cần</span>
            <span>•</span>
            <span>👁️ <strong className="text-cyan-300">M</strong> Ẩn/Hiện bảng</span>
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-3 rounded-3xl bg-slate-900/90 p-2.5 backdrop-blur-lg border border-slate-700/70 shadow-2xl">
          {!isMinimal && user.equippedWeapon.isRanged && user.equippedWeapon.specialSkillName && (
            <button
              onClick={() => engine.castWeaponSpecialSkill(user, 0)}
              disabled={Boolean(user.weaponSkillCooldown && user.weaponSkillCooldown > 0)}
              className={`group relative flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border transition-all ${
                !user.weaponSkillCooldown || user.weaponSkillCooldown <= 0
                  ? 'bg-gradient-to-br from-fuchsia-600 to-purple-800 border-fuchsia-400 text-white hover:scale-105 active:scale-95 shadow-lg shadow-purple-900/40 cursor-pointer animate-pulse'
                  : 'bg-slate-800/60 border-slate-700/40 text-slate-500 cursor-not-allowed'
              }`}
              title={user.equippedWeapon.specialSkillDesc || 'Chiêu đặc biệt vũ khí tầm xa'}
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-950/80 border border-purple-500/40 text-purple-300 font-bold text-sm">
                X
              </div>
              <div className="flex flex-col text-left">
                <span className="text-xs font-black tracking-wide text-purple-100 flex items-center gap-1">
                  <span>{user.equippedWeapon.icon}</span> {user.equippedWeapon.specialSkillName}
                </span>
                <span className="text-[10px] font-mono text-purple-200/80">
                  {user.weaponSkillCooldown && user.weaponSkillCooldown > 0
                    ? `Hồi: ${user.weaponSkillCooldown.toFixed(1)}s`
                    : 'Chiêu đặc biệt [X]'}
                </span>
              </div>
            </button>
          )}

          <button
            onClick={() => engine.castSoulSlash(user)}
            disabled={!canAffordSoulSlash}
            className={`group relative flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border transition-all ${
              canAffordSoulSlash
                ? 'bg-gradient-to-br from-cyan-600 to-blue-700 border-cyan-400 text-white hover:scale-105 active:scale-95 shadow-lg shadow-cyan-900/40 cursor-pointer'
                : 'bg-slate-800/60 border-slate-700/40 text-slate-500 cursor-not-allowed'
            }`}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-950/80 border border-cyan-500/40 text-cyan-300">
              <Zap className="h-4 w-4" />
            </div>
            <div className="flex flex-col text-left">
              <span className="text-xs font-black tracking-wide text-cyan-100">
                Hồn Trảm
              </span>
              <span className="text-[10px] font-mono text-cyan-200/80">500 MB • 120 ST + Cấm hồi</span>
            </div>
          </button>

          <button
            onClick={() => engine.castSoulHeal(user)}
            disabled={!canUseSoulHeal}
            className={`group relative flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border transition-all ${
              user.antiRegenDebuff && canUseSoulHeal
                ? 'bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-300 text-white hover:scale-105 active:scale-95 shadow-lg cursor-pointer animate-pulse'
                : user.hasSoulHeal
                ? 'bg-emerald-950/80 border-emerald-400 text-emerald-200 cursor-default shadow-md shadow-emerald-900/40'
                : canUseSoulHeal
                ? 'bg-gradient-to-br from-emerald-600 to-teal-700 border-emerald-400 text-white hover:scale-105 active:scale-95 shadow-lg shadow-emerald-900/40 cursor-pointer'
                : 'bg-slate-800/60 border-slate-700/40 text-slate-500 cursor-not-allowed'
            }`}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border bg-emerald-950/80 border-emerald-500/40 text-emerald-300">
              <Heart className="h-4 w-4" />
            </div>
            <div className="flex flex-col text-left">
              <span className="text-xs font-black tracking-wide text-emerald-100">
                Hồn Hồi {user.hasSoulHeal && '✓'}
              </span>
              <span className="text-[10px] font-mono text-emerald-200/80">
                {user.antiRegenDebuff
                  ? user.hasSoulHeal
                    ? 'Hóa giải (Không mất)'
                    : '650 MB • Hóa giải & Giữ'
                  : user.hasSoulHeal
                  ? 'Đã kích hoạt bảo vệ'
                  : '650 MB • Chống chết Hồn Trảm'}
              </span>
            </div>
          </button>

          <button
            onClick={() => engine.castShield(user)}
            disabled={!canAffordShield}
            className={`group relative flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border transition-all ${
              canAffordShield
                ? 'bg-gradient-to-br from-amber-600 to-indigo-700 border-amber-400 text-white hover:scale-105 active:scale-95 shadow-lg shadow-amber-900/40 cursor-pointer'
                : 'bg-slate-800/60 border-slate-700/40 text-slate-500 cursor-not-allowed'
            }`}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-950/80 border border-amber-500/40 text-amber-300">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div className="flex flex-col text-left">
              <span className="text-xs font-black tracking-wide text-amber-100">
                Khiên Thần
              </span>
              <span className="text-[10px] font-mono text-amber-200/80">650 MB • Bất tử 5s</span>
            </div>
          </button>

          {!isMinimal && (
            <button
              onClick={() => engine.craftLever(user)}
              disabled={!canAffordCraftLever}
              className={`group relative flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border transition-all ${
                canAffordCraftLever
                  ? 'bg-gradient-to-br from-purple-600 to-indigo-700 border-purple-400 text-white hover:scale-105 active:scale-95 shadow-lg shadow-purple-900/40 cursor-pointer'
                  : 'bg-slate-800/60 border-slate-700/40 text-slate-500 cursor-not-allowed'
              }`}
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-950/80 border border-purple-500/40 text-purple-300 font-bold text-sm">
                C
              </div>
              <div className="flex flex-col text-left">
                <span className="text-xs font-black tracking-wide text-purple-100 flex items-center gap-1">
                  <PlusCircle className="h-3 w-3 text-purple-300" /> Tạo Cần Gạt
                </span>
                <span className="text-[10px] font-mono text-purple-200/80">2500 MB • 50% ra giấy</span>
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Hardcore Mode Confirmation Modal */}
      {showHardcoreConfirm && !engine.isHardcoreMode && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-rose-500/60 shadow-2xl p-6 flex flex-col gap-4 text-slate-100">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-500/20 border border-rose-500/50 text-rose-400">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-rose-300">
                  XÁC NHẬN BẬT CHẾ ĐỘ SIÊU KHÓ
                </h3>
                <p className="text-xs text-slate-400">
                  Thử thách sinh tồn khắc nghiệt nhất
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-rose-950/40 border border-rose-500/30 p-3.5 text-xs text-slate-200 space-y-2 leading-relaxed">
              <p>
                • Nếu bạn bị hạ gục dù chỉ <strong className="text-rose-300">1 lần</strong>, bạn sẽ lập tức bị loại vĩnh viễn và chuyển sang <strong className="text-purple-300">Shadowing Mode</strong> (không thể hồi sinh, kể cả khi đủ 750 Magic Balls).
              </p>
              <p className="font-bold text-amber-300 flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>Một khi đã bật, bạn KHÔNG THỂ TẮT lại chế độ này trong suốt màn chơi!</span>
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                onClick={() => setShowHardcoreConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-300 transition-all cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleConfirmHardcore}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-xs font-black text-white shadow-lg shadow-rose-950/60 transition-all cursor-pointer"
              >
                <Skull className="h-3.5 w-3.5" />
                <span>Xác nhận bật Siêu Khó</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

