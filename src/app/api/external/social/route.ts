import { createHash, timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import { SocialPost } from '@/models/SocialPost';
import { SocialProfile } from '@/models/SocialProfile';
import { User } from '@/models/User';
import { UnreadableImageError, withoutHiddenData } from '@/lib/media-metadata';
import { detectMedia, MAX_UPLOAD_SIZE, storeUpload, type DetectedMedia } from '@/lib/upload-storage';

export const runtime = 'nodejs';

/**
 * Publishes a photo or video post on the community wall on behalf of a user.
 * Meant for automations (n8n); the contract is described in docs/api-social.md.
 */

const MAX_DESCRIPTION = 500;

/** Published in this repository, so it must never unlock the endpoint. */
const PUBLIC_SAMPLE_KEY = 'kluska-external-posts-secret-token';

class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function expectedKey(): string | null {
  const key = (process.env.EXTERNAL_SOCIAL_API_KEY || process.env.EXTERNAL_POSTS_API_KEY || '').trim();
  return key && key !== PUBLIC_SAMPLE_KEY ? key : null;
}

/** Headers only: a key in the URL would end up in server logs. */
function assertAuthorized(request: NextRequest) {
  const expected = expectedKey();
  if (!expected) {
    throw new RequestError(503, 'Endpoint jest wyłączony: ustaw na serwerze własny klucz w EXTERNAL_SOCIAL_API_KEY.');
  }
  const bearer = /^Bearer\s+(.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  const provided = (request.headers.get('x-api-key') ?? bearer ?? '').trim();
  const digest = (value: string) => createHash('sha256').update(value).digest();
  if (!timingSafeEqual(digest(provided), digest(expected))) {
    throw new RequestError(401, 'Niepoprawny lub brakujący klucz. Przekaż go w nagłówku x-api-key.');
  }
}

interface SocialInput {
  userId: string;
  description: string;
  file: File | null;
  poster: File | null;
  imageUrl: string;
  videoUrl: string;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

async function readInput(request: NextRequest): Promise<SocialInput> {
  const type = request.headers.get('content-type') ?? '';

  if (type.includes('multipart/form-data')) {
    const form = await request.formData().catch(() => {
      throw new RequestError(400, 'Nie udało się odczytać formularza multipart/form-data.');
    });
    const file = (name: string) => {
      const value = form.get(name);
      return value && typeof value === 'object' && value.size > 0 ? value : null;
    };
    return {
      userId: text(form.get('userId')),
      description: text(form.get('description')),
      file: file('file'),
      poster: file('poster'),
      imageUrl: text(form.get('imageUrl')),
      videoUrl: text(form.get('videoUrl')),
    };
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new RequestError(400, 'Oczekiwano ciała JSON albo multipart/form-data.');
  }
  return {
    userId: text(body.userId),
    description: text(body.description),
    file: null,
    poster: null,
    imageUrl: text(body.imageUrl),
    videoUrl: text(body.videoUrl),
  };
}

/** The app runs on https, where a plain http photo or video would be blocked. */
function assertMediaUrl(field: string, value: string) {
  if (!value || /^\/upload-data\/[\w.-]+$/.test(value)) return;
  if (!/^https:\/\//i.test(value) || !URL.canParse(value)) {
    throw new RequestError(400, `Pole "${field}" musi być adresem https:// albo ścieżką /upload-data/...`);
  }
}

async function readMedia(file: File): Promise<DetectedMedia & { buffer: Buffer }> {
  if (file.size > MAX_UPLOAD_SIZE) {
    throw new RequestError(413, `Plik jest za duży (maks. ${MAX_UPLOAD_SIZE / 1024 / 1024} MB).`);
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const media = detectMedia(buffer);
  if (!media) {
    throw new RequestError(415, 'Nieobsługiwany plik. Dozwolone: JPG, PNG, GIF, WebP, AVIF, MP4, MOV, WebM.');
  }
  try {
    return { ...media, buffer: await withoutHiddenData(buffer, media) };
  } catch (error) {
    if (error instanceof UnreadableImageError) throw new RequestError(415, 'Nie udało się odczytać obrazu.');
    throw error;
  }
}

export async function POST(request: NextRequest) {
  try {
    // Checked before the body is read, so strangers can't make the server parse large files.
    assertAuthorized(request);

    const input = await readInput(request);
    if (!input.userId) throw new RequestError(400, 'Pole "userId" (ID lub e-mail autora) jest wymagane.');
    if (input.description.length > MAX_DESCRIPTION) {
      throw new RequestError(400, `Pole "description" może mieć maksymalnie ${MAX_DESCRIPTION} znaków.`);
    }
    if (!input.file && !input.imageUrl && !input.videoUrl) {
      throw new RequestError(400, 'Post musi zawierać zdjęcie lub film: "file" (multipart), "imageUrl" albo "videoUrl".');
    }
    if (input.file && (input.imageUrl || input.videoUrl)) {
      throw new RequestError(400, 'Podaj plik albo adres, nie oba naraz.');
    }
    assertMediaUrl('imageUrl', input.imageUrl);
    assertMediaUrl('videoUrl', input.videoUrl);

    await connectToDatabase();
    const user = await User.findOne(
      /^[a-f\d]{24}$/i.test(input.userId) ? { _id: input.userId } : { email: input.userId.toLowerCase() },
    ).select('name avatarUrl');
    if (!user) throw new RequestError(404, 'Nie znaleziono użytkownika o podanym "userId".');
    const authorId = String(user._id);

    let { imageUrl, videoUrl } = input;
    if (input.file || input.poster) {
      // Both files are validated before either is written, so a rejected request leaves nothing behind.
      const media = input.file ? await readMedia(input.file) : null;
      const poster = input.poster ? await readMedia(input.poster) : null;
      if (poster && (poster.kind !== 'image' || (media ? media.kind !== 'video' : !videoUrl))) {
        throw new RequestError(400, 'Pole "poster" to obraz okładki i można je dodać tylko do filmu.');
      }
      if (poster) imageUrl = await storeUpload(poster.buffer, poster.extension);
      if (media?.kind === 'image') imageUrl = await storeUpload(media.buffer, media.extension);
      if (media?.kind === 'video') videoUrl = await storeUpload(media.buffer, media.extension);
    }

    const profile = await SocialProfile.findOne({ userId: authorId }).select('nickname avatarUrl').lean();
    const post = await SocialPost.create({
      authorId,
      // Never falls back to the e-mail: the wall is public.
      authorNickname: profile?.nickname || user.name || 'Użytkownik',
      authorAvatarUrl: profile?.avatarUrl || user.avatarUrl || undefined,
      imageUrl: imageUrl || undefined,
      videoUrl: videoUrl || undefined,
      description: input.description,
      likes: [],
      likesCount: 0,
    });

    return NextResponse.json(
      { success: true, type: videoUrl ? 'video' : 'image', post: post.toJSON() },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof RequestError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('POST /api/external/social error:', error);
    return NextResponse.json({ error: 'Błąd serwera.' }, { status: 500 });
  }
}
