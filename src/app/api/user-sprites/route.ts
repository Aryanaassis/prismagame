import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import { isSafeSpriteId } from '@/lib/api-guards';

// Persistência robusta de sprites do usuário
// Armazena um índice JSON com Data URLs para garantir que overrides locais nunca se percam
// Também salva arquivo PNG opcionalmente para inspeção

const USER_DIR = path.join(process.cwd(), 'public', 'sprites', 'user');
const INDEX_PATH = path.join(USER_DIR, 'index-user.json');
const MAX_IMAGE_DATA_LENGTH = 2 * 1024 * 1024; // ~1.5 MB de imagem em base64

// Ferramenta de desenvolvimento: escrita em disco só fora de produção (sem autenticação ainda — AGENTS.md §6)
function mutationsAllowed(): boolean {
  return process.env.NODE_ENV !== 'production';
}

function forbidden() {
  return NextResponse.json({ ok: false, error: 'Operação indisponível neste ambiente' }, { status: 403 });
}

function invalidId() {
  return NextResponse.json({ ok: false, error: 'Parâmetro id inválido' }, { status: 400 });
}

function ensureUserDir() {
  if (!fs.existsSync(USER_DIR)) {
    fs.mkdirSync(USER_DIR, { recursive: true });
  }
}

function readIndex(): Record<string, { imageData: string; filePath?: string }> {
  try {
    ensureUserDir();
    if (!fs.existsSync(INDEX_PATH)) return {};
    const raw = fs.readFileSync(INDEX_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed || {};
  } catch {
    return {};
  }
}

function writeIndex(index: Record<string, { imageData: string; filePath?: string }>) {
  ensureUserDir();
  fs.writeFileSync(INDEX_PATH, JSON.stringify(index, null, 2), 'utf-8');
}

function saveImageFile(id: string, imageData: string): string | undefined {
  try {
    // data:image/png;base64,<...>
    const match = imageData.match(/^data:(image\/(png|jpeg|webp));base64,(.+)$/);
    if (!match) return undefined;
    const mime = match[1];
    const ext = mime.includes('jpeg') ? 'jpg' : mime.split('/')[1];
    const base64 = match[3];
    const buffer = Buffer.from(base64, 'base64');
    const fileName = `${id}.${ext}`;
    const filePath = path.join(USER_DIR, fileName);
    fs.writeFileSync(filePath, buffer);
    return `/sprites/user/${fileName}`;
  } catch {
    return undefined;
  }
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get('id');
    const index = readIndex();
    if (id !== null) {
      if (!isSafeSpriteId(id)) return invalidId();
      const entry = index[id];
      return NextResponse.json({ ok: !!entry, sprite: entry || null });
    }
    return NextResponse.json({ ok: true, sprites: index });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: 'Erro ao ler sprites' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!mutationsAllowed()) return forbidden();
  try {
    const body = await req.json();
    const id: unknown = body?.id;
    const imageData: unknown = body?.imageData;
    if (!isSafeSpriteId(id)) return invalidId();
    if (typeof imageData !== 'string' || imageData.length === 0 || imageData.length > MAX_IMAGE_DATA_LENGTH) {
      return NextResponse.json({ ok: false, error: 'Parâmetro imageData inválido ou grande demais' }, { status: 400 });
    }

    const index = readIndex();
    const filePath = saveImageFile(id, imageData);
    index[id] = { imageData, filePath };
    writeIndex(index);

    return NextResponse.json({ ok: true, sprite: index[id] });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: 'Erro ao salvar sprite' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!mutationsAllowed()) return forbidden();
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get('id');
    if (!isSafeSpriteId(id)) return invalidId();
    const index = readIndex();
    const entry = index[id];
    if (!entry) {
      return NextResponse.json({ ok: false, error: 'Sprite não encontrado' }, { status: 404 });
    }

    // Remove arquivo salvo
    if (entry.filePath) {
      const fileDiskPath = path.resolve(process.cwd(), 'public', entry.filePath.replace(/^\//, ''));
      const insideUserDir = fileDiskPath.startsWith(path.resolve(USER_DIR) + path.sep);
      if (insideUserDir && fs.existsSync(fileDiskPath)) {
        try { fs.unlinkSync(fileDiskPath); } catch {}
      }
    }

    delete index[id];
    writeIndex(index);
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: 'Erro ao remover sprite' }, { status: 500 });
  }
}