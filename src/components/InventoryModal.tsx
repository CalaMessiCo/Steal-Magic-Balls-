import React, { useState, useEffect } from 'react';
import { GameEngine } from '../game/gameEngine';
import { ARMOR_CONFIGS } from '../game/armors';
import { X, Scroll, HelpCircle, Shield, Sparkles } from 'lucide-react';

interface InventoryModalProps {
  engine: GameEngine;
  onClose: () => void;
  onOpenGate: () => void;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  engine,
  onClose,
  onOpenGate,
}) => {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick(t => t + 1), 250);
    return () => clearInterval(timer);
  }, []);

  const romans: ('I' | 'II' | 'III' | 'IV' | 'V')[] = ['I', 'II', 'III', 'IV', 'V'];
  const user = engine.getUserPlayer();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-2xl rounded-3xl bg-slate-900 border border-cyan-500/40 shadow-2xl p-6 flex flex-col gap-5 text-slate-100 max-h-[88vh] overflow-y-auto">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-all"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Modal Title */}
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-400">
            <Scroll className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-blue-400">
              TÚI ĐỒ, GIÁP & GIẤY MẬT KHẨU
            </h2>
            <p className="text-xs text-slate-400">
              Quản lý thức ăn, vật phẩm chế tạo, giáp phòng thủ và giấy mật khẩu.
            </p>
          </div>
        </div>

        {/* Food & Crafting Materials */}
        <div className="flex flex-col gap-3 rounded-2xl bg-slate-950/60 p-4 border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-300">
              🍎 Thức Ăn & Nguyên Liệu (Độ bão hòa: {Math.round(user.saturation)}/{user.maxSaturation})
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <div className="flex flex-col justify-between p-2.5 rounded-xl bg-slate-900 border border-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-bold text-rose-300">🍎 Táo</span>
                <span className="font-mono font-black text-slate-100">x{user.inventory.apples}</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">+15 bão hòa / +20 HP ngựa (10% rơi Sáp ong)</div>
              <div className="flex gap-1 mt-2">
                <button
                  onClick={() => engine.eatApple(user)}
                  disabled={user.inventory.apples <= 0}
                  className="flex-1 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-bold text-[10px] cursor-pointer"
                >
                  Ăn
                </button>
                <button
                  onClick={() => engine.feedHorseApple(user)}
                  disabled={user.inventory.apples <= 0}
                  className="flex-1 py-1 rounded-lg bg-amber-600/80 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-bold text-[10px] cursor-pointer"
                >
                  Cho Ngựa
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between p-2.5 rounded-xl bg-slate-900 border border-amber-500/30">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-300">🍏 Táo Vàng</span>
                <span className="font-mono font-black text-slate-100">x{user.inventory.goldenApples}</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">+30 bão hòa / Cưỡi ngựa</div>
              <div className="flex gap-1 mt-2">
                <button
                  onClick={() => engine.eatGoldenApple(user)}
                  disabled={user.inventory.goldenApples <= 0}
                  className="flex-1 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-600 text-slate-950 font-bold text-[10px] cursor-pointer"
                >
                  Ăn
                </button>
                <button
                  onClick={() => engine.feedHorseGoldenApple(user)}
                  disabled={user.inventory.goldenApples <= 0}
                  className="flex-1 py-1 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-bold text-[10px] cursor-pointer"
                >
                  Cưỡi Ngựa
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between p-2.5 rounded-xl bg-slate-900 border border-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-bold text-yellow-300">🥇 Thỏi Vàng</span>
                <span className="font-mono font-black text-slate-100">x{user.inventory.goldIngots}</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">Ghép với Táo thành Táo Vàng</div>
            </div>

            <div className="flex flex-col justify-between p-2.5 rounded-xl bg-slate-900 border border-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-bold text-orange-300">🧶 Da Thuộc</span>
                <span className="font-mono font-black text-slate-100">x{user.inventory.leather}</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">Ghép 2 cái thành Giáp Da</div>
            </div>

            <div className="flex flex-col justify-between p-2.5 rounded-xl bg-slate-900 border border-amber-500/20">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-200">🍯 Sáp Ong</span>
                <span className="font-mono font-black text-slate-100">x{user.inventory.beeswax}</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">Lại gần Cần Đồng để làm sạch (-25% oxy hóa) [G]</div>
            </div>
          </div>
        </div>

        {/* Armor Management Section */}
        <div className="flex flex-col gap-3 rounded-2xl bg-slate-950/60 p-4 border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
              <Shield className="h-4 w-4" /> Hệ Thống Giáp Phòng Thủ
            </span>
            {user.equippedArmor && (
              <button
                onClick={() => engine.unequipArmor(user)}
                className="text-[11px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                Tháo giáp
              </button>
            )}
          </div>

          {user.equippedArmor ? (
            <div className="flex items-center justify-between p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/50 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">{ARMOR_CONFIGS[user.equippedArmor.type].icon}</span>
                <div>
                  <div className="font-bold text-cyan-200 flex items-center gap-1.5">
                    {user.equippedArmor.name}
                    {user.equippedArmor.hasThorns && (
                      <span className="px-1.5 py-0.5 rounded bg-fuchsia-500/20 border border-fuchsia-400/50 text-fuchsia-300 text-[10px]">
                        Gai 10 ST
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Giảm {user.equippedArmor.reductionFactor}x sát thương nhận vào • Độ bền: {user.equippedArmor.durability}/{user.equippedArmor.maxDurability}
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-bold text-emerald-400">Đang mặc ✓</span>
            </div>
          ) : (
            <div className="text-xs text-slate-500 italic p-2">Chưa trang bị giáp nào.</div>
          )}

          {user.inventory.armors.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {user.inventory.armors.map(armor => (
                <div
                  key={armor.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{ARMOR_CONFIGS[armor.type].icon}</span>
                    <div>
                      <div className="font-bold text-slate-200">{armor.name}</div>
                      <div className="text-[10px] text-slate-400">
                        -{armor.reductionFactor}x ST • Bền {armor.durability}/{armor.maxDurability}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => engine.equipArmor(user, armor.id)}
                    className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] cursor-pointer"
                  >
                    Mặc
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Collected Password Papers Section */}
        <div className="flex flex-col gap-3 rounded-2xl bg-slate-950/60 p-4 border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" /> 5 Tờ Giấy Mật Khẩu (Đã thu thập: {engine.collectedPapers.size}/5)
            </span>
            {engine.collectedPapers.size === 5 && (
              <button
                onClick={() => {
                  onClose();
                  onOpenGate();
                }}
                className="text-xs text-cyan-400 font-bold underline underline-offset-2 hover:text-cyan-300"
              >
                Mở Cổng Ngay 👉
              </button>
            )}
          </div>

          <div className="grid grid-cols-5 gap-2.5 pt-1">
            {romans.map(r => {
              const paper = engine.collectedPapers.get(r);
              return (
                <div
                  key={r}
                  className={`flex flex-col items-center justify-center py-3 px-2 rounded-xl border transition-all ${
                    paper
                      ? 'bg-amber-950/30 border-amber-500/60 text-amber-300 shadow-md'
                      : 'bg-slate-900/60 border-slate-800 text-slate-600'
                  }`}
                >
                  <span className="text-[11px] font-mono font-bold">[{r}]</span>
                  <span className="font-mono text-xl font-black my-1">
                    {paper ? paper.digit : '?'}
                  </span>
                  <span className="text-[9px]">
                    {paper ? 'Đã thu thập' : 'Chưa có'}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-400 italic">
            * Nhận giấy mật khẩu bằng cách đập vỡ Cần gạt tự tạo với 2 nhát Hồn Trảm (tỉ lệ 50%) hoặc hạ gục BOSS (tỉ lệ 5%).
          </p>
        </div>

        {/* Current Equipped Weapon */}
        <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-950/40 border border-slate-800">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{user.equippedWeapon.icon}</span>
            <div>
              <div className="font-bold text-sm text-slate-200">
                {user.equippedWeapon.name}
              </div>
              <div className="text-[11px] text-slate-400">
                Sát thương tối đa: {user.equippedWeapon.damage} • Cự ly: {user.equippedWeapon.range}m
              </div>
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-amber-400">
            Vũ Khí Hiện Tại
          </span>
        </div>

        {/* Rules & Guide */}
        <div className="flex flex-col gap-2 rounded-2xl bg-slate-950/40 p-4 border border-slate-800 text-xs">
          <div className="font-bold text-slate-200 flex items-center gap-1.5 pb-1 border-b border-slate-800">
            <HelpCircle className="h-4 w-4 text-cyan-400" />
            <span>Cẩm Nang Sinh Tồn & Quy Tắc Mới</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-slate-300 pt-1">
            <div className="p-2 rounded-lg bg-slate-900/50 space-y-1">
              <strong className="text-amber-300">🍎 Thức Ăn, Bão Hòa & Ngựa:</strong>
              <ul className="list-disc list-inside space-y-0.5 text-slate-400">
                <li>Gạt cần (cả bot): 5% rơi Táo Vàng, 10% rơi Thỏi Vàng.</li>
                <li>Táo rải rác trên map: +15 Độ bão hòa. Táo Vàng: +30 Độ bão hòa.</li>
                <li>Có bão hòa khi chạy nhanh (Shift): trừ 1 bão hòa/5s thay cho Magic Balls.</li>
                <li>Đang mất máu có bão hòa: hồi tức thì 3 HP / 1 bão hòa.</li>
                <li>Ngựa (150 HP, chạy nhanh hơn người chơi & quái): Cho ăn Táo Vàng để cưỡi (ngựa chịu đòn thay chủ); cho ăn Táo hồi 20 HP. Giết ngựa: 10% Da thuộc, 5% Giáp da.</li>
              </ul>
            </div>

            <div className="p-2 rounded-lg bg-slate-900/50 space-y-1">
              <strong className="text-cyan-300">🛡️ Giáp, Độ Bền & Chế Tạo:</strong>
              <ul className="list-disc list-inside space-y-0.5 text-slate-400">
                <li>Máy Chế Tạo (1 cái duy nhất nằm ngẫu nhiên trên bản đồ, xem radar góc dưới để tìm): Táo+Vàng→Táo Vàng; 2 Da→Giáp Da; 2 Giáp Xích→Giáp Sắt.</li>
                <li>Giáp Da (50 bền): -1.25x ST | Giáp Xích (100 bền, 4% Cần Sắt): -1.5x ST.</li>
                <li>Giáp Sắt (250 bền, 2% Cần Sắt): -2x ST | Giáp Kim Cương (1000 bền, 3% Cần KC): -3x ST.</li>
                <li>Giáp Vàng (50 bền, 2% Cần Vàng): -4x ST | Giáp Cổ Đại (2000 bền, 1.5% Cần Tối Thượng): -5x ST + Gai 10 ST nếu địch không có giáp.</li>
                <li>Độ bền trừ: Người đánh (-1), Quái (-2), Boss (-4), Vào vùng rìa (-8).</li>
              </ul>
            </div>

            <div className="p-2 rounded-lg bg-slate-900/50 space-y-1 md:col-span-2">
              <strong className="text-purple-300">⚔️ Hồi Phục, Hồn Trảm & Chế Độ:</strong>
              <ul className="list-disc list-inside space-y-0.5 text-slate-400">
                <li><strong>Hồi phục tự nhiên:</strong> Máu xanh (&gt;50%): 1 HP/15s • Máu vàng (26–50%): 1 HP/10s • Máu đỏ (≤25%): 1 HP/5s.</li>
                <li><strong>Hồn Trảm (500 MB):</strong> 120 ST + gây hiệu ứng <em>Cấm hồi phục tự nhiên</em>. Dùng nút <strong>Hồn Hồi</strong> để hóa giải (nếu chỉ giải hiệu ứng thì Hồn Hồi không bị mất).</li>
                <li><strong>Cần Đồng & Sáp Ong:</strong> Ăn táo thường có 10% nhận Sáp ong. Lại gần Cần Đồng bấm [G] (tốn 1 Sáp ong) để giảm 25% oxy hóa (bot cũng làm được).</li>
                <li><strong>Rơi Đồ Khi Chết:</strong> Chết trừ 750 MB (nếu đủ) và làm rơi vũ khí, vật phẩm, giáp (giữ nguyên độ bền). Radar đánh dấu ✕ chỗ chết cũ để nhặt lại (bot cũng nhặt được).</li>
                <li><strong>Giấy Mật Khẩu:</strong> 50% từ Cần Tự Tạo, 5% khi diệt BOSS.</li>
                <li><strong>Chế độ Siêu Khó & Lưu .zip:</strong> Chết 1 phát vào thẳng Shadowing Mode. Hỗ trợ tải xuống/tải lên file .zip để lưu & chơi tiếp.</li>
              </ul>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

