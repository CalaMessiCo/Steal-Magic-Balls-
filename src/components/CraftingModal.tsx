import React, { useState, useEffect } from 'react';
import { GameEngine } from '../game/gameEngine';
import { X, Hammer, ArrowRight, Sparkles, MapPin } from 'lucide-react';

interface CraftingModalProps {
  engine: GameEngine;
  onClose: () => void;
}

type CraftIngredient = 'apple' | 'gold_ingot' | 'leather' | 'armor_chainmail';

const INGREDIENT_META: Record<CraftIngredient, { label: string; icon: string; color: string }> = {
  apple: { label: 'Táo', icon: '🍎', color: 'border-rose-500/50 bg-rose-950/40 text-rose-200' },
  gold_ingot: { label: 'Thỏi Vàng', icon: '🥇', color: 'border-amber-500/50 bg-amber-950/40 text-amber-200' },
  leather: { label: 'Da Thuộc', icon: '🧶', color: 'border-orange-500/50 bg-orange-950/40 text-orange-200' },
  armor_chainmail: { label: 'Giáp Xích', icon: '⛓️', color: 'border-slate-400/50 bg-slate-800/70 text-slate-200' },
};

export const CraftingModal: React.FC<CraftingModalProps> = ({ engine, onClose }) => {
  const [, setTick] = useState(0);
  const [slot1, setSlot1] = useState<CraftIngredient | null>(null);
  const [slot2, setSlot2] = useState<CraftIngredient | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setTick(t => t + 1), 200);
    return () => clearInterval(timer);
  }, []);

  const user = engine.getUserPlayer();
  const distToMachine = Math.hypot(user.x - engine.craftingMachine.x, user.y - engine.craftingMachine.y);
  const isNearMachine = distToMachine <= 7.5;

  const chainmailCount =
    (user.equippedArmor?.type === 'chainmail' ? 1 : 0) +
    user.inventory.armors.filter(a => a.type === 'chainmail').length;

  const getAvailableCount = (type: CraftIngredient) => {
    let total = 0;
    if (type === 'apple') total = user.inventory.apples;
    else if (type === 'gold_ingot') total = user.inventory.goldIngots;
    else if (type === 'leather') total = user.inventory.leather;
    else if (type === 'armor_chainmail') total = chainmailCount;

    if (slot1 === type) total--;
    if (slot2 === type) total--;
    return Math.max(0, total);
  };

  const handleSelectIngredient = (type: CraftIngredient) => {
    if (getAvailableCount(type) <= 0) return;
    setFeedback(null);
    if (!slot1) setSlot1(type);
    else if (!slot2) setSlot2(type);
  };

  const resultPreview = GameEngine.getCraftResultPreview(slot1, slot2);

  const handleCraft = () => {
    if (!slot1 || !slot2 || !resultPreview) return;
    const res = engine.craftInMachine(user, slot1, slot2);
    setFeedback({ ok: res.success, msg: res.message });
    if (res.success) {
      setSlot1(null);
      setSlot2(null);
    }
  };

  const ingredients: CraftIngredient[] = ['apple', 'gold_ingot', 'leather', 'armor_chainmail'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-xl rounded-3xl bg-slate-900 border border-amber-500/40 shadow-2xl p-6 flex flex-col gap-5 text-slate-100 max-h-[88vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-all"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Title */}
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400">
            <Hammer className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-300 to-orange-400">
              MÁY CHẾ TẠO DUY NHẤT
            </h2>
            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-amber-400" />
              Ghép nguyên liệu chế tạo trang bị & Táo Vàng •{' '}
              <span className={isNearMachine ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                {isNearMachine ? 'Đang ở gần máy ✓' : `Cách ${Math.round(distToMachine)}m (Cần ≤ 7m)`}
              </span>
            </p>
          </div>
        </div>

        {/* 2 Input Slots + 1 Result Slot */}
        <div className="rounded-2xl bg-slate-950/70 p-5 border border-slate-800 flex flex-col items-center gap-4">
          <div className="flex items-center justify-center gap-3 w-full">
            {/* Slot 1 */}
            <button
              onClick={() => setSlot1(null)}
              className={`h-24 w-24 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                slot1
                  ? INGREDIENT_META[slot1].color
                  : 'border-dashed border-slate-700 bg-slate-900/60 text-slate-500 hover:border-slate-500'
              }`}
              title={slot1 ? 'Bấm để lấy lại nguyên liệu' : 'Ô nguyên liệu 1'}
            >
              {slot1 ? (
                <>
                  <span className="text-3xl">{INGREDIENT_META[slot1].icon}</span>
                  <span className="text-[11px] font-bold">{INGREDIENT_META[slot1].label}</span>
                </>
              ) : (
                <span className="text-xs font-mono">Ô Đồ 1</span>
              )}
            </button>

            <span className="text-xl font-black text-slate-500">+</span>

            {/* Slot 2 */}
            <button
              onClick={() => setSlot2(null)}
              className={`h-24 w-24 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                slot2
                  ? INGREDIENT_META[slot2].color
                  : 'border-dashed border-slate-700 bg-slate-900/60 text-slate-500 hover:border-slate-500'
              }`}
              title={slot2 ? 'Bấm để lấy lại nguyên liệu' : 'Ô nguyên liệu 2'}
            >
              {slot2 ? (
                <>
                  <span className="text-3xl">{INGREDIENT_META[slot2].icon}</span>
                  <span className="text-[11px] font-bold">{INGREDIENT_META[slot2].label}</span>
                </>
              ) : (
                <span className="text-xs font-mono">Ô Đồ 2</span>
              )}
            </button>

            <ArrowRight className="h-6 w-6 text-amber-400 mx-1" />

            {/* Output / Result Slot */}
            <button
              onClick={handleCraft}
              disabled={!resultPreview || !isNearMachine}
              className={`h-24 w-28 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 px-2 text-center transition-all ${
                resultPreview && isNearMachine
                  ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200 hover:scale-105 active:scale-95 shadow-lg shadow-emerald-900/40 cursor-pointer'
                  : resultPreview
                  ? 'border-amber-500/40 bg-amber-950/30 text-amber-300 cursor-not-allowed'
                  : 'border-slate-800 bg-slate-900/40 text-slate-600 cursor-default'
              }`}
            >
              {resultPreview ? (
                <>
                  <span className="text-3xl">{resultPreview.icon}</span>
                  <span className="text-[10px] font-bold leading-tight">{resultPreview.label.split(' (')[0]}</span>
                </>
              ) : (
                <span className="text-xs font-mono">Kết Quả</span>
              )}
            </button>
          </div>

          {resultPreview && (
            <button
              onClick={handleCraft}
              disabled={!isNearMachine}
              className={`w-full py-2.5 rounded-xl font-black text-sm transition-all ${
                isNearMachine
                  ? 'bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 cursor-pointer shadow-lg'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              {isNearMachine ? `CHẾ TẠO NGAY: ${resultPreview.icon} ${resultPreview.label}` : 'Hãy lại gần Máy Chế Tạo (≤ 7m) để chế tạo'}
            </button>
          )}

          {feedback && (
            <div
              className={`w-full px-3 py-2 rounded-xl text-xs font-semibold border ${
                feedback.ok
                  ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                  : 'bg-rose-950/60 border-rose-500/50 text-rose-300'
              }`}
            >
              {feedback.msg}
            </div>
          )}
        </div>

        {/* Selectable Ingredients from Player Inventory */}
        <div className="flex flex-col gap-2">
          <div className="text-xs font-bold text-slate-300">Nguyên Liệu Trong Túi (Bấm để đưa vào ô chế tạo):</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {ingredients.map(ing => {
              const count = getAvailableCount(ing);
              const meta = INGREDIENT_META[ing];
              return (
                <button
                  key={ing}
                  onClick={() => handleSelectIngredient(ing)}
                  disabled={count <= 0 || (slot1 !== null && slot2 !== null)}
                  className={`flex flex-col items-center p-3 rounded-xl border transition-all ${
                    count > 0 && (!slot1 || !slot2)
                      ? `${meta.color} hover:scale-105 active:scale-95 cursor-pointer`
                      : 'border-slate-800 bg-slate-950/50 text-slate-600 cursor-not-allowed'
                  }`}
                >
                  <span className="text-2xl">{meta.icon}</span>
                  <span className="text-xs font-bold mt-1">{meta.label}</span>
                  <span className="text-[11px] font-mono mt-0.5">Số lượng: {count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Recipes Guide */}
        <div className="rounded-2xl bg-slate-950/50 p-3.5 border border-slate-800 text-xs flex flex-col gap-1.5">
          <div className="font-bold text-amber-300 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" /> Công Thức Chế Tạo (Cả bạn & Bot đều dùng được):
          </div>
          <div className="text-slate-300">• 🍎 <strong>Táo</strong> + 🥇 <strong>Thỏi Vàng</strong> → 🍏 <strong>Táo Vàng</strong> (+30 Độ bão hòa / Thuần hóa Ngựa)</div>
          <div className="text-slate-300">• 🧶 <strong>2 Da Thuộc</strong> → 🧥 <strong>Giáp Da</strong> (-1.25x sát thương, 50 độ bền)</div>
          <div className="text-slate-300">• ⛓️ <strong>2 Giáp Xích</strong> → 🛡️ <strong>Giáp Sắt</strong> (-2x sát thương, 250 độ bền)</div>
        </div>
      </div>
    </div>
  );
};
