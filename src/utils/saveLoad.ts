import JSZip from 'jszip';
import { GameEngine } from '../game/gameEngine';

export async function exportGameToZip(engine: GameEngine): Promise<void> {
  const zip = new JSZip();
  const state = engine.serializeState();
  zip.file('savegame.json', JSON.stringify(state));

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  a.href = url;
  a.download = `steal-magic-balls-${timestamp}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  engine.addEventLog('💾 Đã tải xuống file lưu màn chơi (.zip)!', 'system');
}

export async function importGameFromZip(file: File, engine: GameEngine): Promise<void> {
  const zip = await JSZip.loadAsync(file);
  const saveFile = zip.file('savegame.json');
  if (!saveFile) {
    throw new Error('Không tìm thấy savegame.json bên trong file .zip!');
  }

  const text = await saveFile.async('string');
  const data = JSON.parse(text);
  engine.loadState(data);
}
