import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { MAX_PHOTO_BYTES, photoMimeType } from '@/lib/food-photo';
import { analyzeFoodPhoto, isFoodPhotoLanguage } from '@/lib/openrouter-food-photo';
import { clientIp } from '@/lib/request-meta';
import { refuseAiCall } from '@/lib/usage-limits';

/**
 * POST /api/athlete/nutrition/photo (multipart: `file`, optional `language`)
 * Estimates a dish from its photo: name and ingredients with their weight and
 * nutrition per 100 g. `{ dish: null }` when the photo shows no food.
 *
 * Nothing is stored here, neither the photo nor the estimate: the athlete
 * corrects it first and then saves it through the diary route.
 */
export async function POST(request: NextRequest) {
    try {
        const user = await getRequestUser(request);
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const form = await request.formData().catch(() => null);
        const file = form?.get('file');
        if (!form || !file || typeof file === 'string') {
            return NextResponse.json({ error: 'Nie przesłano zdjęcia.' }, { status: 400 });
        }
        if (file.size > MAX_PHOTO_BYTES) {
            return NextResponse.json({ error: 'Zdjęcie jest za duże.' }, { status: 413 });
        }

        const photo = Buffer.from(await file.arrayBuffer());
        const mimeType = photoMimeType(photo);
        if (!mimeType) {
            return NextResponse.json({ error: 'Nieobsługiwany format zdjęcia.' }, { status: 415 });
        }

        const refused = refuseAiCall(user, clientIp(request.headers));
        if (refused) return refused;

        const language = form.get('language');
        const dish = await analyzeFoodPhoto(photo, mimeType, isFoodPhotoLanguage(language) ? language : 'pl');
        return NextResponse.json({ dish });
    } catch (error) {
        console.error('Error analysing food photo:', error);
        return NextResponse.json({ error: 'Failed to analyse the photo' }, { status: 502 });
    }
}
