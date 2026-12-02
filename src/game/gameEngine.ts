import {
  Player,
  Lever,
  Monster,
  Projectile,
  Particle,
  FloatingText,
  Wall,
  PasswordGate,
  PasswordPaper,
  GameVictoryStats,
  LeverType,
  Horse,
  GroundItem,
  CraftingMachine,
  ArmorItem,
  ArmorType,
} from '../types/game';
import { generateWorld, MAP_SIZE } from './worldGenerator';
import { SpatialGrid } from '../utils/spatialGrid';
import { sound } from '../utils/audio';
import { WEAPONS } from './weapons';
import { createArmor } from './armors';

const ARMOR_PRIORITY: Record<ArmorType, number> = {
  leather: 1,
  chainmail: 2,
  iron: 3,
  diamond: 4,
  gold: 5,
  ancient: 6,
};

export class GameEngine {
  public players: Player[] = [];
  public levers: Lever[] = [];
  public walls: Wall[] = [];
  public passwordGate!: PasswordGate;
  public craftingMachine!: CraftingMachine;
  public monsters: Monster[] = [];
  public horses: Horse[] = [];
  public groundItems: GroundItem[] = [];
  public projectiles: Projectile[] = [];
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];

  // Spatial grids for ultra-fast queries
  public leverGrid: SpatialGrid<Lever>;
  public wallGrid: SpatialGrid<Wall>;

  // Game stats & mode
  public totalPlayersKilled: number = 0;
  public totalBossesKilled: number = 0;
  public isWon: boolean = false;
  public isHardcoreMode: boolean = false;
  public lastUserDeathPos: { x: number; y: number } | null = null;

  // User collected papers: map from 'I'|'II'|'III'|'IV'|'V' to digit
  public collectedPapers: Map<string, PasswordPaper> = new Map();

  // Timers
  private monsterSpawnTimer: number = 0;
  private appleSpawnTimer: number = 0;
  private horseSpawnTimer: number = 0;
  private globalTimer: number = 0;
  private distantBotIndex: number = 1;
  private lastUserAimAngle: number = 0;

  // Kill feed / event log
  public eventLog: { text: string; time: number; type: 'kill' | 'boss' | 'lever' | 'paper' | 'system' }[] = [];
  public activeMultiKill: { title: string; count: number; bonus: number; timestamp: number } | null = null;

  constructor(hardcore: boolean = false) {
    this.isHardcoreMode = hardcore;
    this.leverGrid = new SpatialGrid<Lever>(MAP_SIZE, MAP_SIZE, 50);
    this.wallGrid = new SpatialGrid<Wall>(MAP_SIZE, MAP_SIZE, 40);
    this.initGame();
  }

  public enableHardcoreMode(): void {
    if (this.isHardcoreMode) return;
    this.isHardcoreMode = true;
    const user = this.getUserPlayer();
    this.addFloatingText(user.x, user.y, '💀 ĐÃ BẬT SIÊU KHÓ!', '#f43f5e');
    this.addEventLog(
      '💀 Đã BẬT Chế Độ Siêu Khó (Khóa vĩnh viễn): Chết 1 phát sẽ vào thẳng Shadowing Mode!',
      'system'
    );
  }

  public initGame() {
    const world = generateWorld();
    this.players = world.players;
    this.levers = world.levers;
    this.walls = world.walls;
    this.passwordGate = world.passwordGate;
    this.craftingMachine = world.craftingMachine;
    this.horses = world.horses;
    this.groundItems = world.groundItems;
    this.monsters = [];
    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.totalPlayersKilled = 0;
    this.totalBossesKilled = 0;
    this.isWon = false;
    this.lastUserDeathPos = null;
    this.collectedPapers.clear();

    this.rebuildLeverGrid();
    this.rebuildWallGrid();

    this.addEventLog('Chào mừng đến với Steal Magic Balls! Hãy tranh giành cần gạt và sống sót.', 'system');
    this.addEventLog('Bạn có 5 giây miễn nhiễm sát thương. Nhấn chuột phải vào cần gạt để thu thập Magic Balls.', 'system');
  }

  public rebuildLeverGrid() {
    this.leverGrid.clear();
    for (const lever of this.levers) {
      if (!lever.isDisposed) {
        this.leverGrid.insert(lever);
      }
    }
  }

  public rebuildWallGrid() {
    this.wallGrid.clear();
    for (const wall of this.walls) {
      this.wallGrid.insert(wall);
    }
  }

  public getUserPlayer(): Player {
    return this.players[0];
  }

  public addEventLog(text: string, type: 'kill' | 'boss' | 'lever' | 'paper' | 'system' = 'system') {
    this.eventLog.unshift({ text, time: Date.now(), type });
    if (this.eventLog.length > 30) {
      this.eventLog.pop();
    }
  }

  public addFloatingText(x: number, y: number, text: string, color: string = '#facc15') {
    this.floatingTexts.push({
      id: Math.random().toString(),
      x,
      y,
      text,
      color,
      life: 0,
      maxLife: 1.2,
    });
  }

  public addBloodParticles(x: number, y: number, color: string = '#ef4444', count: number = 6) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 3;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.3,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  // --- INVENTORY, FOOD, ARMOR & CRAFTING ---

  public giveArmorToPlayer(player: Player, armor: ArmorItem) {
    if (!player.equippedArmor) {
      player.equippedArmor = armor;
    } else if (!player.isUser && ARMOR_PRIORITY[armor.type] > ARMOR_PRIORITY[player.equippedArmor.type]) {
      // Bots auto-upgrade to stronger armor and store old one
      player.inventory.armors.push(player.equippedArmor);
      player.equippedArmor = armor;
    } else {
      player.inventory.armors.push(armor);
    }
  }

  public equipArmor(player: Player, armorId: string): boolean {
    if (player.isDead || player.isPermanentlyDead) return false;
    const idx = player.inventory.armors.findIndex(a => a.id === armorId);
    if (idx === -1) return false;

    const chosen = player.inventory.armors[idx];
    player.inventory.armors.splice(idx, 1);

    if (player.equippedArmor) {
      player.inventory.armors.push(player.equippedArmor);
    }
    player.equippedArmor = chosen;

    if (player.isUser) {
      this.addFloatingText(player.x, player.y, `🛡️ Trang bị ${chosen.name}!`, '#38bdf8');
      this.addEventLog(`Bạn đã trang bị ${chosen.name} (Giảm ${chosen.reductionFactor}x ST, Độ bền ${chosen.durability}).`, 'system');
    }
    return true;
  }

  public unequipArmor(player: Player): boolean {
    if (!player.equippedArmor) return false;
    player.inventory.armors.push(player.equippedArmor);
    player.equippedArmor = null;
    return true;
  }

  public consumeArmorDurability(player: Player, amount: number) {
    if (!player.equippedArmor) return;
    player.equippedArmor.durability -= amount;
    if (player.equippedArmor.durability <= 0) {
      const brokenName = player.equippedArmor.name;
      player.equippedArmor = null;
      if (player.isUser) {
        this.addFloatingText(player.x, player.y, `💔 ${brokenName} ĐÃ VỠ!`, '#ef4444');
        this.addEventLog(`💔 ${brokenName} của bạn đã hết độ bền và bị phá hủy!`, 'system');
      } else if (player.inventory.armors.length > 0) {
        // Bot auto-equips backup armor
        player.inventory.armors.sort((a, b) => ARMOR_PRIORITY[b.type] - ARMOR_PRIORITY[a.type]);
        player.equippedArmor = player.inventory.armors.shift() || null;
      }
    }
  }

  public applySaturationHealing(player: Player) {
    if (player.isDead || player.isPermanentlyDead) return;
    let totalHealed = 0;
    while (player.hp < player.maxHp && player.saturation >= 1) {
      player.saturation -= 1;
      const heal = Math.min(player.maxHp - player.hp, 3);
      player.hp += heal;
      totalHealed += heal;
    }
    if (totalHealed > 0 && player.isUser) {
      this.addFloatingText(player.x, player.y - 0.8, `+${Math.round(totalHealed)} HP (Bão hòa)`, '#4ade80');
    }
  }

  public eatApple(player: Player): boolean {
    if (player.isDead || player.isPermanentlyDead || player.inventory.apples <= 0) return false;
    player.inventory.apples -= 1;
    player.saturation = Math.min(player.maxSaturation, player.saturation + 15);
    if (player.isUser) {
      sound.playMagicBallsGain();
      this.addFloatingText(player.x, player.y, '🍎 +15 Độ bão hòa', '#fb7185');
    }
    // 10% chance to obtain Beeswax (Sáp ong) when eating a regular apple
    if (Math.random() < 0.10) {
      player.inventory.beeswax += 1;
      if (player.isUser) {
        this.addFloatingText(player.x, player.y - 1.1, '🍯 +1 Sáp ong!', '#fbbf24');
        this.addEventLog('🍯 May mắn! Bạn nhận được 1 Sáp ong khi ăn Táo.', 'system');
      }
    }
    this.applySaturationHealing(player);
    return true;
  }

  public eatGoldenApple(player: Player): boolean {
    if (player.isDead || player.isPermanentlyDead || player.inventory.goldenApples <= 0) return false;
    player.inventory.goldenApples -= 1;
    player.saturation = Math.min(player.maxSaturation, player.saturation + 30);
    if (player.isUser) {
      sound.playSoulHeal();
      this.addFloatingText(player.x, player.y, '🍏✨ +30 Độ bão hòa', '#fbbf24');
    }
    this.applySaturationHealing(player);
    return true;
  }

  // Crafting Machine recipes:
  // 1) apple + gold_ingot -> golden_apple
  // 2) leather + leather -> armor:leather
  // 3) chainmail + chainmail -> armor:iron
  public static getCraftResultPreview(
    slot1: string | null,
    slot2: string | null
  ): { key: string; label: string; icon: string } | null {
    if (!slot1 || !slot2) return null;
    const pair = [slot1, slot2].sort().join('+');
    if (pair === 'apple+gold_ingot') {
      return { key: 'golden_apple', label: 'Táo Vàng (+30 Bão hòa / Thuần hóa Ngựa)', icon: '🍏' };
    }
    if (pair === 'leather+leather') {
      return { key: 'armor_leather', label: 'Giáp Da (-1.25x ST, 50 Độ bền)', icon: '🧥' };
    }
    if (pair === 'armor_chainmail+armor_chainmail') {
      return { key: 'armor_iron', label: 'Giáp Sắt (-2x ST, 250 Độ bền)', icon: '🛡️' };
    }
    return null;
  }

  public craftInMachine(player: Player, slot1: string, slot2: string): { success: boolean; message: string } {
    if (player.isDead || player.isPermanentlyDead) {
      return { success: false, message: 'Không thể chế tạo khi đã chết!' };
    }
    const dist = Math.hypot(player.x - this.craftingMachine.x, player.y - this.craftingMachine.y);
    if (dist > 7.5) {
      return { success: false, message: 'Bạn cần lại gần Máy Chế Tạo để chế tạo!' };
    }

    const preview = GameEngine.getCraftResultPreview(slot1, slot2);
    if (!preview) {
      return { success: false, message: 'Công thức không hợp lệ!' };
    }

    // Verify player owns both inputs
    const needed: Record<string, number> = {};
    needed[slot1] = (needed[slot1] || 0) + 1;
    needed[slot2] = (needed[slot2] || 0) + 1;

    if ((needed.apple || 0) > player.inventory.apples) return { success: false, message: 'Không đủ Táo!' };
    if ((needed.gold_ingot || 0) > player.inventory.goldIngots) return { success: false, message: 'Không đủ Thỏi Vàng!' };
    if ((needed.leather || 0) > player.inventory.leather) return { success: false, message: 'Không đủ Da Thuộc!' };

    const chainmailIds: string[] = [];
    if ((needed.armor_chainmail || 0) > 0) {
      if (player.equippedArmor?.type === 'chainmail') {
        chainmailIds.push('__equipped__');
      }
      for (const a of player.inventory.armors) {
        if (a.type === 'chainmail' && chainmailIds.length < needed.armor_chainmail) {
          chainmailIds.push(a.id);
        }
      }
      if (chainmailIds.length < needed.armor_chainmail) {
        return { success: false, message: 'Không đủ 2 Giáp Xích!' };
      }
    }

    // Deduct inputs
    if (needed.apple) player.inventory.apples -= needed.apple;
    if (needed.gold_ingot) player.inventory.goldIngots -= needed.gold_ingot;
    if (needed.leather) player.inventory.leather -= needed.leather;
    if (chainmailIds.length > 0) {
      for (const cid of chainmailIds) {
        if (cid === '__equipped__') {
          player.equippedArmor = null;
        } else {
          const i = player.inventory.armors.findIndex(a => a.id === cid);
          if (i !== -1) player.inventory.armors.splice(i, 1);
        }
      }
    }

    // Grant result
    if (preview.key === 'golden_apple') {
      player.inventory.goldenApples += 1;
      if (player.isUser) {
        sound.playCraftLever();
        this.addFloatingText(player.x, player.y, '🍏 Chế tạo Táo Vàng!', '#fbbf24');
        this.addEventLog('Bạn đã chế tạo thành công 1 Táo Vàng tại Máy Chế Tạo!', 'system');
      }
    } else if (preview.key === 'armor_leather') {
      const armor = createArmor('leather');
      this.giveArmorToPlayer(player, armor);
      if (player.isUser) {
        sound.playCraftLever();
        this.addFloatingText(player.x, player.y, '🧥 Chế tạo Giáp Da!', '#b45309');
        this.addEventLog('Bạn đã chế tạo thành công Giáp Da tại Máy Chế Tạo!', 'system');
      }
    } else if (preview.key === 'armor_iron') {
      const armor = createArmor('iron');
      this.giveArmorToPlayer(player, armor);
      if (player.isUser) {
        sound.playCraftLever();
        this.addFloatingText(player.x, player.y, '🛡️ Chế tạo Giáp Sắt!', '#cbd5e1');
        this.addEventLog('Bạn đã hợp nhất 2 Giáp Xích thành Giáp Sắt!', 'system');
      }
    }

    return { success: true, message: `Chế tạo thành công: ${preview.label}` };
  }

  // --- HORSES ---

  public getMountedHorse(player: Player): Horse | undefined {
    if (!player.mountedHorseId) return undefined;
    return this.horses.find(h => h.id === player.mountedHorseId && !h.isDead);
  }

  public getNearestHorse(x: number, y: number, maxDist: number = 5.0): Horse | null {
    let best: Horse | null = null;
    let bestDist = maxDist;
    for (const h of this.horses) {
      if (h.isDead) continue;
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = h;
      }
    }
    return best;
  }

  public feedHorseGoldenApple(player: Player, targetHorse?: Horse): boolean {
    if (player.isDead || player.isPermanentlyDead) return false;
    if (player.inventory.goldenApples <= 0) {
      if (player.isUser) this.addFloatingText(player.x, player.y, 'Cần Táo Vàng để thuần hóa Ngựa!', '#ef4444');
      return false;
    }

    const horse = targetHorse || this.getNearestHorse(player.x, player.y, 5.5);
    if (!horse || horse.isDead) {
      if (player.isUser) this.addFloatingText(player.x, player.y, 'Không có Ngựa nào ở gần!', '#94a3b8');
      return false;
    }
    if (horse.riderId && horse.riderId !== player.id) {
      if (player.isUser) this.addFloatingText(player.x, player.y, 'Ngựa này đã có người cưỡi!', '#f59e0b');
      return false;
    }
    if (horse.riderId === player.id) {
      if (player.isUser) this.addFloatingText(player.x, player.y, 'Bạn đang cưỡi con ngựa này rồi!', '#38bdf8');
      return false;
    }

    // Dismount previous horse if any
    this.dismountHorse(player);

    player.inventory.goldenApples -= 1;
    horse.riderId = player.id;
    player.mountedHorseId = horse.id;
    horse.x = player.x;
    horse.y = player.y;

    if (player.isUser) {
      sound.playSoulHeal();
      this.addFloatingText(player.x, player.y, '🐎 ĐÃ THUẦN HÓA & CƯỠI NGỰA!', '#fbbf24');
      this.addEventLog('Bạn đã cho Ngựa ăn Táo Vàng! Ngựa sẽ chở bạn chạy siêu nhanh và chịu đòn thay cho bạn.', 'system');
    }
    return true;
  }

  public feedHorseApple(player: Player, targetHorse?: Horse): boolean {
    if (player.isDead || player.isPermanentlyDead) return false;
    if (player.inventory.apples <= 0) {
      if (player.isUser) this.addFloatingText(player.x, player.y, 'Không có Táo thường để cho Ngựa ăn!', '#ef4444');
      return false;
    }

    const horse = targetHorse || this.getMountedHorse(player) || this.getNearestHorse(player.x, player.y, 5.5);
    if (!horse || horse.isDead) {
      if (player.isUser) this.addFloatingText(player.x, player.y, 'Không có Ngựa nào ở gần!', '#94a3b8');
      return false;
    }
    if (horse.hp >= horse.maxHp) {
      if (player.isUser) this.addFloatingText(horse.x, horse.y, 'Ngựa đã đầy máu (150/150)!', '#22c55e');
      return false;
    }

    player.inventory.apples -= 1;
    horse.hp = Math.min(horse.maxHp, horse.hp + 20);

    if (player.isUser) {
      sound.playMagicBallsGain();
      this.addFloatingText(horse.x, horse.y, '🐎🍎 +20 HP cho Ngựa!', '#4ade80');
    }
    return true;
  }

  public dismountHorse(player: Player) {
    if (!player.mountedHorseId) return;
    const h = this.horses.find(horse => horse.id === player.mountedHorseId);
    if (h) {
      h.riderId = undefined;
    }
    player.mountedHorseId = undefined;
  }

  public damageHorse(horse: Horse, amount: number, attacker?: Player | Monster) {
    if (horse.isDead) return;
    horse.hp -= amount;
    this.addBloodParticles(horse.x, horse.y, '#a16207', 5);
    this.addFloatingText(horse.x, horse.y, `🐎 -${Math.round(amount)}`, '#f97316');

    if (horse.hp <= 0) {
      this.killHorse(horse, attacker);
    }
  }

  public killHorse(horse: Horse, killer?: Player | Monster) {
    if (horse.isDead) return;
    horse.isDead = true;
    horse.hp = 0;

    if (horse.riderId) {
      const rider = this.players.find(p => p.id === horse.riderId);
      if (rider) {
        rider.mountedHorseId = undefined;
        if (rider.isUser) {
          this.addFloatingText(rider.x, rider.y, '🐎 NGỰA CỦA BẠN ĐÃ HY SINH!', '#ef4444');
          this.addEventLog('🐎 Ngựa chiến của bạn đã gục ngã sau khi đỡ đòn thay cho bạn!', 'system');
        }
      }
      horse.riderId = undefined;
    }

    this.addBloodParticles(horse.x, horse.y, '#92400e', 16);

    // Drops: 10% leather, 5% leather armor
    if (Math.random() < 0.10) {
      this.groundItems.push({
        id: `drop_leather_${Date.now()}_${Math.random()}`,
        x: horse.x + (Math.random() - 0.5) * 1.2,
        y: horse.y + (Math.random() - 0.5) * 1.2,
        type: 'leather',
      });
      if (killer && 'isUser' in killer && killer.isUser) {
        this.addFloatingText(horse.x, horse.y - 0.8, '🧶 Rơi Da Thuộc!', '#d97706');
      }
    }
    if (Math.random() < 0.05) {
      const armor = createArmor('leather');
      this.groundItems.push({
        id: `drop_armor_${Date.now()}_${Math.random()}`,
        x: horse.x + (Math.random() - 0.5) * 1.2,
        y: horse.y + (Math.random() - 0.5) * 1.2,
        type: 'armor',
        armor,
      });
      if (killer && 'isUser' in killer && killer.isUser) {
        this.addFloatingText(horse.x, horse.y - 1.2, '🧥 Rơi Giáp Da!', '#fbbf24');
      }
    }

    this.horses = this.horses.filter(h => h.id !== horse.id);
  }

  // --- ACTIONS & SKILLS ---

  // 1. Right Click or Press F on Lever (User)
  public interactWithLeverAt(targetX?: number, targetY?: number): { success: boolean; message: string } {
    const user = this.getUserPlayer();
    if (user.isDead || user.isPermanentlyDead) return { success: false, message: 'Bạn không thể tương tác!' };

    // Search around player first (within 5.5 PGrid units)
    const candidateLevers = this.leverGrid.queryRadius(user.x, user.y, 5.5).filter(l => !l.isDisposed);

    if (targetX !== undefined && targetY !== undefined) {
      const targetLevers = this.leverGrid.queryRadius(targetX, targetY, 4.0).filter(l => !l.isDisposed);
      for (const tl of targetLevers) {
        if (!candidateLevers.some(c => c.id === tl.id)) {
          if (Math.hypot(tl.x - user.x, tl.y - user.y) <= 6.0) {
            candidateLevers.push(tl);
          }
        }
      }
    }

    if (candidateLevers.length === 0) {
      return { success: false, message: 'Không có cần gạt nào ở gần bạn! Hãy lại gần hơn.' };
    }

    candidateLevers.sort((a, b) => {
      const aReady = a.cooldownRemaining <= 0 ? 0 : 1;
      const bReady = b.cooldownRemaining <= 0 ? 0 : 1;
      if (aReady !== bReady) return aReady - bReady;
      const distA = Math.hypot(a.x - user.x, a.y - user.y);
      const distB = Math.hypot(b.x - user.x, b.y - user.y);
      return distA - distB;
    });

    const closestLever = candidateLevers[0];
    return this.pullOrCleanLever(user, closestLever);
  }

  public cleanCopperLever(player: Player, lever: Lever): { success: boolean; message: string } {
    if (lever.isDisposed || lever.type !== 'copper') {
      return { success: false, message: 'Đây không phải cần gạt đồng!' };
    }
    const currentOx = lever.oxidationPercent || 0;
    if (currentOx <= 0) {
      return { success: false, message: 'Cần gạt đồng này đã sạch hoàn toàn!' };
    }
    if (player.inventory.beeswax < 1) {
      return { success: false, message: 'Bạn cần 1 Sáp ong để làm sạch (-25% oxy hóa)!' };
    }

    player.inventory.beeswax -= 1;
    lever.oxidationPercent = Math.max(0, currentOx - 25);
    if (player.isUser) {
      sound.playCleanCopper();
    }
    this.addFloatingText(lever.x, lever.y, '🍯 Làm sạch -25% Oxy hóa (-1 Sáp ong)', '#38bdf8');
    this.addEventLog(
      `${player.name} đã dùng 1 Sáp ong làm sạch Cần đồng (-25% oxy hóa, còn ${Math.round(lever.oxidationPercent)}%).`,
      'lever'
    );
    return {
      success: true,
      message: `Đã làm sạch -25% oxy hóa (còn ${Math.round(lever.oxidationPercent)}%)!`,
    };
  }

  public cleanNearbyCopperLever(): { success: boolean; message: string } {
    const user = this.getUserPlayer();
    if (user.isDead || user.isPermanentlyDead) {
      return { success: false, message: 'Bạn không thể tương tác!' };
    }
    const candidateLevers = this.leverGrid
      .queryRadius(user.x, user.y, 5.5)
      .filter(l => !l.isDisposed && l.type === 'copper' && (l.oxidationPercent || 0) > 0);
    if (candidateLevers.length === 0) {
      return { success: false, message: 'Không có cần gạt đồng bị oxy hóa ở gần bạn!' };
    }
    candidateLevers.sort(
      (a, b) => Math.hypot(a.x - user.x, a.y - user.y) - Math.hypot(b.x - user.x, b.y - user.y)
    );
    return this.cleanCopperLever(user, candidateLevers[0]);
  }

  public pullOrCleanLever(player: Player, lever: Lever): { success: boolean; message: string } {
    if (lever.isDisposed) {
      return { success: false, message: 'Cần gạt này không còn tồn tại!' };
    }

    if (lever.cooldownRemaining > 0) {
      if (lever.type === 'copper' && (lever.oxidationPercent || 0) > 0) {
        if (player.inventory.beeswax >= 1) {
          return this.cleanCopperLever(player, lever);
        }
        return {
          success: false,
          message: `Cần đồng đang hồi (${Math.ceil(lever.cooldownRemaining)}s) & bị oxy hóa ${Math.round(lever.oxidationPercent || 0)}%. Cần 1 Sáp ong để làm sạch!`,
        };
      }

      const waitSec = Math.ceil(lever.cooldownRemaining);
      return {
        success: false,
        message: `Cần gạt đang trong thời gian hồi! Cần chờ thêm ${waitSec}s.`,
      };
    }

    // PULL SUCCESSFUL!
    const ballsGained = lever.ballsReward;
    player.magicBalls += ballsGained;
    lever.cooldownRemaining = lever.cooldownDuration;

    if (player.isUser) {
      sound.playLeverPull();
      sound.playMagicBallsGain();
    }

    this.addFloatingText(lever.x, lever.y, `+${ballsGained} Magic Balls!`, '#fbbf24');

    // Special Drops on Lever Pull (for BOTH user and bots):
    // 5% Golden Apple, 10% Gold Ingot
    if (Math.random() < 0.05) {
      player.inventory.goldenApples += 1;
      if (player.isUser) {
        this.addFloatingText(player.x, player.y - 1.0, '🍏 Rơi Táo Vàng!', '#fbbf24');
        this.addEventLog('🍏 May mắn! Bạn nhận được 1 Táo Vàng khi gạt cần!', 'lever');
      }
    }
    if (Math.random() < 0.10) {
      player.inventory.goldIngots += 1;
      if (player.isUser) {
        this.addFloatingText(player.x, player.y - 1.4, '🥇 Rơi Thỏi Vàng!', '#f59e0b');
        this.addEventLog('🥇 Bạn nhận được 1 Thỏi Vàng khi gạt cần!', 'lever');
      }
    }

    // Armor Drops from Levers:
    // Iron lever: 4% Chainmail, 2% Iron
    // Diamond lever: 3% Diamond
    // Gold lever: 2% Gold
    // Ultimate lever: 1.5% Ancient
    if (lever.type === 'iron') {
      if (Math.random() < 0.04) {
        const armor = createArmor('chainmail');
        this.giveArmorToPlayer(player, armor);
        if (player.isUser) {
          this.addFloatingText(player.x, player.y - 1.8, '⛓️ Nhặt Giáp Xích!', '#94a3b8');
          this.addEventLog('⛓️ Tuyệt vời! Cần gạt sắt rơi ra Giáp Xích (-1.5x ST, 100 bền)!', 'lever');
        }
      }
      if (Math.random() < 0.02) {
        const armor = createArmor('iron');
        this.giveArmorToPlayer(player, armor);
        if (player.isUser) {
          this.addFloatingText(player.x, player.y - 2.1, '🛡️ Nhặt Giáp Sắt!', '#e2e8f0');
          this.addEventLog('🛡️ Cực hiếm! Cần gạt sắt rơi ra Giáp Sắt (-2x ST, 250 bền)!', 'lever');
        }
      }
    } else if (lever.type === 'diamond') {
      if (Math.random() < 0.03) {
        const armor = createArmor('diamond');
        this.giveArmorToPlayer(player, armor);
        if (player.isUser) {
          this.addFloatingText(player.x, player.y - 1.8, '💎 Nhặt Giáp Kim Cương!', '#38bdf8');
          this.addEventLog('💎 HUYỀN THOẠI! Cần gạt kim cương rơi Giáp Kim Cương (-3x ST, 1000 bền)!', 'lever');
        }
      }
    } else if (lever.type === 'gold') {
      if (Math.random() < 0.02) {
        const armor = createArmor('gold');
        this.giveArmorToPlayer(player, armor);
        if (player.isUser) {
          this.addFloatingText(player.x, player.y - 1.8, '👑 Nhặt Giáp Vàng!', '#fbbf24');
          this.addEventLog('👑 Cần gạt vàng rơi ra Giáp Vàng (-4x ST, 50 bền)!', 'lever');
        }
      }
    } else if (lever.type === 'ultimate') {
      if (Math.random() < 0.015) {
        const armor = createArmor('ancient');
        this.giveArmorToPlayer(player, armor);
        if (player.isUser) {
          this.addFloatingText(player.x, player.y - 1.8, '🔱 GIÁP CỔ ĐẠI!', '#e879f9');
          this.addEventLog('🔱 THẦN THOẠI! Cần gạt tối thượng rơi ra GIÁP CỔ ĐẠI (-5x ST, 2000 bền, Gai)!', 'lever');
        }
      }
    }

    if (lever.type === 'gold') {
      lever.isDisposed = true;
      this.addEventLog(`${player.name} đã gạt Cần Vàng (+200 MB)! Cần vàng đã biến mất!`, 'lever');
      this.rebuildLeverGrid();
    } else {
      this.addEventLog(`${player.name} gạt ${this.getLeverTypeName(lever.type)} (+${ballsGained} MB)`, 'lever');
    }

    return { success: true, message: `Gạt thành công! Nhận được +${ballsGained} Magic Balls.` };
  }

  public getLeverTypeName(type: LeverType): string {
    switch (type) {
      case 'wood': return 'Cần Gỗ';
      case 'stone': return 'Cần Đá';
      case 'copper': return 'Cần Đồng';
      case 'iron': return 'Cần Sắt';
      case 'gold': return 'Cần Vàng';
      case 'diamond': return 'Cần Kim Cương';
      case 'ultimate': return 'Cần Tối Thượng';
      case 'crafted': return 'Cần Tự Tạo';
    }
  }

  // 2. Cast "Hồn Trảm" (Soul Slash) - Costs 500 Magic Balls
  public castSoulSlash(source: Player, targetAngle?: number): boolean {
    if (source.isDead || source.isPermanentlyDead) return false;
    if (source.magicBalls < 500) {
      if (source.isUser) this.addFloatingText(source.x, source.y, 'Cần 500 Magic Balls!', '#ef4444');
      return false;
    }

    let resolvedAngle = targetAngle;
    if (resolvedAngle === undefined) {
      let minDist = 20;
      let targetX: number | null = null;
      let targetY: number | null = null;

      for (const l of this.leverGrid.queryRadius(source.x, source.y, 18)) {
        if (!l.isCrafted || l.isDisposed) continue;
        const d = Math.hypot(l.x - source.x, l.y - source.y);
        if (d < minDist) {
          minDist = d;
          targetX = l.x;
          targetY = l.y;
        }
      }
      for (const m of this.monsters) {
        if (m.isDead) continue;
        const d = Math.hypot(m.x - source.x, m.y - source.y);
        if (d < minDist) {
          minDist = d;
          targetX = m.x;
          targetY = m.y;
        }
      }
      for (const p of this.players) {
        if (p.isDead || p.isPermanentlyDead || p.id === source.id || p.shieldTimeRemaining > 0) continue;
        const d = Math.hypot(p.x - source.x, p.y - source.y);
        if (d < minDist) {
          minDist = d;
          targetX = p.x;
          targetY = p.y;
        }
      }

      resolvedAngle =
        targetX !== null && targetY !== null
          ? Math.atan2(targetY - source.y, targetX - source.x)
          : this.lastUserAimAngle;
    }

    source.magicBalls -= 500;
    source.soulSlashCooldown = 0.5;

    const speed = 18;
    this.projectiles.push({
      id: Math.random().toString(),
      x: source.x,
      y: source.y,
      vx: Math.cos(resolvedAngle) * speed,
      vy: Math.sin(resolvedAngle) * speed,
      damage: 120,
      rangeRemaining: 15,
      sourceId: source.id,
      isUser: source.isUser,
      isSoulSlash: true,
      color: '#06b6d4',
      radius: 1.8,
    });

    if (source.isUser) {
      sound.playSoulSlash();
    }

    this.addFloatingText(source.x, source.y, 'HỒN TRẢM! (-500 MB)', '#06b6d4');
    return true;
  }

  // 3. Equip / Cleanse with "Hồn Hồi" - Costs 650 Magic Balls
  // Rule: If afflicted with Hồn Trảm's anti-regen debuff, using Hồn Hồi cleanses the debuff WITHOUT losing Hồn Hồi!
  public castSoulHeal(source: Player): boolean {
    if (source.isDead || source.isPermanentlyDead) return false;

    // Cleanse anti-regen debuff if active
    if (source.antiRegenDebuff) {
      if (source.hasSoulHeal) {
        // Already owns Hồn Hồi: cleanse debuff for free without consuming Hồn Hồi!
        source.antiRegenDebuff = false;
        source.soulHealCooldown = 0.5;
        if (source.isUser) {
          sound.playSoulHeal();
          this.addFloatingText(source.x, source.y, '✨ HÓA GIẢI CẤM HỒI PHỤC (Giữ nguyên Hồn Hồi)!', '#22c55e');
          this.addEventLog('✨ Bạn đã dùng Hồn Hồi để hóa giải hiệu ứng cấm hồi phục mà không bị mất Hồn Hồi!', 'system');
        }
        this.addBloodParticles(source.x, source.y, '#22c55e', 10);
        return true;
      }

      if (source.magicBalls < 650) {
        if (source.isUser) this.addFloatingText(source.x, source.y, 'Cần 650 Magic Balls!', '#ef4444');
        return false;
      }

      source.magicBalls -= 650;
      source.antiRegenDebuff = false;
      source.hasSoulHeal = true; // Only cleansing debuff -> Hồn Hồi is NOT lost!
      source.soulHealCooldown = 0.5;
      if (source.isUser) {
        sound.playSoulHeal();
        this.addFloatingText(source.x, source.y, '✨ HÓA GIẢI & GIỮ HỒN HỒI (-650 MB)!', '#22c55e');
        this.addEventLog('✨ Đã hóa giải hiệu ứng cấm hồi phục và giữ nguyên bảo hộ Hồn Hồi (-650 MB).', 'system');
      }
      this.addBloodParticles(source.x, source.y, '#22c55e', 12);
      return true;
    }

    if (source.hasSoulHeal) {
      if (source.isUser) this.addFloatingText(source.x, source.y, 'ĐÃ CÓ HỒN HỒI BẢO HỘ!', '#22c55e');
      return false;
    }
    if (source.magicBalls < 650) {
      if (source.isUser) this.addFloatingText(source.x, source.y, 'Cần 650 Magic Balls!', '#ef4444');
      return false;
    }

    source.magicBalls -= 650;
    source.hasSoulHeal = true;
    source.soulHealCooldown = 0.5;

    if (source.isUser) {
      sound.playSoulHeal();
    }

    this.addFloatingText(source.x, source.y, 'KÍCH HOẠT HỒN HỒI (-650 MB)!', '#22c55e');
    this.addBloodParticles(source.x, source.y, '#22c55e', 12);
    this.addEventLog(`${source.name} đã trang bị Hồn Hồi (-650 MB, bảo vệ sống sót khi trúng Hồn Trảm).`, 'system');
    return true;
  }

  // 4. Craft Lever - Costs 2500 Magic Balls
  public craftLever(source: Player): boolean {
    if (source.isDead || source.isPermanentlyDead) return false;
    if (source.magicBalls < 2500) {
      if (source.isUser) this.addFloatingText(source.x, source.y, 'Cần 2500 Magic Balls!', '#ef4444');
      return false;
    }

    source.magicBalls -= 2500;

    const newLever: Lever = {
      id: `crafted_${Date.now()}_${Math.random()}`,
      x: source.x,
      y: source.y,
      type: 'crafted',
      ballsReward: 25,
      cooldownRemaining: 0,
      cooldownDuration: 120,
      isCrafted: true,
      craftedHitsRemaining: 2,
    };

    this.levers.push(newLever);
    this.leverGrid.insert(newLever);

    if (source.isUser) {
      sound.playCraftLever();
    }

    this.addFloatingText(source.x, source.y, 'TẠO CẦN GẠT THÀNH CÔNG! (-2500 MB)', '#a855f7');
    this.addEventLog(`${source.name} đã tạo một Cần gạt tự tạo (+25 MB/lần gạt).`, 'lever');
    return true;
  }

  // 5. Cast Shield Skill - Costs 650 Magic Balls (5 seconds invulnerability)
  public castShield(source: Player): boolean {
    if (source.isDead || source.isPermanentlyDead) return false;
    if (source.magicBalls < 650) {
      if (source.isUser) this.addFloatingText(source.x, source.y, 'Cần 650 Magic Balls!', '#ef4444');
      return false;
    }

    source.magicBalls -= 650;
    source.shieldTimeRemaining = 5.0;
    source.shieldSkillCooldown = 0.5;

    if (source.isUser) {
      sound.playShield();
    }

    this.addFloatingText(source.x, source.y, 'KHIÊN THẦN 5S! (-650 MB)', '#06b6d4');
    this.addBloodParticles(source.x, source.y, '#38bdf8', 12);
    this.addEventLog(`${source.name} kích hoạt Khiên Thần 5 giây (-650 MB).`, 'system');
    return true;
  }

  // Helper: Check if line of sight is blocked by a defensive wall
  public isLineBlockedByWall(x1: number, y1: number, x2: number, y2: number): boolean {
    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2;
    const radius = Math.hypot(x2 - x1, y2 - y1) / 2 + 3;
    const nearbyWalls = this.wallGrid.queryRadius(midX, midY, radius);

    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(3, Math.ceil(dist / 1.5));
    for (let s = 1; s < steps; s++) {
      const sx = x1 + ((x2 - x1) * s) / steps;
      const sy = y1 + ((y2 - y1) * s) / steps;
      for (const wall of nearbyWalls) {
        if (
          sx >= wall.x &&
          sx <= wall.x + wall.width &&
          sy >= wall.y &&
          sy <= wall.y + wall.height
        ) {
          return true;
        }
      }
    }
    return false;
  }

  // 6. Unified Weapon Attack (All weapons can hit at range; closer = stronger damage, like fists)
  public attackWithEquippedWeapon(
    source: Player,
    targetAngle: number,
    targetWorldX?: number,
    targetWorldY?: number
  ): boolean {
    if (source.isDead || source.isPermanentlyDead || source.attackCooldown > 0) return false;
    const weapon = source.equippedWeapon;
    source.attackCooldown = weapon.cooldown;

    if (source.isUser) {
      sound.playHit();
    }

    let target: Player | Monster | Horse | null = null;
    let minClickDist = Infinity;

    // 1. Direct cursor click target search (within 3.5 PGrid of click point)
    if (source.isUser && targetWorldX !== undefined && targetWorldY !== undefined) {
      for (const m of this.monsters) {
        if (m.isDead) continue;
        const d = Math.hypot(m.x - targetWorldX, m.y - targetWorldY);
        if (d <= 3.5 + m.size / 2 && d < minClickDist) {
          if (!this.isLineBlockedByWall(source.x, source.y, m.x, m.y)) {
            minClickDist = d;
            target = m;
          }
        }
      }

      for (const p of this.players) {
        if (p.isDead || p.id === source.id || p.shieldTimeRemaining > 0) continue;
        const d = Math.hypot(p.x - targetWorldX, p.y - targetWorldY);
        if (d <= 3.0 + p.size / 2 && d < minClickDist) {
          if (!this.isLineBlockedByWall(source.x, source.y, p.x, p.y)) {
            minClickDist = d;
            target = p;
          }
        }
      }

      for (const h of this.horses) {
        if (h.isDead || h.id === source.mountedHorseId) continue;
        const d = Math.hypot(h.x - targetWorldX, h.y - targetWorldY);
        if (d <= 3.0 + h.size / 2 && d < minClickDist) {
          if (!this.isLineBlockedByWall(source.x, source.y, h.x, h.y)) {
            minClickDist = d;
            target = h;
          }
        }
      }
    }

    // 2. Cone target search in direction of aim (same range for both user and bots)
    if (!target) {
      let closestDist = Infinity;
      const maxSearchRange = Math.max(25, weapon.range || 25);

      for (const m of this.monsters) {
        if (m.isDead) continue;
        const dx = m.x - source.x;
        const dy = m.y - source.y;
        const dist = Math.hypot(dx, dy);
        if (dist > maxSearchRange) continue;
        const angle = Math.atan2(dy, dx);
        let diff = Math.abs(angle - targetAngle);
        while (diff > Math.PI) diff -= Math.PI * 2;
        if (Math.abs(diff) < Math.PI / 4 && dist < closestDist) {
          if (!this.isLineBlockedByWall(source.x, source.y, m.x, m.y)) {
            closestDist = dist;
            target = m;
          }
        }
      }

      for (const p of this.players) {
        if (p.isDead || p.id === source.id || p.shieldTimeRemaining > 0) continue;
        const dx = p.x - source.x;
        const dy = p.y - source.y;
        const dist = Math.hypot(dx, dy);
        if (dist > maxSearchRange) continue;
        const angle = Math.atan2(dy, dx);
        let diff = Math.abs(angle - targetAngle);
        while (diff > Math.PI) diff -= Math.PI * 2;
        if (Math.abs(diff) < Math.PI / 4 && dist < closestDist) {
          if (!this.isLineBlockedByWall(source.x, source.y, p.x, p.y)) {
            closestDist = dist;
            target = p;
          }
        }
      }
    }

    // 3. Proximity-scaled damage calculation
    if (target) {
      const dist = Math.hypot(target.x - source.x, target.y - source.y);
      const minDamage = Math.max(3, Math.round(weapon.damage * 0.28));
      const maxDist = Math.max(25, weapon.range || 25);
      const falloff = Math.min(1.0, Math.max(0, (dist - 2.2) / (maxDist - 2.2)));
      const damage = Math.max(minDamage, Math.round(weapon.damage - (weapon.damage - minDamage) * falloff));

      const steps = Math.min(8, Math.max(2, Math.floor(dist)));
      for (let s = 1; s <= steps; s++) {
        const px = source.x + ((target.x - source.x) * s) / steps;
        const py = source.y + ((target.y - source.y) * s) / steps;
        this.particles.push({
          x: px,
          y: py,
          vx: (Math.random() - 0.5) * 1.5,
          vy: (Math.random() - 0.5) * 1.5,
          life: 0,
          maxLife: 0.18,
          color: weapon.color,
          size: weapon.isRanged ? 2.5 : 3.5,
        });
      }

      if ('isBoss' in target) {
        this.damageMonster(target as Monster, damage, source);
      } else if ('isUser' in target) {
        this.damagePlayer(target as Player, damage, source);
      } else {
        this.damageHorse(target as Horse, damage, source);
      }

      this.addBloodParticles(target.x, target.y, weapon.color, 5);
      if (!('isUser' in target && (target as Player).mountedHorseId)) {
        this.addFloatingText(target.x, target.y, `${weapon.icon} -${damage}`, '#fbbf24');
      }
      return true;
    }

    return false;
  }

  // 7. Special Weapon Skill [X] (for Ranged Weapons)
  public castWeaponSpecialSkill(
    source: Player,
    aimAngle: number,
    _targetWorldX?: number,
    _targetWorldY?: number
  ): boolean {
    if (source.isDead || source.isPermanentlyDead) return false;
    const weapon = source.equippedWeapon;
    if (!weapon.isRanged || !weapon.specialSkillName) {
      if (source.isUser) {
        this.addFloatingText(source.x, source.y, 'Chỉ vũ khí tầm xa mới có chiêu đặc biệt!', '#94a3b8');
      }
      return false;
    }

    if (source.weaponSkillCooldown && source.weaponSkillCooldown > 0) {
      if (source.isUser) {
        this.addFloatingText(source.x, source.y, `Đang hồi chiêu (${source.weaponSkillCooldown.toFixed(1)}s)!`, '#f59e0b');
      }
      return false;
    }

    source.weaponSkillCooldown = weapon.specialCooldown || 5.0;

    if (source.isUser) {
      sound.playSoulSlash();
    }

    if (weapon.id === 'pistol') {
      this.addFloatingText(source.x, source.y, '🔫 BÃO ĐẠN XUNG KÍCH!', '#f59e0b');
      this.addEventLog(`${source.name} thi triển [Bão Đạn Xung Kích]!`, 'system');
      const count = 7;
      const spread = 0.55;
      for (let i = 0; i < count; i++) {
        const offset = -spread / 2 + (spread * i) / (count - 1);
        const bulletAngle = aimAngle + offset;
        const speed = (weapon.projectileSpeed || 24) * (0.9 + Math.random() * 0.2);
        this.projectiles.push({
          id: Math.random().toString(),
          x: source.x,
          y: source.y,
          vx: Math.cos(bulletAngle) * speed,
          vy: Math.sin(bulletAngle) * speed,
          damage: weapon.damage,
          rangeRemaining: 28,
          sourceId: source.id,
          isUser: source.isUser,
          isSoulSlash: false,
          color: '#fbbf24',
          radius: 0.7,
          isSpecialSkill: true,
        });
      }
    } else if (weapon.id === 'divine_bow') {
      this.addFloatingText(source.x, source.y, '🏹 MŨI TÊN SAO BĂNG!', '#10b981');
      this.addEventLog(`${source.name} bắn [Mũi Tên Sao Băng] xuyên phá mọi tường thành!`, 'system');
      const speed = 32;
      this.projectiles.push({
        id: Math.random().toString(),
        x: source.x,
        y: source.y,
        vx: Math.cos(aimAngle) * speed,
        vy: Math.sin(aimAngle) * speed,
        damage: Math.round(weapon.damage * 1.5),
        rangeRemaining: 40,
        sourceId: source.id,
        isUser: source.isUser,
        isSoulSlash: false,
        color: '#34d399',
        radius: 1.4,
        isSpecialSkill: true,
        piercesWalls: true,
      });
    } else if (weapon.id === 'thunder_staff') {
      this.addFloatingText(source.x, source.y, '⚡ THIÊN LÔI CHUỖI GIẬT!', '#a855f7');
      this.addEventLog(`${source.name} triệu hồi [Thiên Lôi Chuỗi Giật]!`, 'system');

      let firstTarget: Player | Monster | null = null;
      let minTargetDist = 25;
      for (const m of this.monsters) {
        if (m.isDead) continue;
        const d = Math.hypot(m.x - source.x, m.y - source.y);
        if (d < minTargetDist) {
          minTargetDist = d;
          firstTarget = m;
        }
      }
      for (const p of this.players) {
        if (p.isDead || p.id === source.id || p.shieldTimeRemaining > 0) continue;
        const d = Math.hypot(p.x - source.x, p.y - source.y);
        if (d < minTargetDist) {
          minTargetDist = d;
          firstTarget = p;
        }
      }

      if (firstTarget) {
        if ('isBoss' in firstTarget) this.damageMonster(firstTarget as Monster, 140, source);
        else this.damagePlayer(firstTarget as Player, 140, source);
        this.addBloodParticles(firstTarget.x, firstTarget.y, '#c084fc', 14);

        let chainedCount = 0;
        for (const p of this.players) {
          if (chainedCount >= 5) break;
          if (p.isDead || p.id === source.id || p.id === firstTarget.id || p.shieldTimeRemaining > 0) continue;
          const d = Math.hypot(p.x - firstTarget.x, p.y - firstTarget.y);
          if (d <= 15) {
            chainedCount++;
            this.damagePlayer(p, 100, source);
            this.addBloodParticles(p.x, p.y, '#c084fc', 8);
            this.addFloatingText(p.x, p.y, '⚡ -100 (Sét chuỗi)', '#c084fc');
          }
        }
        for (const m of this.monsters) {
          if (chainedCount >= 5) break;
          if (m.isDead || m.id === firstTarget.id) continue;
          const d = Math.hypot(m.x - firstTarget.x, m.y - firstTarget.y);
          if (d <= 15) {
            chainedCount++;
            this.damageMonster(m, 100, source);
            this.addBloodParticles(m.x, m.y, '#c084fc', 8);
            this.addFloatingText(m.x, m.y, '⚡ -100', '#c084fc');
          }
        }
      } else {
        const speed = 30;
        this.projectiles.push({
          id: Math.random().toString(),
          x: source.x,
          y: source.y,
          vx: Math.cos(aimAngle) * speed,
          vy: Math.sin(aimAngle) * speed,
          damage: 140,
          rangeRemaining: 26,
          sourceId: source.id,
          isUser: source.isUser,
          isSoulSlash: false,
          color: '#c084fc',
          radius: 1.0,
          isSpecialSkill: true,
        });
      }
    } else if (weapon.id === 'ice_cannon') {
      this.addFloatingText(source.x, source.y, '❄️ BÃO TUYẾT ĐÓNG BĂNG!', '#38bdf8');
      this.addEventLog(`${source.name} khai hỏa [Bão Tuyết Đóng Băng]!`, 'system');
      const count = 5;
      const spread = 0.7;
      for (let i = 0; i < count; i++) {
        const offset = -spread / 2 + (spread * i) / (count - 1);
        const shardAngle = aimAngle + offset;
        const speed = (weapon.projectileSpeed || 25) * 1.1;
        this.projectiles.push({
          id: Math.random().toString(),
          x: source.x,
          y: source.y,
          vx: Math.cos(shardAngle) * speed,
          vy: Math.sin(shardAngle) * speed,
          damage: Math.round(weapon.damage * 1.15),
          rangeRemaining: 30,
          sourceId: source.id,
          isUser: source.isUser,
          isSoulSlash: false,
          color: '#38bdf8',
          radius: 1.0,
          isSpecialSkill: true,
          piercesWalls: true,
        });
      }
      // Frost nova burst around caster
      this.addBloodParticles(source.x, source.y, '#67e8f9', 16);
      for (const p of this.players) {
        if (p.isDead || p.isPermanentlyDead || p.id === source.id || p.shieldTimeRemaining > 0) continue;
        if (Math.hypot(p.x - source.x, p.y - source.y) <= 8) {
          this.damagePlayer(p, 90, source);
          this.addFloatingText(p.x, p.y, '❄️ -90', '#67e8f9');
        }
      }
      for (const m of this.monsters) {
        if (m.isDead) continue;
        if (Math.hypot(m.x - source.x, m.y - source.y) <= 8) {
          this.damageMonster(m, 90, source);
          this.addFloatingText(m.x, m.y, '❄️ -90', '#67e8f9');
        }
      }
    } else if (weapon.id === 'void_scepter') {
      this.addFloatingText(source.x, source.y, '🔮 HỐ ĐEN HƯ VÔ!', '#ec4899');
      this.addEventLog(`${source.name} triệu hồi [Hố Đen Hư Vô] tối thượng!`, 'system');
      const speed = 14;
      this.projectiles.push({
        id: Math.random().toString(),
        x: source.x,
        y: source.y,
        vx: Math.cos(aimAngle) * speed,
        vy: Math.sin(aimAngle) * speed,
        damage: 350,
        rangeRemaining: 28,
        sourceId: source.id,
        isUser: source.isUser,
        isSoulSlash: false,
        color: '#ec4899',
        radius: 2.2,
        isSpecialSkill: true,
      });
    } else if (weapon.id === 'star_cannon') {
      this.addFloatingText(source.x, source.y, '🌟 MƯA THIÊN THẠCH!', '#facc15');
      this.addEventLog(`${source.name} giáng [Mưa Thiên Thạch] hủy diệt!`, 'system');
      const mainSpeed = 34;
      this.projectiles.push({
        id: Math.random().toString(),
        x: source.x,
        y: source.y,
        vx: Math.cos(aimAngle) * mainSpeed,
        vy: Math.sin(aimAngle) * mainSpeed,
        damage: 420,
        rangeRemaining: 42,
        sourceId: source.id,
        isUser: source.isUser,
        isSoulSlash: false,
        color: '#facc15',
        radius: 2.0,
        isSpecialSkill: true,
        piercesWalls: true,
      });
      const sideAngles = [-0.26, -0.12, 0.12, 0.26];
      for (const offset of sideAngles) {
        const a = aimAngle + offset;
        this.projectiles.push({
          id: Math.random().toString(),
          x: source.x,
          y: source.y,
          vx: Math.cos(a) * 32,
          vy: Math.sin(a) * 32,
          damage: 220,
          rangeRemaining: 36,
          sourceId: source.id,
          isUser: source.isUser,
          isSoulSlash: false,
          color: '#fde047',
          radius: 1.0,
          isSpecialSkill: true,
          piercesWalls: true,
        });
      }
    }

    return true;
  }

  // Damage Player (handles Horse bodyguard, Hồn Hồi, Hồn Trảm Anti-Regen, Armor reduction, Thorns, Durability)
  public damagePlayer(
    victim: Player,
    amount: number,
    attacker?: Player | Monster,
    isSoulSlash: boolean = false,
    isThornsReflected: boolean = false
  ) {
    if (victim.isDead || victim.isPermanentlyDead || victim.shieldTimeRemaining > 0) return;

    // 1. MOUNTED HORSE BODYGUARD: "khi bị dính sát thương, nó sẽ chịu đòn thay cho người chơi"
    const mountedHorse = this.getMountedHorse(victim);
    if (mountedHorse) {
      this.damageHorse(mountedHorse, amount, attacker);
      if (!victim.isUser && attacker && 'isUser' in attacker && attacker.id !== victim.id) {
        victim.aggroTargetId = attacker.id;
      }
      return;
    }

    // 2. HỒN TRẢM ANTI-REGEN DEBUFF & HỒN HỒI DEATH-DEFY
    if (isSoulSlash) {
      victim.antiRegenDebuff = true;
      if (victim.isUser) {
        this.addEventLog('☠️ Bạn bị trúng Hồn Trảm và dính hiệu ứng Cấm Hồi Phục Tự Nhiên! Dùng nút Hồn Hồi để hóa giải.', 'system');
      }

      if (victim.hasSoulHeal) {
        victim.hasSoulHeal = false; // Consumed to prevent death from Soul Slash!
        if (victim.hp - amount <= 0) {
          victim.hp = 50;
        } else {
          victim.hp = Math.max(25, victim.hp - amount);
        }
        this.addBloodParticles(victim.x, victim.y, '#22c55e', 14);
        this.addFloatingText(victim.x, victim.y, '✨ HỒN HỒI CỨU MẠNG!', '#22c55e');
        sound.playSoulHeal();
        this.addEventLog(`✨ Hồn Hồi đã bảo vệ ${victim.name} không chết trước đòn Hồn Trảm!`, 'system');

        if (!victim.isUser && attacker && 'isUser' in attacker && attacker.id !== victim.id) {
          victim.aggroTargetId = attacker.id;
        }
        return;
      }
    }

    // 3. ARMOR REDUCTION, ANCIENT THORNS, & DURABILITY
    let finalDamage = amount;
    if (victim.equippedArmor) {
      finalDamage = amount / victim.equippedArmor.reductionFactor;

      // Ancient Armor Thorns: reflects 10 dmg if attacker has NO armor damage reduction effect
      if (victim.equippedArmor.hasThorns && !isThornsReflected && attacker) {
        if ('isUser' in attacker) {
          if (!attacker.equippedArmor) {
            this.damagePlayer(attacker, 10, victim, false, true);
            this.addFloatingText(attacker.x, attacker.y - 0.8, '🔱 Gai Cổ Đại -10!', '#e879f9');
          }
        } else if ('isBoss' in attacker) {
          this.damageMonster(attacker, 10, victim);
          this.addFloatingText(attacker.x, attacker.y - 0.8, '🔱 Gai Cổ Đại -10!', '#e879f9');
        }
      }

      // Durability loss: Player = 1, Normal Monster = 2, Boss = 4
      let durCost = 1;
      if (attacker && 'isBoss' in attacker) {
        durCost = attacker.isBoss ? 4 : 2;
      }
      this.consumeArmorDurability(victim, durCost);
    }

    victim.hp -= finalDamage;
    this.addBloodParticles(victim.x, victim.y, victim.color, 4);
    this.addFloatingText(victim.x, victim.y, `-${Math.max(1, Math.round(finalDamage))}`, '#ef4444');

    if (!victim.isUser && attacker && 'isUser' in attacker && attacker.id !== victim.id) {
      victim.aggroTargetId = attacker.id;
    }

    if (victim.isUser) {
      sound.playHit();
    }

    if (victim.hp <= 0) {
      this.killPlayer(victim, attacker);
    }
  }

  private dropPlayerItemsOnDeath(victim: Player) {
    const scatter = () => (Math.random() - 0.5) * 2.4;
    const clampX = (x: number) => Math.max(4, Math.min(MAP_SIZE - 4, x));
    const clampY = (y: number) => Math.max(4, Math.min(MAP_SIZE - 4, y));

    if (victim.isUser) {
      this.lastUserDeathPos = { x: victim.x, y: victim.y };
    }

    // Drop equipped weapon if not fists
    if (victim.equippedWeapon && victim.equippedWeapon.id !== 'fists') {
      this.groundItems.push({
        id: `drop_wpn_${Date.now()}_${Math.random()}`,
        x: clampX(victim.x + scatter()),
        y: clampY(victim.y + scatter()),
        type: 'weapon',
        weapon: victim.equippedWeapon,
      });
      victim.equippedWeapon = WEAPONS.fists;
    }

    // Drop equipped armor with exact remaining durability preserved
    if (victim.equippedArmor) {
      this.groundItems.push({
        id: `drop_arm_${Date.now()}_${Math.random()}`,
        x: clampX(victim.x + scatter()),
        y: clampY(victim.y + scatter()),
        type: 'armor',
        armor: { ...victim.equippedArmor },
      });
      victim.equippedArmor = null;
    }

    // Drop any spare armors in inventory with exact durability preserved
    if (victim.inventory.armors.length > 0) {
      for (const armor of victim.inventory.armors) {
        this.groundItems.push({
          id: `drop_inv_arm_${Date.now()}_${Math.random()}`,
          x: clampX(victim.x + scatter()),
          y: clampY(victim.y + scatter()),
          type: 'armor',
          armor: { ...armor },
        });
      }
      victim.inventory.armors = [];
    }

    // Drop stackable inventory items
    const stackDrops: { key: 'apples' | 'goldenApples' | 'goldIngots' | 'leather' | 'beeswax'; type: 'apple' | 'golden_apple' | 'gold_ingot' | 'leather' | 'beeswax' }[] = [
      { key: 'apples', type: 'apple' },
      { key: 'goldenApples', type: 'golden_apple' },
      { key: 'goldIngots', type: 'gold_ingot' },
      { key: 'leather', type: 'leather' },
      { key: 'beeswax', type: 'beeswax' },
    ];

    for (const entry of stackDrops) {
      const qty = victim.inventory[entry.key];
      if (qty > 0) {
        this.groundItems.push({
          id: `drop_${entry.type}_${Date.now()}_${Math.random()}`,
          x: clampX(victim.x + scatter()),
          y: clampY(victim.y + scatter()),
          type: entry.type,
          count: qty,
        });
        victim.inventory[entry.key] = 0;
      }
    }
  }

  // Kill Player
  public killPlayer(victim: Player, killer?: Player | Monster) {
    if (victim.isDead || victim.isPermanentlyDead) return;
    victim.isDead = true;
    victim.hp = 0;
    victim.aggroTargetId = undefined;
    victim.antiRegenDebuff = false;
    this.dismountHorse(victim);

    let lostBalls = 0;
    if (victim.magicBalls >= 750) {
      victim.magicBalls -= 750;
      lostBalls = 750;
    }

    this.dropPlayerItemsOnDeath(victim);

    this.totalPlayersKilled++;

    if (victim.isUser) {
      sound.playDeath();
      if (this.isHardcoreMode) {
        victim.isPermanentlyDead = true;
        this.addFloatingText(victim.x, victim.y, '☠️ SIÊU KHÓ: CHẾT 1 PHÁT VÀO SHADOWING!', '#ef4444');
        this.addEventLog('☠️ CHẾ ĐỘ SIÊU KHÓ: Bạn đã hy sinh và chuyển sang Shadowing Mode vĩnh viễn!', 'kill');
      } else if (lostBalls > 0) {
        this.addFloatingText(victim.x, victim.y, `BẠN ĐÃ CHẾT! MẤT ${lostBalls} MB & RƠI ĐỒ`, '#ef4444');
      } else {
        this.addFloatingText(victim.x, victim.y, 'BẠN ĐÃ CHẾT! RƠI VẬT PHẨM & GIÁP', '#f59e0b');
      }
    }

    this.addBloodParticles(victim.x, victim.y, '#991b1b', 16);

    if (killer && 'isUser' in killer) {
      killer.magicBalls += 50;
      killer.kills++;
      this.addFloatingText(killer.x, killer.y, '+50 MB (Hạ Người Chơi)', '#fbbf24');

      if (killer.isUser && !victim.isUser) {
        const now = performance.now() / 1000;
        const timeSinceLast = killer.lastPlayerKillTime ? now - killer.lastPlayerKillTime : 999;

        if (timeSinceLast <= 1.0) {
          killer.multiKillCount = (killer.multiKillCount || 1) + 1;
        } else {
          killer.multiKillCount = 1;
        }
        killer.lastPlayerKillTime = now;

        if (killer.multiKillCount === 2) {
          killer.magicBalls += 50;
          sound.playMultiKill(2);
          this.activeMultiKill = { title: 'DOUBLE KILL!', count: 2, bonus: 50, timestamp: now };
          this.addEventLog('🔥 DOUBLE KILL! Tiêu diệt liên tiếp 2 người chơi trong 1s (+50 MB)!', 'kill');
          this.addFloatingText(killer.x, killer.y - 1.5, '🔥 DOUBLE KILL! +50 MB', '#f59e0b');
        } else if (killer.multiKillCount === 3) {
          killer.magicBalls += 100;
          sound.playMultiKill(3);
          this.activeMultiKill = { title: 'TRIPLE KILL!', count: 3, bonus: 100, timestamp: now };
          this.addEventLog('⚡ TRIPLE KILL! Tiêu diệt 3 người chơi trong 1s (+100 MB)!', 'kill');
          this.addFloatingText(killer.x, killer.y - 1.5, '⚡ TRIPLE KILL! +100 MB', '#38bdf8');
        } else if (killer.multiKillCount === 4) {
          killer.magicBalls += 150;
          sound.playMultiKill(4);
          this.activeMultiKill = { title: 'QUADRA KILL!', count: 4, bonus: 150, timestamp: now };
          this.addEventLog('💥 QUADRA KILL! Tiêu diệt 4 người chơi trong 1s (+150 MB)!', 'kill');
          this.addFloatingText(killer.x, killer.y - 1.5, '💥 QUADRA KILL! +150 MB', '#ec4899');
        } else if (killer.multiKillCount >= 5) {
          killer.magicBalls += 200;
          sound.playMultiKill(5);
          this.activeMultiKill = { title: 'MEGA KILL!', count: killer.multiKillCount, bonus: 200, timestamp: now };
          this.addEventLog(`👑 MEGA KILL (${killer.multiKillCount})! Chuỗi hạ gục thần thánh (+200 MB)!`, 'kill');
          this.addFloatingText(killer.x, killer.y - 1.5, '👑 MEGA KILL! +200 MB', '#a855f7');
        }
      }

      this.addEventLog(`${killer.name} đã tiêu diệt ${victim.name} (+50 MB)`, 'kill');
    } else {
      this.addEventLog(`${victim.name} đã bị hạ gục!`, 'kill');
    }

    if (!victim.isPermanentlyDead) {
      setTimeout(() => {
        if (!victim.isPermanentlyDead) {
          this.respawnPlayer(victim);
        }
      }, 2000);
    }
  }

  // Permanent elimination due to inactivity (score unchanged for 2 minutes)
  public eliminatePlayerPermanently(player: Player) {
    if (player.isPermanentlyDead) return;
    player.isDead = true;
    player.isPermanentlyDead = true;
    player.hp = 0;
    this.dismountHorse(player);
    this.dropPlayerItemsOnDeath(player);
    this.totalPlayersKilled++;

    this.addBloodParticles(player.x, player.y, '#991b1b', 24);

    if (player.isUser) {
      sound.playDeath();
      this.addFloatingText(player.x, player.y, 'BỊ HỦY DIỆT VĨNH VIỄN DO BẤT ĐỘNG 2 PHÚT!', '#ef4444');
      this.addEventLog('☠️ Điểm không đổi trong 2 phút: Bạn đã bị TIÊU DIỆT HOÀN TOÀN (Không thể hồi sinh). Kích hoạt Shadowing Mode để quan sát các bot.', 'kill');
    } else {
      this.addEventLog(`${player.name} bị tiêu diệt vĩnh viễn (không đổi điểm trong 2 phút).`, 'kill');
    }
  }

  // Map Edge Zone check:
  // Outer border (<= 1.0): fatal if unarmored (or loses 8 armor durability and bounces inward if armored)
  // Edge Danger Zone (<= 5.0): entering/staying costs 8 armor durability per second
  public checkMapEdgeBoundary(player: Player, dt: number) {
    if (player.isDead || player.isPermanentlyDead) return;

    const inEdgeZone =
      player.x <= 5.0 ||
      player.x >= MAP_SIZE - 5.0 ||
      player.y <= 5.0 ||
      player.y >= MAP_SIZE - 5.0;

    if (inEdgeZone) {
      player.edgeZoneTimer = (player.edgeZoneTimer || 0) + dt;
      if (player.edgeZoneTimer >= 1.0) {
        player.edgeZoneTimer -= 1.0;
        if (player.equippedArmor) {
          this.consumeArmorDurability(player, 8);
          if (player.isUser) {
            this.addFloatingText(player.x, player.y, '⚠️ Vùng rìa: -8 Độ bền giáp!', '#f97316');
          }
        } else if (player.isUser) {
          this.addFloatingText(player.x, player.y, '⚠️ CẢNH BÁO: VÙNG RÌA NGUY HIỂM!', '#ef4444');
        }
      }
    } else {
      player.edgeZoneTimer = 0;
    }

    if (player.x <= 1.0 || player.x >= MAP_SIZE - 1.0 || player.y <= 1.0 || player.y >= MAP_SIZE - 1.0) {
      if (player.equippedArmor) {
        this.consumeArmorDurability(player, 8);
        player.x = Math.max(2.0, Math.min(MAP_SIZE - 2.0, player.x));
        player.y = Math.max(2.0, Math.min(MAP_SIZE - 2.0, player.y));
        if (player.isUser) {
          this.addFloatingText(player.x, player.y, '🛡️ Giáp cản rìa (-8 bền)!', '#fbbf24');
        }
      } else {
        if (player.isUser) {
          this.addEventLog('Bạn chạm phải ranh giới tận cùng thế giới và bị hủy diệt tức thì!', 'system');
        }
        this.killPlayer(player);
      }
    }
  }

  public respawnPlayer(player: Player) {
    if (player.isPermanentlyDead) return;
    player.isDead = false;
    player.hp = player.maxHp;
    player.shieldTimeRemaining = 5.0;
    player.regenTimer = 0;
    player.antiRegenDebuff = false;

    if (player.isUser) {
      player.x = 1250 + (Math.random() * 20 - 10);
      player.y = 1270 + (Math.random() * 20 - 10);
      this.addEventLog('Bạn đã hồi sinh! Nhận Khiên Miễn Nhiễm trong 5 giây.', 'system');
      this.addFloatingText(player.x, player.y, 'HỒI SINH! KHIÊN 5S', '#38bdf8');
    } else {
      player.x = 100 + Math.random() * (MAP_SIZE - 200);
      player.y = 100 + Math.random() * (MAP_SIZE - 200);
    }
  }

  public damageMonster(monster: Monster, amount: number, attacker?: Player) {
    if (monster.isDead) return;

    monster.hp -= amount;
    this.addBloodParticles(monster.x, monster.y, monster.isBoss ? '#7c3aed' : '#dc2626', monster.isBoss ? 8 : 4);
    this.addFloatingText(monster.x, monster.y, `-${Math.round(amount)}`, monster.isBoss ? '#c084fc' : '#f87171');

    if (monster.hp <= 0) {
      this.killMonster(monster, attacker);
    }
  }

  private grantPasswordPaper(x: number, y: number, directToUser: boolean) {
    const romans: ('I' | 'II' | 'III' | 'IV' | 'V')[] = ['I', 'II', 'III', 'IV', 'V'];
    const missing = romans.filter(r => !this.collectedPapers.has(r));
    const chosenRoman = missing.length > 0
      ? missing[Math.floor(Math.random() * missing.length)]
      : romans[Math.floor(Math.random() * romans.length)];

    const digit = this.passwordGate.requiredCode[chosenRoman];
    const paper: PasswordPaper = {
      roman: chosenRoman,
      digit,
      collectedAt: Date.now(),
    };

    if (directToUser) {
      this.collectedPapers.set(chosenRoman, paper);
      sound.playPaperFound();
      this.addEventLog(`📜 TÌM THẤY TỜ GIẤY MẬT KHẨU: [${chosenRoman}]: ${digit}!`, 'paper');
      this.addFloatingText(x, y, `📜 MẬT KHẨU [${chosenRoman}]: ${digit}`, '#a855f7');
    } else {
      this.groundItems.push({
        id: `paper_${Date.now()}_${Math.random()}`,
        x,
        y,
        type: 'paper',
        paper,
      });
      this.addEventLog(`📜 BOSS rơi ra Tờ Giấy Mật Khẩu [${chosenRoman}] tại (${Math.round(x)}, ${Math.round(y)})!`, 'paper');
    }
  }

  public killMonster(monster: Monster, killer?: Player) {
    if (monster.isDead) return;
    monster.isDead = true;

    if (monster.isBoss) {
      this.totalBossesKilled++;
      this.addEventLog(`BOSS ĐÃ BỊ HẠ GỤC BỞI ${killer?.name || 'Chiến Binh'}!`, 'boss');
      sound.playBossRoar();
      if (killer) {
        killer.magicBalls += 500;
        this.addFloatingText(killer.x, killer.y, '+500 MB (Diệt BOSS)', '#f59e0b');
      }

      // 5% chance for Boss to drop Password Paper
      if (Math.random() < 0.05) {
        this.grantPasswordPaper(monster.x, monster.y, Boolean(killer?.isUser));
      }
    } else {
      if (killer) {
        killer.magicBalls += 30;
        this.addFloatingText(killer.x, killer.y, '+30 MB', '#fbbf24');
      }
    }

    this.addBloodParticles(monster.x, monster.y, monster.isBoss ? '#9333ea' : '#ef4444', 20);
    this.monsters = this.monsters.filter(m => m.id !== monster.id);
  }

  public spawnMonster() {
    const isBoss = Math.random() < 0.001 || (this.monsters.filter(m => m.isBoss).length === 0 && Math.random() < 0.02);

    const user = this.getUserPlayer();
    let mx = 60 + Math.random() * (MAP_SIZE - 120);
    let my = 60 + Math.random() * (MAP_SIZE - 120);

    if (Math.random() < 0.4) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 35 + Math.random() * 50;
      mx = Math.max(30, Math.min(MAP_SIZE - 30, user.x + Math.cos(angle) * dist));
      my = Math.max(30, Math.min(MAP_SIZE - 30, user.y + Math.sin(angle) * dist));
    }

    if (isBoss) {
      const boss: Monster = {
        id: `boss_${Date.now()}`,
        x: mx,
        y: my,
        vx: 0,
        vy: 0,
        size: 3,
        hp: 2000,
        maxHp: 2000,
        isDead: false,
        isBoss: true,
        damage: 45,
        attackCooldown: 0,
        speed: 3.2,
        rewardBalls: 500,
        specialAttackTimer: 4.0,
      };
      this.monsters.push(boss);
      this.addEventLog(`⚠️ MỘT CON BOSS MA THUẬT VỪA XUẤT HIỆN TẠI TỌA ĐỘ (${Math.round(mx)}, ${Math.round(my)})!`, 'boss');
      sound.playBossRoar();
    } else {
      const normalMonster: Monster = {
        id: `monster_${Date.now()}_${Math.random()}`,
        x: mx,
        y: my,
        vx: 0,
        vy: 0,
        size: 1,
        hp: 120,
        maxHp: 120,
        isDead: false,
        isBoss: false,
        damage: 18,
        attackCooldown: 0,
        speed: 4.5,
        rewardBalls: 30,
      };
      this.monsters.push(normalMonster);
    }

    if (this.monsters.length > 120) {
      let furthestIdx = -1;
      let maxDist = -1;
      for (let i = 0; i < this.monsters.length; i++) {
        if (this.monsters[i].isBoss) continue;
        const d = Math.hypot(this.monsters[i].x - user.x, this.monsters[i].y - user.y);
        if (d > maxDist) {
          maxDist = d;
          furthestIdx = i;
        }
      }
      if (furthestIdx >= 0) {
        this.monsters.splice(furthestIdx, 1);
      }
    }
  }

  // Hit crafted lever with Soul Slash
  // Buffed: 50% chance to drop Password Paper!
  public hitCraftedLever(lever: Lever, attacker: Player) {
    if (!lever.isCrafted || lever.isDisposed) return;

    lever.craftedHitsRemaining = (lever.craftedHitsRemaining || 2) - 1;
    this.addFloatingText(lever.x, lever.y, `Đòn chém trúng Cần Gạt! (${lever.craftedHitsRemaining}/2)`, '#f59e0b');

    if (lever.craftedHitsRemaining <= 0) {
      lever.isDisposed = true;
      this.addBloodParticles(lever.x, lever.y, '#eab308', 20);

      attacker.magicBalls += 500;
      this.addFloatingText(lever.x, lever.y, '+500 MB (Phá Cần Gạt Tự Tạo)!', '#fbbf24');
      this.addEventLog(`${attacker.name} đã phá hủy Cần gạt tự tạo (+500 MB)!`, 'lever');

      // 50% chance to drop Password Paper (or guaranteed first paper)
      const roll = Math.random();
      if (roll < 0.50 || this.collectedPapers.size === 0) {
        this.grantPasswordPaper(lever.x, lever.y, true);
      }

      this.rebuildLeverGrid();
    }
  }

  public verifyPassword(inputCode: { [key in 'I' | 'II' | 'III' | 'IV' | 'V']: number }): {
    codeMatches: boolean;
    stats: GameVictoryStats;
    message: string;
  } {
    const required = this.passwordGate.requiredCode;
    const isMatch =
      inputCode.I === required.I &&
      inputCode.II === required.II &&
      inputCode.III === required.III &&
      inputCode.IV === required.IV &&
      inputCode.V === required.V;

    const hasPlayerWith20k = this.players.some(p => p.magicBalls >= 20000);
    const stats: GameVictoryStats = {
      playersKilled: this.totalPlayersKilled,
      hasPlayerWith20kBalls: hasPlayerWith20k,
      bossesKilled: this.totalBossesKilled,
      isWon: false,
    };

    if (!isMatch) {
      return {
        codeMatches: false,
        stats,
        message: 'Mật khẩu sai! Vui lòng kiểm tra lại 5 ký tự [I] đến [V].',
      };
    }

    const cond1 = this.totalPlayersKilled >= 500;
    const cond2 = hasPlayerWith20k;
    const cond3 = this.totalBossesKilled >= 1;

    if (cond1 && cond2 && cond3) {
      this.isWon = true;
      stats.isWon = true;
      sound.playVictoryFanfare();
      this.addEventLog('🎉 CHÚC MỪNG BẠN ĐÃ CHIẾN THẮNG TRÒ CHƠI STEAL MAGIC BALLS!', 'system');
      return {
        codeMatches: true,
        stats,
        message: 'XÁC NHẬN MẬT KHẨU CHÍNH XÁC VÀ ĐẠT TẤT CẢ ĐIỀU KIỆN! CHIẾN THẮNG!',
      };
    }

    const missingList: string[] = [];
    if (!cond1) missingList.push(`Cần ít nhất 500 người chơi bị tiêu diệt (Hiện tại: ${this.totalPlayersKilled}/500)`);
    if (!cond2) missingList.push(`Cần ít nhất 1 người chơi có trên 20.000 Magic Balls (Cao nhất hiện tại: ${Math.max(...this.players.map(p => p.magicBalls))}/20.000)`);
    if (!cond3) missingList.push(`Cần tiêu diệt ít nhất 1 BOSS (Hiện tại: ${this.totalBossesKilled}/1)`);

    return {
      codeMatches: true,
      stats,
      message: `Mật mã chính xác! Nhưng chưa đủ điều kiện chiến thắng:\n- ${missingList.join('\n- ')}`,
    };
  }

  private updatePlayerPassiveRegen(player: Player, dt: number) {
    // 1. Instant Saturation Healing: 3 HP per 1 saturation
    if (player.hp < player.maxHp && player.saturation >= 1) {
      this.applySaturationHealing(player);
    }

    // 2. Natural Passive Regen (blocked by Hồn Trảm's antiRegenDebuff)
    if (player.antiRegenDebuff || player.hp >= player.maxHp) {
      return;
    }

    const hpPct = (player.hp / player.maxHp) * 100;
    const regenInterval = hpPct > 50 ? 15.0 : hpPct > 25 ? 10.0 : 5.0;

    player.regenTimer = (player.regenTimer || 0) + dt;
    if (player.regenTimer >= regenInterval) {
      player.regenTimer -= regenInterval;
      player.hp = Math.min(player.maxHp, player.hp + 1);
      if (player.isUser) {
        this.addFloatingText(player.x, player.y, `+1 HP (${regenInterval}s)`, '#10b981');
      }
    }
  }

  private pickupGroundItemsNear(player: Player) {
    if (player.isDead || player.isPermanentlyDead) return;
    for (let i = this.groundItems.length - 1; i >= 0; i--) {
      const item = this.groundItems[i];
      const d = Math.hypot(item.x - player.x, item.y - player.y);
      if (d <= 1.7) {
        const qty = item.count ?? 1;
        if (item.type === 'apple') {
          player.inventory.apples += qty;
          if (player.isUser) {
            sound.playMagicBallsGain();
            this.addFloatingText(item.x, item.y, `🍎 +${qty} Táo`, '#fb7185');
          }
        } else if (item.type === 'golden_apple') {
          player.inventory.goldenApples += qty;
          if (player.isUser) {
            sound.playMagicBallsGain();
            this.addFloatingText(item.x, item.y, `🍏 +${qty} Táo Vàng`, '#fbbf24');
          }
        } else if (item.type === 'gold_ingot') {
          player.inventory.goldIngots += qty;
          if (player.isUser) {
            sound.playMagicBallsGain();
            this.addFloatingText(item.x, item.y, `🥇 +${qty} Thỏi Vàng`, '#f59e0b');
          }
        } else if (item.type === 'leather') {
          player.inventory.leather += qty;
          if (player.isUser) {
            sound.playMagicBallsGain();
            this.addFloatingText(item.x, item.y, `🧶 +${qty} Da Thuộc`, '#d97706');
          }
        } else if (item.type === 'beeswax') {
          player.inventory.beeswax += qty;
          if (player.isUser) {
            sound.playMagicBallsGain();
            this.addFloatingText(item.x, item.y, `🍯 +${qty} Sáp Ong`, '#fbbf24');
          }
        } else if (item.type === 'armor' && item.armor) {
          this.giveArmorToPlayer(player, item.armor);
          if (player.isUser) {
            sound.playMagicBallsGain();
            this.addFloatingText(
              item.x,
              item.y,
              `🛡️ +${item.armor.name} (${item.armor.durability}/${item.armor.maxDurability})`,
              '#38bdf8'
            );
          }
        } else if (item.type === 'weapon' && item.weapon) {
          if (item.weapon.price > player.equippedWeapon.price) {
            player.equippedWeapon = WEAPONS[item.weapon.id] || item.weapon;
            if (player.isUser) {
              sound.playMagicBallsGain();
              this.addFloatingText(item.x, item.y, `⚔️ Nhặt ${item.weapon.name}!`, '#38bdf8');
              this.addEventLog(`⚔️ Bạn đã nhặt lại vũ khí ${item.weapon.name}!`, 'system');
            }
          } else {
            continue;
          }
        } else if (item.type === 'paper' && item.paper) {
          if (player.isUser) {
            this.collectedPapers.set(item.paper.roman, item.paper);
            sound.playPaperFound();
            this.addFloatingText(item.x, item.y, `📜 MẬT KHẨU [${item.paper.roman}]: ${item.paper.digit}`, '#a855f7');
            this.addEventLog(`📜 Nhặt được Tờ Giấy Mật Khẩu [${item.paper.roman}]: ${item.paper.digit}!`, 'paper');
          } else {
            continue; // Bots leave password papers for user
          }
        }
        this.groundItems.splice(i, 1);
      }
    }
  }

  // MAIN UPDATE LOOP (dt in seconds)
  public update(dt: number, input: { up: boolean; down: boolean; left: boolean; right: boolean; shift?: boolean; aimAngle: number }) {
    this.globalTimer += dt;
    this.lastUserAimAngle = input.aimAngle;

    if (this.activeMultiKill && performance.now() / 1000 - this.activeMultiKill.timestamp > 2.5) {
      this.activeMultiKill = null;
    }

    // 1. Update Monster Spawn (every 10 seconds)
    this.monsterSpawnTimer += dt;
    if (this.monsterSpawnTimer >= 10.0) {
      this.monsterSpawnTimer = 0;
      this.spawnMonster();
    }

    const user = this.getUserPlayer();

    // 1b. Spawn scattered Apples periodically (keep ~280 on map, occasionally near user)
    this.appleSpawnTimer += dt;
    if (this.appleSpawnTimer >= 8.0) {
      this.appleSpawnTimer = 0;
      const appleCount = this.groundItems.filter(g => g.type === 'apple').length;
      if (appleCount < 300) {
        let ax = 40 + Math.random() * (MAP_SIZE - 80);
        let ay = 40 + Math.random() * (MAP_SIZE - 80);
        if (Math.random() < 0.35) {
          const angle = Math.random() * Math.PI * 2;
          const dist = 12 + Math.random() * 28;
          ax = Math.max(30, Math.min(MAP_SIZE - 30, user.x + Math.cos(angle) * dist));
          ay = Math.max(30, Math.min(MAP_SIZE - 30, user.y + Math.sin(angle) * dist));
        }
        this.groundItems.push({
          id: `apple_${Date.now()}_${Math.random()}`,
          x: ax,
          y: ay,
          type: 'apple',
        });
      }
    }

    // 1c. Replenish wild horses periodically if population drops
    this.horseSpawnTimer += dt;
    if (this.horseSpawnTimer >= 15.0) {
      this.horseSpawnTimer = 0;
      if (this.horses.length < 35) {
        let hx = 50 + Math.random() * (MAP_SIZE - 100);
        let hy = 50 + Math.random() * (MAP_SIZE - 100);
        if (Math.random() < 0.3) {
          const angle = Math.random() * Math.PI * 2;
          const dist = 20 + Math.random() * 35;
          hx = Math.max(35, Math.min(MAP_SIZE - 35, user.x + Math.cos(angle) * dist));
          hy = Math.max(35, Math.min(MAP_SIZE - 35, user.y + Math.sin(angle) * dist));
        }
        this.horses.push({
          id: `horse_${Date.now()}_${Math.random()}`,
          x: hx,
          y: hy,
          vx: 0,
          vy: 0,
          size: 1.4,
          hp: 150,
          maxHp: 150,
          isDead: false,
          speed: 13.5,
        });
      }
    }

    // 2. Update User Player
    if (user.isPermanentlyDead) {
      let dx = 0;
      let dy = 0;
      if (input.up) dy -= 1;
      if (input.down) dy += 1;
      if (input.left) dx -= 1;
      if (input.right) dx += 1;

      if (dx !== 0 && dy !== 0) {
        dx /= Math.SQRT2;
        dy /= Math.SQRT2;
      }
      const ghostSpeed = 16.0;
      user.x = Math.max(15, Math.min(MAP_SIZE - 15, user.x + dx * ghostSpeed * dt));
      user.y = Math.max(15, Math.min(MAP_SIZE - 15, user.y + dy * ghostSpeed * dt));
    } else if (!user.isDead) {
      if (user.lastScore === undefined) {
        user.lastScore = user.magicBalls;
        user.timeSinceScoreChange = 0;
      }
      if (user.magicBalls !== user.lastScore) {
        user.lastScore = user.magicBalls;
        user.timeSinceScoreChange = 0;
      } else {
        user.timeSinceScoreChange = (user.timeSinceScoreChange || 0) + dt;
        if (user.timeSinceScoreChange >= 120.0) {
          this.eliminatePlayerPermanently(user);
        }
      }

      let dx = 0;
      let dy = 0;
      if (input.up) dy -= 1;
      if (input.down) dy += 1;
      if (input.left) dx -= 1;
      if (input.right) dx += 1;

      if (dx !== 0 && dy !== 0) {
        const len = Math.SQRT2;
        dx /= len;
        dy /= len;
      }

      const mountedHorse = this.getMountedHorse(user);
      const baseSpeed = mountedHorse ? mountedHorse.speed : 7.5;
      const sprintSpeed = mountedHorse ? mountedHorse.speed + 2.5 : 12.0;

      // SPRINT MECHANIC:
      // If saturation >= 1, consume 1 saturation / 5s instead of 5 Magic Balls / 5s!
      // Charged immediately upon activation to prevent hold-release exploit.
      let speed = baseSpeed;
      const isMoving = dx !== 0 || dy !== 0;
      const wantsToSprint = Boolean(input.shift) && isMoving;
      if (wantsToSprint) {
        if (!user.isSprinting) {
          if (user.saturation >= 1) {
            user.saturation -= 1;
            user.isSprinting = true;
            user.sprintDuration = 0;
            this.addFloatingText(user.x, user.y, '-1 Bão hòa (Bứt tốc)', '#4ade80');
            speed = sprintSpeed;
          } else if (user.magicBalls >= 5) {
            user.magicBalls -= 5;
            user.isSprinting = true;
            user.sprintDuration = 0;
            this.addFloatingText(user.x, user.y, '-5 MB (Bứt tốc)', '#f59e0b');
            speed = sprintSpeed;
          } else {
            user.isSprinting = false;
            user.sprintDuration = 0;
          }
        } else {
          user.sprintDuration = (user.sprintDuration || 0) + dt;
          if (user.sprintDuration >= 5.0) {
            user.sprintDuration -= 5.0;
            if (user.saturation >= 1) {
              user.saturation -= 1;
              this.addFloatingText(user.x, user.y, '-1 Bão hòa (Duy trì)', '#4ade80');
              speed = sprintSpeed;
            } else if (user.magicBalls >= 5) {
              user.magicBalls -= 5;
              this.addFloatingText(user.x, user.y, '-5 MB (Duy trì)', '#f59e0b');
              speed = sprintSpeed;
            } else {
              user.isSprinting = false;
              user.sprintDuration = 0;
              this.addFloatingText(user.x, user.y, 'Hết Bão hòa & Magic Balls!', '#ef4444');
            }
          } else {
            speed = sprintSpeed;
          }
        }
      } else {
        user.isSprinting = false;
        user.sprintDuration = 0;
      }

      user.x += dx * speed * dt;
      user.y += dy * speed * dt;

      this.resolveWallCollisions(user);
      if (mountedHorse) {
        mountedHorse.x = user.x;
        mountedHorse.y = user.y;
      }

      this.checkMapEdgeBoundary(user, dt);
      this.pickupGroundItemsNear(user);

      if (user.shieldTimeRemaining > 0) user.shieldTimeRemaining = Math.max(0, user.shieldTimeRemaining - dt);
      if (user.attackCooldown > 0) user.attackCooldown = Math.max(0, user.attackCooldown - dt);
      if (user.soulSlashCooldown > 0) user.soulSlashCooldown = Math.max(0, user.soulSlashCooldown - dt);
      if (user.soulHealCooldown > 0) user.soulHealCooldown = Math.max(0, user.soulHealCooldown - dt);
      if (user.shieldSkillCooldown && user.shieldSkillCooldown > 0) {
        user.shieldSkillCooldown = Math.max(0, user.shieldSkillCooldown - dt);
      }
      if (user.weaponSkillCooldown && user.weaponSkillCooldown > 0) {
        user.weaponSkillCooldown = Math.max(0, user.weaponSkillCooldown - dt);
      }

      this.updatePlayerPassiveRegen(user, dt);
    }

    // 3. Update Levers
    for (let i = 0; i < this.levers.length; i++) {
      const lever = this.levers[i];
      if (lever.isDisposed) continue;

      if (lever.cooldownRemaining > 0) {
        lever.cooldownRemaining = Math.max(0, lever.cooldownRemaining - dt);
      }

      if (lever.type === 'copper') {
        lever.oxidationPercent = (lever.oxidationPercent || 0) + dt / 1.5;
        if (lever.oxidationPercent >= 100) {
          lever.isDisposed = true;
          this.addEventLog('Một Cần gạt đồng đã bị oxy hóa 100% và biến mất hoàn toàn!', 'lever');
        }
      }
    }

    // 4. Update Bots
    this.updateBots(dt, user);

    // 5. Update Wild Horses
    this.updateHorses(dt);

    // 6. Update Monsters
    this.updateMonsters(dt, user);

    // 7. Update Projectiles
    this.updateProjectiles(dt);

    // 8. Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
      }
    }

    // 9. Update Floating Texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 1.2 * dt;
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private updateHorses(dt: number) {
    for (const horse of this.horses) {
      if (horse.isDead) continue;

      if (horse.riderId) {
        const rider = this.players.find(p => p.id === horse.riderId);
        if (!rider || rider.isDead || rider.isPermanentlyDead) {
          horse.riderId = undefined;
        } else {
          horse.x = rider.x;
          horse.y = rider.y;
        }
        continue;
      }

      // Wild horse roaming (faster wander)
      if (Math.random() < 0.025 || (horse.vx === 0 && horse.vy === 0)) {
        const angle = Math.random() * Math.PI * 2;
        const roamSpeed = horse.speed * 0.55;
        horse.vx = Math.cos(angle) * roamSpeed;
        horse.vy = Math.sin(angle) * roamSpeed;
      }

      horse.x += horse.vx * dt;
      horse.y += horse.vy * dt;

      const margin = 20;
      if (horse.x < margin) { horse.x = margin; horse.vx = Math.abs(horse.vx); }
      if (horse.x > MAP_SIZE - margin) { horse.x = MAP_SIZE - margin; horse.vx = -Math.abs(horse.vx); }
      if (horse.y < margin) { horse.y = margin; horse.vy = Math.abs(horse.vy); }
      if (horse.y > MAP_SIZE - margin) { horse.y = MAP_SIZE - margin; horse.vy = -Math.abs(horse.vy); }

      this.resolveWallCollisions(horse);
    }
  }

  public resolveWallCollisions(entity: { x: number; y: number; size: number }) {
    const half = entity.size / 2;
    const nearbyWalls = this.wallGrid.queryRadius(entity.x, entity.y, 20);
    for (const wall of nearbyWalls) {
      if (
        entity.x + half > wall.x &&
        entity.x - half < wall.x + wall.width &&
        entity.y + half > wall.y &&
        entity.y - half < wall.y + wall.height
      ) {
        const overlapL = entity.x + half - wall.x;
        const overlapR = wall.x + wall.width - (entity.x - half);
        const overlapT = entity.y + half - wall.y;
        const overlapB = wall.y + wall.height - (entity.y - half);
        const minOverlap = Math.min(overlapL, overlapR, overlapT, overlapB);

        if (minOverlap === overlapL) entity.x = wall.x - half;
        else if (minOverlap === overlapR) entity.x = wall.x + wall.width + half;
        else if (minOverlap === overlapT) entity.y = wall.y - half;
        else entity.y = wall.y + wall.height + half;
      }
    }
  }

  private getBotCraftablePair(bot: Player): [string, string] | null {
    if (bot.inventory.apples >= 1 && bot.inventory.goldIngots >= 1) return ['apple', 'gold_ingot'];
    if (bot.inventory.leather >= 2) return ['leather', 'leather'];
    const chainmailCount =
      (bot.equippedArmor?.type === 'chainmail' ? 1 : 0) +
      bot.inventory.armors.filter(a => a.type === 'chainmail').length;
    if (chainmailCount >= 2) return ['armor_chainmail', 'armor_chainmail'];
    return null;
  }

  private updateBots(dt: number, user: Player) {
    const activeRadius = 45;

    for (let i = 1; i < this.players.length; i++) {
      const bot = this.players[i];
      if (bot.isDead || bot.isPermanentlyDead) continue;

      if (bot.lastScore === undefined) {
        bot.lastScore = bot.magicBalls;
        bot.timeSinceScoreChange = 0;
      }
      if (bot.magicBalls !== bot.lastScore) {
        bot.lastScore = bot.magicBalls;
        bot.timeSinceScoreChange = 0;
      } else {
        bot.timeSinceScoreChange = (bot.timeSinceScoreChange || 0) + dt;
        if (bot.timeSinceScoreChange >= 120.0) {
          this.eliminatePlayerPermanently(bot);
          continue;
        }
      }

      if (bot.shieldTimeRemaining > 0) bot.shieldTimeRemaining = Math.max(0, bot.shieldTimeRemaining - dt);
      if (bot.attackCooldown > 0) bot.attackCooldown = Math.max(0, bot.attackCooldown - dt);
      if (bot.soulSlashCooldown > 0) bot.soulSlashCooldown = Math.max(0, bot.soulSlashCooldown - dt);
      if (bot.soulHealCooldown > 0) bot.soulHealCooldown = Math.max(0, bot.soulHealCooldown - dt);
      if (bot.weaponSkillCooldown && bot.weaponSkillCooldown > 0) {
        bot.weaponSkillCooldown = Math.max(0, bot.weaponSkillCooldown - dt);
      }

      this.updatePlayerPassiveRegen(bot, dt);

      const distToUser = Math.hypot(bot.x - user.x, bot.y - user.y);

      if (distToUser <= activeRadius) {
        this.runReactiveBotAI(bot, dt, user);
      }
    }

    const batchSize = 60;
    for (let count = 0; count < batchSize; count++) {
      this.distantBotIndex++;
      if (this.distantBotIndex >= this.players.length) {
        this.distantBotIndex = 1;
      }
      const bot = this.players[this.distantBotIndex];
      if (bot.isDead || bot.isPermanentlyDead) continue;

      const distToUser = Math.hypot(bot.x - user.x, bot.y - user.y);
      if (distToUser > activeRadius) {
        this.runMacroBotAI(bot);
      }
    }
  }

  private runReactiveBotAI(bot: Player, dt: number, user: Player) {
    const distToUser = Math.hypot(bot.x - user.x, bot.y - user.y);

    if (bot.shieldSkillCooldown && bot.shieldSkillCooldown > 0) {
      bot.shieldSkillCooldown = Math.max(0, bot.shieldSkillCooldown - dt);
    }

    // 0. Bot Survival: Shield Skill
    if (bot.hp < 50 && bot.magicBalls >= 650 && bot.shieldTimeRemaining <= 0 && (!bot.shieldSkillCooldown || bot.shieldSkillCooldown <= 0)) {
      this.castShield(bot);
    }

    // 0b. Bot eats food when damaged or low saturation
    if (bot.hp < 75 || bot.saturation < 10) {
      if (bot.inventory.apples > 0) {
        this.eatApple(bot);
      } else if (bot.inventory.goldenApples > 0 && (bot.hp < 55 || bot.saturation < 5)) {
        this.eatGoldenApple(bot);
      }
    }

    // 0c. Bot feeds/mounts horse if nearby, or heals mounted horse
    const mountedHorse = this.getMountedHorse(bot);
    if (mountedHorse && mountedHorse.hp < 120 && bot.inventory.apples > 0) {
      this.feedHorseApple(bot, mountedHorse);
    } else if (!mountedHorse && bot.inventory.goldenApples > 0) {
      const nearbyHorse = this.getNearestHorse(bot.x, bot.y, 4.5);
      if (nearbyHorse && !nearbyHorse.riderId) {
        this.feedHorseGoldenApple(bot, nearbyHorse);
      }
    }

    // 0d. Bot uses Hồn Hồi (or cleanses anti-regen debuff!)
    if (bot.antiRegenDebuff && (bot.hasSoulHeal || bot.magicBalls >= 650)) {
      this.castSoulHeal(bot);
    } else if (bot.magicBalls >= 650 && !bot.hasSoulHeal && Math.random() < 0.05) {
      this.castSoulHeal(bot);
    }

    // 0e. Bot picks up nearby ground items (apples, leather, dropped armor, dropped weapons, beeswax)
    this.pickupGroundItemsNear(bot);

    // 0e2. Bot cleans nearby oxidized copper lever if holding Beeswax
    if (bot.inventory.beeswax > 0) {
      const nearbyCopper = this.leverGrid.queryRadius(bot.x, bot.y, 2.2);
      for (const l of nearbyCopper) {
        if (!l.isDisposed && l.type === 'copper' && (l.oxidationPercent || 0) > 0) {
          this.cleanCopperLever(bot, l);
          break;
        }
      }
    }

    // 0f. Bot crafts at Crafting Machine if within range and has recipe
    const distToCrafter = Math.hypot(bot.x - this.craftingMachine.x, bot.y - this.craftingMachine.y);
    const craftPair = this.getBotCraftablePair(bot);
    if (craftPair && distToCrafter <= 6.5) {
      this.craftInMachine(bot, craftPair[0], craftPair[1]);
    }

    // 1. AGGRO RETALIATION CHECK
    let aggroTarget: Player | null = null;
    if (bot.aggroTargetId) {
      const candidate = this.players.find(p => p.id === bot.aggroTargetId);
      if (candidate && !candidate.isDead && !candidate.isPermanentlyDead) {
        const d = Math.hypot(candidate.x - bot.x, candidate.y - bot.y);
        if (d <= 100) {
          aggroTarget = candidate;
        } else {
          bot.aggroTargetId = undefined;
        }
      } else {
        bot.aggroTargetId = undefined;
      }
    }

    // 2. Find target lever
    let targetLever: Lever | null = null;
    if (!aggroTarget) {
      if (bot.targetLeverId) {
        const cached = this.levers.find(l => l.id === bot.targetLeverId && !l.isDisposed && l.cooldownRemaining <= 0 && !l.isCrafted);
        if (cached) targetLever = cached;
        else bot.targetLeverId = undefined;
      }

      if (!targetLever) {
        const nearbyLevers = this.leverGrid.queryRadius(bot.x, bot.y, 45);
        let minLeverDist = Infinity;
        for (const l of nearbyLevers) {
          if (l.isDisposed || l.cooldownRemaining > 0 || l.isCrafted) continue;
          const d = Math.hypot(l.x - bot.x, l.y - bot.y);
          if (d < minLeverDist) {
            minLeverDist = d;
            targetLever = l;
          }
        }
        if (targetLever) bot.targetLeverId = targetLever.id;
      }
    }

    // 3. Target Enemy Selection
    let targetEnemy: Player | Monster | null = null;
    const isDesperateForPoints = (bot.timeSinceScoreChange || 0) >= 90;

    if (aggroTarget && aggroTarget.shieldTimeRemaining <= 0) {
      targetEnemy = aggroTarget;
    }

    if (!targetEnemy && isDesperateForPoints) {
      // CUỒNG SÁT: Hunt bots, monsters (including boss), AND the user!
      let closestTarget: Player | Monster | null = null;
      let minHuntDist = 30;

      if (!user.isDead && !user.isPermanentlyDead && user.shieldTimeRemaining <= 0) {
        if (distToUser < minHuntDist) {
          minHuntDist = distToUser;
          closestTarget = user;
        }
      }

      for (let i = 1; i < this.players.length; i++) {
        const other = this.players[i];
        if (other.id === bot.id || other.isDead || other.isPermanentlyDead || other.shieldTimeRemaining > 0) continue;
        if (Math.abs(other.x - bot.x) > minHuntDist || Math.abs(other.y - bot.y) > minHuntDist) continue;
        const d = Math.hypot(other.x - bot.x, other.y - bot.y);
        if (d < minHuntDist) {
          minHuntDist = d;
          closestTarget = other;
        }
      }

      for (const m of this.monsters) {
        if (m.isDead) continue;
        if (Math.abs(m.x - bot.x) > minHuntDist || Math.abs(m.y - bot.y) > minHuntDist) continue;
        const d = Math.hypot(m.x - bot.x, m.y - bot.y);
        if (d < minHuntDist) {
          minHuntDist = d;
          closestTarget = m;
        }
      }

      if (closestTarget) targetEnemy = closestTarget;
    }

    if (!targetEnemy) {
      const userNearLevers = this.leverGrid.queryRadius(user.x, user.y, 4.5);
      const isUserNearAnyLever = userNearLevers.some(l => !l.isDisposed);
      const isUserNearBotTargetLever = targetLever
        ? Math.hypot(targetLever.x - user.x, targetLever.y - user.y) <= 6.0
        : false;

      const isUserContestingLever = (isUserNearBotTargetLever || isUserNearAnyLever) && distToUser < 18;
      const canTargetUserAtLever =
        isUserContestingLever &&
        !user.isDead &&
        !user.isPermanentlyDead &&
        user.shieldTimeRemaining <= 0;

      // Bots also proactively attack nearby other bots
      let closestBot: Player | null = null;
      let minBotDist = 14;
      for (let i = 1; i < this.players.length; i++) {
        const other = this.players[i];
        if (other.id === bot.id || other.isDead || other.isPermanentlyDead || other.shieldTimeRemaining > 0) continue;
        if (Math.abs(other.x - bot.x) > minBotDist || Math.abs(other.y - bot.y) > minBotDist) continue;
        const d = Math.hypot(other.x - bot.x, other.y - bot.y);
        if (d < minBotDist) {
          minBotDist = d;
          closestBot = other;
        }
      }

      if (canTargetUserAtLever && (!closestBot || distToUser <= minBotDist)) {
        targetEnemy = user;
      } else if (closestBot) {
        targetEnemy = closestBot;
      } else {
        for (const m of this.monsters) {
          if (m.isDead) continue;
          const d = Math.hypot(m.x - bot.x, m.y - bot.y);
          if (d < 5.5) {
            targetEnemy = m;
            break;
          }
        }
      }
    }

    // Helper for bot movement speed (mounted horse vs sprinting with saturation/MB vs normal)
    const moveBot = (angle: number, wantsSprint: boolean) => {
      const baseSpeed = mountedHorse ? mountedHorse.speed : 6.2;
      const sprintSpeed = mountedHorse ? mountedHorse.speed + 2.0 : 10.5;
      let botSpeed = baseSpeed;

      if (wantsSprint && (bot.saturation >= 1 || bot.magicBalls >= 5)) {
        if (!bot.isSprinting) {
          if (bot.saturation >= 1) {
            bot.saturation -= 1;
            bot.isSprinting = true;
            bot.sprintDuration = 0;
            botSpeed = sprintSpeed;
          } else if (bot.magicBalls >= 5) {
            bot.magicBalls -= 5;
            bot.isSprinting = true;
            bot.sprintDuration = 0;
            botSpeed = sprintSpeed;
          }
        } else {
          bot.sprintDuration = (bot.sprintDuration || 0) + dt;
          if (bot.sprintDuration >= 5.0) {
            bot.sprintDuration -= 5.0;
            if (bot.saturation >= 1) {
              bot.saturation -= 1;
              botSpeed = sprintSpeed;
            } else if (bot.magicBalls >= 5) {
              bot.magicBalls -= 5;
              botSpeed = sprintSpeed;
            } else {
              bot.isSprinting = false;
              bot.sprintDuration = 0;
            }
          } else {
            botSpeed = sprintSpeed;
          }
        }
      } else {
        bot.isSprinting = false;
        bot.sprintDuration = 0;
      }

      bot.x += Math.cos(angle) * botSpeed * dt;
      bot.y += Math.sin(angle) * botSpeed * dt;
    };

    // Check if an oxidized copper lever is nearby when bot has Beeswax
    let copperToClean: Lever | null = null;
    if (!targetEnemy && !craftPair && bot.inventory.beeswax > 0) {
      const nearbyOx = this.leverGrid.queryRadius(bot.x, bot.y, 25);
      let minOxDist = 25;
      for (const l of nearbyOx) {
        if (!l.isDisposed && l.type === 'copper' && (l.oxidationPercent || 0) >= 25) {
          const d = Math.hypot(l.x - bot.x, l.y - bot.y);
          if (d < minOxDist) {
            minOxDist = d;
            copperToClean = l;
          }
        }
      }
    }

    // Check if any desirable ground item (dropped loot, apple, weapon, armor, beeswax) is nearby
    let nearbyItem: GroundItem | null = null;
    if (!targetEnemy && !craftPair) {
      let itemDist = 18;
      for (const item of this.groundItems) {
        if (item.type === 'paper') continue;
        if (item.type === 'weapon' && (!item.weapon || item.weapon.price <= bot.equippedWeapon.price)) {
          continue;
        }
        const d = Math.hypot(item.x - bot.x, item.y - bot.y);
        if (d < itemDist) {
          itemDist = d;
          nearbyItem = item;
        }
      }
    }

    if (targetEnemy) {
      const ex = targetEnemy.x;
      const ey = targetEnemy.y;
      const angle = Math.atan2(ey - bot.y, ex - bot.x);
      const enemyDist = Math.hypot(ex - bot.x, ey - bot.y);

      if (bot.equippedWeapon.isRanged && (!bot.weaponSkillCooldown || bot.weaponSkillCooldown <= 0) && enemyDist < 25 && Math.random() < 0.1) {
        this.castWeaponSpecialSkill(bot, angle, ex, ey);
      } else if (bot.magicBalls >= 500 && enemyDist < 12 && bot.soulSlashCooldown <= 0 && Math.random() < 0.05) {
        this.castSoulSlash(bot, angle);
      } else {
        const canBotAttack = enemyDist <= Math.max(25.0, bot.equippedWeapon.range);

        if (canBotAttack && bot.attackCooldown <= 0) {
          this.attackWithEquippedWeapon(bot, angle, ex, ey);
        } else {
          moveBot(angle, enemyDist > 2.5);
        }
      }
    } else if (craftPair && distToCrafter < 35) {
      // Bot walks to Crafting Machine to craft!
      const angle = Math.atan2(this.craftingMachine.y - bot.y, this.craftingMachine.x - bot.x);
      moveBot(angle, false);
    } else if (copperToClean) {
      const angle = Math.atan2(copperToClean.y - bot.y, copperToClean.x - bot.x);
      const oxDist = Math.hypot(copperToClean.x - bot.x, copperToClean.y - bot.y);
      if (oxDist <= 2.2) {
        this.cleanCopperLever(bot, copperToClean);
      } else {
        moveBot(angle, false);
      }
    } else if (nearbyItem) {
      const angle = Math.atan2(nearbyItem.y - bot.y, nearbyItem.x - bot.x);
      moveBot(angle, false);
    } else if (targetLever) {
      const angle = Math.atan2(targetLever.y - bot.y, targetLever.x - bot.x);
      const leverDist = Math.hypot(targetLever.x - bot.x, targetLever.y - bot.y);

      if (leverDist <= 2.2) {
        if (targetLever.type === 'copper' && (targetLever.oxidationPercent || 0) >= 25 && bot.inventory.beeswax > 0) {
          this.cleanCopperLever(bot, targetLever);
        }
        this.pullOrCleanLever(bot, targetLever);
        bot.targetLeverId = undefined;
      } else {
        moveBot(angle, false);
      }
    } else {
      if (Math.random() < 0.02) {
        const wanderAngle = Math.random() * Math.PI * 2;
        bot.vx = Math.cos(wanderAngle) * 4.0;
        bot.vy = Math.sin(wanderAngle) * 4.0;
      }
      bot.x += bot.vx * dt;
      bot.y += bot.vy * dt;
    }

    const edgeMargin = 25;
    if (bot.x < edgeMargin) { bot.x = edgeMargin; bot.vx = 4; }
    if (bot.x > MAP_SIZE - edgeMargin) { bot.x = MAP_SIZE - edgeMargin; bot.vx = -4; }
    if (bot.y < edgeMargin) { bot.y = edgeMargin; bot.vy = 4; }
    if (bot.y > MAP_SIZE - edgeMargin) { bot.y = MAP_SIZE - edgeMargin; bot.vy = -4; }

    this.resolveWallCollisions(bot);
    if (mountedHorse) {
      mountedHorse.x = bot.x;
      mountedHorse.y = bot.y;
    }
  }

  private runMacroBotAI(bot: Player) {
    if (Math.random() < 0.25) {
      const nearbyLevers = this.leverGrid.queryRadius(bot.x, bot.y, 30);
      for (const l of nearbyLevers) {
        if (!l.isDisposed && l.cooldownRemaining <= 0 && !l.isCrafted) {
          l.cooldownRemaining = l.cooldownDuration;
          bot.magicBalls += l.ballsReward;
          // Macro bots also get lever drop rolls
          if (Math.random() < 0.05) bot.inventory.goldenApples += 1;
          if (Math.random() < 0.10) bot.inventory.goldIngots += 1;
          if (l.type === 'iron' && Math.random() < 0.04) this.giveArmorToPlayer(bot, createArmor('chainmail'));
          if (l.type === 'iron' && Math.random() < 0.02) this.giveArmorToPlayer(bot, createArmor('iron'));
          if (l.type === 'diamond' && Math.random() < 0.03) this.giveArmorToPlayer(bot, createArmor('diamond'));
          if (l.type === 'gold' && Math.random() < 0.02) this.giveArmorToPlayer(bot, createArmor('gold'));
          if (l.type === 'ultimate' && Math.random() < 0.015) this.giveArmorToPlayer(bot, createArmor('ancient'));
          break;
        } else if (!l.isDisposed && l.type === 'copper' && (l.oxidationPercent || 0) > 0 && bot.inventory.beeswax >= 1) {
          this.cleanCopperLever(bot, l);
          break;
        }
      }
    }

    if (bot.magicBalls > 800 && bot.equippedWeapon.id === 'fists') {
      bot.equippedWeapon = Math.random() < 0.5 ? WEAPONS.iron_sword : WEAPONS.battle_axe;
    } else if (bot.magicBalls > 2000 && (bot.equippedWeapon.id === 'iron_sword' || bot.equippedWeapon.id === 'battle_axe')) {
      bot.equippedWeapon = WEAPONS.pistol;
    } else if (bot.magicBalls > 3600 && bot.equippedWeapon.id === 'pistol') {
      bot.equippedWeapon = WEAPONS.ice_cannon;
    } else if (bot.magicBalls > 6000 && bot.equippedWeapon.id === 'ice_cannon') {
      bot.equippedWeapon = WEAPONS.flame_scythe;
    }

    if (Math.random() < 0.02) {
      if (Math.random() < 0.4) {
        bot.magicBalls += 30;
      } else if (Math.random() < 0.1) {
        this.totalPlayersKilled++;
        if (bot.magicBalls >= 750) {
          bot.magicBalls -= 750;
        }
        bot.hp = bot.maxHp;
        bot.x = 100 + Math.random() * (MAP_SIZE - 200);
        bot.y = 100 + Math.random() * (MAP_SIZE - 200);
      }
    }

    bot.x = Math.max(30, Math.min(MAP_SIZE - 30, bot.x + (Math.random() * 6 - 3)));
    bot.y = Math.max(30, Math.min(MAP_SIZE - 30, bot.y + (Math.random() * 6 - 3)));
  }

  private updateMonsters(dt: number, user: Player) {
    for (let i = 0; i < this.monsters.length; i++) {
      const monster = this.monsters[i];
      if (monster.isDead) continue;

      if (monster.attackCooldown > 0) {
        monster.attackCooldown = Math.max(0, monster.attackCooldown - dt);
      }

      let closestTarget: Player | null = null;
      let minDist = monster.isBoss ? 40 : 25;

      if (!user.isDead && !user.isPermanentlyDead && user.shieldTimeRemaining <= 0) {
        const d = Math.hypot(user.x - monster.x, user.y - monster.y);
        if (d < minDist) {
          minDist = d;
          closestTarget = user;
        }
      }

      for (let b = 1; b < this.players.length; b++) {
        const bot = this.players[b];
        if (bot.isDead || bot.isPermanentlyDead || bot.shieldTimeRemaining > 0) continue;
        if (Math.abs(bot.x - monster.x) > minDist || Math.abs(bot.y - monster.y) > minDist) continue;
        const d = Math.hypot(bot.x - monster.x, bot.y - monster.y);
        if (d < minDist) {
          minDist = d;
          closestTarget = bot;
        }
      }

      if (closestTarget) {
        const angle = Math.atan2(closestTarget.y - monster.y, closestTarget.x - monster.x);
        monster.x += Math.cos(angle) * monster.speed * dt;
        monster.y += Math.sin(angle) * monster.speed * dt;

        // Both normal monsters and bosses can attack within a 3 PGrid radius
        const attackDist = 3.0;
        if (minDist <= attackDist && monster.attackCooldown <= 0) {
          monster.attackCooldown = monster.isBoss ? 1.0 : 0.8;
          this.damagePlayer(closestTarget, monster.damage, monster);
          this.addBloodParticles(closestTarget.x, closestTarget.y, monster.isBoss ? '#9333ea' : '#ef4444', 6);

          if (monster.isBoss) {
            this.addBloodParticles(monster.x, monster.y, '#9333ea', 12);
            for (const p of this.players) {
              if (p.isDead || p.isPermanentlyDead || p.shieldTimeRemaining > 0) continue;
              const pd = Math.hypot(p.x - monster.x, p.y - monster.y);
              if (pd < 6 && p.id !== closestTarget.id) {
                this.damagePlayer(p, 25, monster);
              }
            }
          }
        }
      } else {
        if (Math.random() < 0.01) {
          monster.vx = (Math.random() * 2 - 1) * 2;
          monster.vy = (Math.random() * 2 - 1) * 2;
        }
        monster.x += (monster.vx || 0) * dt;
        monster.y += (monster.vy || 0) * dt;
      }

      this.resolveWallCollisions(monster);
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      const moveDist = Math.hypot(proj.vx * dt, proj.vy * dt);
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      proj.rangeRemaining -= moveDist;

      if (proj.isSoulSlash && Math.random() < 0.4) {
        this.particles.push({
          x: proj.x,
          y: proj.y,
          vx: (Math.random() - 0.5) * 2,
          vy: (Math.random() - 0.5) * 2,
          life: 0,
          maxLife: 0.25,
          color: '#38bdf8',
          size: 3,
        });
      }

      if (proj.isSpecialSkill && proj.radius >= 2.0) {
        for (const p of this.players) {
          if (p.isDead || p.isPermanentlyDead || p.id === proj.sourceId || p.shieldTimeRemaining > 0) continue;
          const pd = Math.hypot(p.x - proj.x, p.y - proj.y);
          if (pd < 9 && pd > 0.4) {
            p.x += ((proj.x - p.x) / pd) * 5.0 * dt;
            p.y += ((proj.y - p.y) / pd) * 5.0 * dt;
          }
        }
        for (const m of this.monsters) {
          if (m.isDead) continue;
          const md = Math.hypot(m.x - proj.x, m.y - proj.y);
          if (md < 9 && md > 0.4) {
            m.x += ((proj.x - m.x) / md) * 5.0 * dt;
            m.y += ((proj.y - m.y) / md) * 5.0 * dt;
          }
        }
      }

      if (!proj.piercesWalls) {
        const nearbyWalls = this.wallGrid.queryRadius(proj.x, proj.y, 6);
        let hitWall = false;
        for (const wall of nearbyWalls) {
          if (
            proj.x >= wall.x &&
            proj.x <= wall.x + wall.width &&
            proj.y >= wall.y &&
            proj.y <= wall.y + wall.height
          ) {
            hitWall = true;
            this.addBloodParticles(proj.x, proj.y, '#94a3b8', 4);
            break;
          }
        }

        if (hitWall) {
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      let hasHit = false;
      for (const m of this.monsters) {
        if (m.isDead) continue;
        const d = Math.hypot(m.x - proj.x, m.y - proj.y);
        if (d < m.size / 2 + proj.radius) {
          const sourcePlayer = this.players.find(p => p.id === proj.sourceId);
          this.damageMonster(m, proj.damage, sourcePlayer);
          hasHit = true;
          break;
        }
      }

      if (!hasHit) {
        for (const p of this.players) {
          if (p.isDead || p.isPermanentlyDead || p.id === proj.sourceId || p.shieldTimeRemaining > 0) continue;
          const d = Math.hypot(p.x - proj.x, p.y - proj.y);
          if (d < p.size / 2 + proj.radius) {
            const sourcePlayer = this.players.find(pl => pl.id === proj.sourceId);
            this.damagePlayer(p, proj.damage, sourcePlayer, proj.isSoulSlash);
            hasHit = true;
            break;
          }
        }
      }

      if (!hasHit) {
        const sourcePlayer = this.players.find(pl => pl.id === proj.sourceId);
        for (const h of this.horses) {
          if (h.isDead || h.id === sourcePlayer?.mountedHorseId) continue;
          const d = Math.hypot(h.x - proj.x, h.y - proj.y);
          if (d < h.size / 2 + proj.radius) {
            this.damageHorse(h, proj.damage, sourcePlayer);
            hasHit = true;
            break;
          }
        }
      }

      if (proj.isSoulSlash) {
        const nearbyLevers = this.leverGrid.queryRadius(proj.x, proj.y, proj.radius + 1.2);
        for (const l of nearbyLevers) {
          if (l.isCrafted && !l.isDisposed) {
            const attacker = this.players.find(pl => pl.id === proj.sourceId);
            if (attacker) {
              this.hitCraftedLever(l, attacker);
              hasHit = true;
              break;
            }
          }
        }
      }

      if (hasHit || proj.rangeRemaining <= 0) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  public getTop100Players(): Player[] {
    return [...this.players].sort((a, b) => b.magicBalls - a.magicBalls).slice(0, 100);
  }

  public getUserRank(): number {
    const userBalls = this.getUserPlayer().magicBalls;
    let higherCount = 0;
    for (let i = 1; i < this.players.length; i++) {
      if (this.players[i].magicBalls > userBalls) {
        higherCount++;
      }
    }
    return higherCount + 1;
  }

  // --- SAVE / LOAD SERIALIZATION ---
  public serializeState() {
    return {
      version: 1,
      savedAt: Date.now(),
      isHardcoreMode: this.isHardcoreMode,
      lastUserDeathPos: this.lastUserDeathPos,
      totalPlayersKilled: this.totalPlayersKilled,
      totalBossesKilled: this.totalBossesKilled,
      isWon: this.isWon,
      monsterSpawnTimer: this.monsterSpawnTimer,
      appleSpawnTimer: this.appleSpawnTimer,
      horseSpawnTimer: this.horseSpawnTimer,
      globalTimer: this.globalTimer,
      distantBotIndex: this.distantBotIndex,
      passwordGate: this.passwordGate,
      craftingMachine: this.craftingMachine,
      collectedPapers: Array.from(this.collectedPapers.entries()),
      players: this.players,
      levers: this.levers,
      walls: this.walls,
      monsters: this.monsters,
      horses: this.horses,
      groundItems: this.groundItems,
      projectiles: this.projectiles,
      eventLog: this.eventLog,
    };
  }

  public loadState(data: any) {
    if (!data || data.version !== 1 || !Array.isArray(data.players) || !Array.isArray(data.levers)) {
      throw new Error('File lưu màn chơi không hợp lệ!');
    }

    this.isHardcoreMode = Boolean(data.isHardcoreMode);
    this.lastUserDeathPos = data.lastUserDeathPos || null;
    this.totalPlayersKilled = Number(data.totalPlayersKilled || 0);
    this.totalBossesKilled = Number(data.totalBossesKilled || 0);
    this.isWon = Boolean(data.isWon);
    this.monsterSpawnTimer = Number(data.monsterSpawnTimer || 0);
    this.appleSpawnTimer = Number(data.appleSpawnTimer || 0);
    this.horseSpawnTimer = Number(data.horseSpawnTimer || 0);
    this.globalTimer = Number(data.globalTimer || 0);
    this.distantBotIndex = Number(data.distantBotIndex || 1);
    this.passwordGate = data.passwordGate;
    this.craftingMachine = data.craftingMachine || {
      id: 'crafting_machine_main',
      x: Math.floor(80 + Math.random() * (MAP_SIZE - 160)),
      y: Math.floor(80 + Math.random() * (MAP_SIZE - 160)),
      size: 2.5,
    };
    this.collectedPapers = new Map(data.collectedPapers || []);

    // Restore players safely with fallback defaults & weapon object re-linking
    this.players = data.players.map((p: Player) => ({
      ...p,
      equippedWeapon: (p.equippedWeapon && WEAPONS[p.equippedWeapon.id]) || p.equippedWeapon || WEAPONS.fists,
      saturation: p.saturation ?? 0,
      maxSaturation: p.maxSaturation ?? 100,
      inventory: {
        apples: p.inventory?.apples ?? 0,
        goldenApples: p.inventory?.goldenApples ?? 0,
        goldIngots: p.inventory?.goldIngots ?? 0,
        leather: p.inventory?.leather ?? 0,
        beeswax: p.inventory?.beeswax ?? 0,
        armors: p.inventory?.armors ?? [],
      },
      equippedArmor: p.equippedArmor ?? null,
    }));

    this.levers = data.levers;
    this.walls = data.walls || [];
    this.monsters = data.monsters || [];
    this.horses = data.horses || [];
    this.groundItems = data.groundItems || [];
    this.projectiles = data.projectiles || [];
    this.particles = [];
    this.floatingTexts = [];
    this.eventLog = data.eventLog || [];

    this.rebuildLeverGrid();
    this.rebuildWallGrid();

    this.addEventLog('📂 Đã tải lại màn chơi từ file .zip thành công!', 'system');
  }
}
